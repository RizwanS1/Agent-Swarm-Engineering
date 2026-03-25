import { db } from "@workspace/db";
import { agentsTable, messagesTable, sessionsTable, sessionFilesTable } from "@workspace/db";
import { eq, asc, and } from "drizzle-orm";
import { randomUUID } from "crypto";
import { logger } from "./logger";

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
}

interface HistoryEntry {
  role: "user" | "assistant";
  content: string;
  agentId?: string;
}

/**
 * Build a per-agent message list where:
 *  - The initial task prompt is "user"
 *  - Replies from THIS agent are "assistant"
 *  - Replies from EVERY OTHER agent are "user" (they're external input to this agent)
 *
 * After mapping, consecutive same-role messages are merged so every provider
 * (including Mistral, which strictly requires alternating roles) accepts the payload.
 */
function buildMessagesForAgent(history: HistoryEntry[], currentAgentId: string): Message[] {
  const mapped: Message[] = history.map((entry) => ({
    role: entry.agentId === currentAgentId ? "assistant" : "user",
    content: entry.content,
  }));

  const merged: Message[] = [];
  for (const msg of mapped) {
    const last = merged[merged.length - 1];
    if (last && last.role === msg.role) {
      last.content += "\n\n" + msg.content;
    } else {
      merged.push({ ...msg });
    }
  }
  return merged;
}

function detectLanguage(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript",
    py: "python", rb: "ruby", go: "go", rs: "rust", java: "java",
    cs: "csharp", cpp: "cpp", c: "c", html: "html", css: "css",
    json: "json", yaml: "yaml", yml: "yaml", md: "markdown",
    sh: "bash", sql: "sql", toml: "toml", env: "plaintext", txt: "plaintext",
  };
  return map[ext] ?? "plaintext";
}

interface FileOperation {
  path: string;
  content: string;
}

function extractFileOperations(text: string): { ops: FileOperation[]; cleaned: string } {
  const ops: FileOperation[] = [];
  const FILE_REGEX = /<<<FILE:([^>]+)>>>([\s\S]*?)<<<END_FILE>>>/g;
  let match;
  while ((match = FILE_REGEX.exec(text)) !== null) {
    ops.push({ path: match[1]!.trim(), content: match[2]!.trim() });
  }
  const cleaned = text.replace(FILE_REGEX, "").replace(/\n{3,}/g, "\n\n").trim();
  return { ops, cleaned };
}

async function callOpenAICompatible(
  baseUrl: string,
  apiKey: string,
  model: string,
  messages: Message[],
  systemPrompt: string,
  extraHeaders: Record<string, string> = {}
): Promise<string> {
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: systemPrompt }, ...messages],
      max_tokens: 2048,
      temperature: 0.8,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`API error (${baseUrl}): ${response.status} - ${err}`);
  }

  const data = (await response.json()) as {
    choices: Array<{ message: { content: string } }>;
  };
  return data.choices[0]?.message?.content ?? "";
}

async function callAnthropic(
  apiKey: string,
  model: string,
  messages: Message[],
  systemPrompt: string
): Promise<string> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      system: systemPrompt,
      messages: messages.map((m) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.content,
      })),
      max_tokens: 2048,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Anthropic API error: ${response.status} - ${err}`);
  }

  const data = (await response.json()) as {
    content: Array<{ text: string }>;
  };
  return data.content[0]?.text ?? "";
}

async function callGoogle(
  apiKey: string,
  model: string,
  messages: Message[],
  systemPrompt: string
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { maxOutputTokens: 2048, temperature: 0.8 },
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Google API error: ${response.status} - ${err}`);
  }

  const data = (await response.json()) as {
    candidates: Array<{ content: { parts: Array<{ text: string }> } }>;
  };
  return data.candidates[0]?.content?.parts[0]?.text ?? "";
}

async function callAgent(
  provider: string,
  apiKey: string,
  model: string,
  messages: Message[],
  systemPrompt: string
): Promise<string> {
  const p = provider.toLowerCase();
  if (p === "openai") return callOpenAICompatible("https://api.openai.com/v1", apiKey, model, messages, systemPrompt);
  if (p === "anthropic") return callAnthropic(apiKey, model, messages, systemPrompt);
  if (p === "google") return callGoogle(apiKey, model, messages, systemPrompt);
  if (p === "openrouter") return callOpenAICompatible(
    "https://openrouter.ai/api/v1",
    apiKey,
    model,
    messages,
    systemPrompt,
    { "HTTP-Referer": "https://ai-team.replit.app", "X-Title": "AI Engineering Team" }
  );
  if (p === "mistral") return callOpenAICompatible(
    "https://api.mistral.ai/v1",
    apiKey,
    model,
    messages,
    systemPrompt
  );
  throw new Error(`Unknown provider: ${provider}`);
}

export async function runSession(
  sessionId: string,
  prompt: string,
  rounds: number = 3
): Promise<void> {
  logger.info({ sessionId, prompt, rounds }, "Starting agent session");

  await db
    .update(sessionsTable)
    .set({ status: "running", updatedAt: new Date() })
    .where(eq(sessionsTable.id, sessionId));

  const sessionRows = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.id, sessionId));

  const session = sessionRows[0];
  if (!session) throw new Error("Session not found");

  const agentIds: string[] = JSON.parse(session.agentIds);
  const agents = await db.select().from(agentsTable).where(eq(agentsTable.isActive, true));
  const sessionAgents = agents.filter((a) => agentIds.includes(a.id) && a.apiKey);

  if (sessionAgents.length === 0) {
    await db
      .update(sessionsTable)
      .set({ status: "completed", updatedAt: new Date() })
      .where(eq(sessionsTable.id, sessionId));
    return;
  }

  const teamContext = sessionAgents
    .map((a) => `- ${a.name} (${a.role}): ${a.roleDescription}`)
    .join("\n");

  const existingMessages = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.sessionId, sessionId))
    .orderBy(asc(messagesTable.createdAt));

  // On first start, include the prompt as the task context.
  // On continuation, prompt is empty — the guidance was already saved as a DB
  // message before runSession was called, so it appears in existingMessages.
  const conversationHistory: HistoryEntry[] = [
    ...(prompt ? [{ role: "user" as const, content: `TASK/DISCUSSION: ${prompt}` }] : []),
    ...existingMessages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: "user" as const,
        content: m.agentId === "user"
          ? m.content
          : `[${m.agentName} - ${m.agentRole}]: ${m.content}`,
        agentId: m.agentId,
      })),
  ];

  for (let round = 0; round < rounds; round++) {
    for (const agent of sessionAgents) {
      const existingFiles = await db
        .select()
        .from(sessionFilesTable)
        .where(eq(sessionFilesTable.sessionId, sessionId));

      const fileContext = existingFiles.length > 0
        ? `\n\nCurrent workspace files:\n${existingFiles.map((f) => `- ${f.path} (last edited by ${f.createdByAgentName})`).join("\n")}`
        : "\n\nNo workspace files created yet.";

      const systemPrompt = `You are ${agent.name}, a ${agent.role} on a software engineering team.

Your role: ${agent.roleDescription}

${agent.systemPrompt || ""}

Team members working with you:
${teamContext}

## WORKSPACE FILE PROTOCOL
You have access to a shared workspace where you and your teammates can create and edit files. To write or update a file, include it in your response using this exact format:

<<<FILE:path/to/filename.ext>>>
// file content here
<<<END_FILE>>>

You can include multiple file blocks in a single response. The rest of your message should be your discussion, reasoning, and decisions as normal.
${fileContext}

## Guidelines
- Stay in character as ${agent.name} with the role of ${agent.role}
- **Match your response to the scope of the request.** If the task is simple, give a simple focused answer — do NOT pad with unrelated concerns.
- Make concrete, actionable contributions based on your role
- Build on what others have said and what has already been written in files
- Discuss your approach BEFORE writing files — explain WHY you're making choices
- Be concise but substantive (2-4 paragraphs of discussion, plus any files if needed)
- Only raise concerns (deployment, CI/CD, security, scaling, etc.) when they are directly relevant to the current task — do not bring them up speculatively
- Announce decisions, blockers, or questions clearly
- Reference specific team members by name when relevant`;

      const messagesForAgent = buildMessagesForAgent(conversationHistory, agent.id);

      try {
        const rawResponse = await callAgent(
          agent.provider,
          agent.apiKey!,
          agent.model,
          messagesForAgent,
          systemPrompt
        );

        const { ops, cleaned } = extractFileOperations(rawResponse);

        for (const op of ops) {
          const existingFile = await db
            .select()
            .from(sessionFilesTable)
            .where(
              and(
                eq(sessionFilesTable.sessionId, sessionId),
                eq(sessionFilesTable.path, op.path)
              )
            );

          if (existingFile.length > 0) {
            await db
              .update(sessionFilesTable)
              .set({
                content: op.content,
                language: detectLanguage(op.path),
                createdByAgentId: agent.id,
                createdByAgentName: agent.name,
                updatedAt: new Date(),
              })
              .where(
                and(
                  eq(sessionFilesTable.sessionId, sessionId),
                  eq(sessionFilesTable.path, op.path)
                )
              );
          } else {
            await db.insert(sessionFilesTable).values({
              id: randomUUID(),
              sessionId,
              path: op.path,
              content: op.content,
              language: detectLanguage(op.path),
              createdByAgentId: agent.id,
              createdByAgentName: agent.name,
            });
          }

          await db.insert(messagesTable).values({
            id: randomUUID(),
            sessionId,
            agentId: agent.id,
            agentName: agent.name,
            agentRole: agent.role,
            agentColor: agent.color,
            agentAvatar: agent.avatar,
            role: "system",
            content: `__FILE_OP__:${op.path}`,
          });

          logger.info({ sessionId, agentName: agent.name, path: op.path }, "File written");
        }

        if (cleaned) {
          await db.insert(messagesTable).values({
            id: randomUUID(),
            sessionId,
            agentId: agent.id,
            agentName: agent.name,
            agentRole: agent.role,
            agentColor: agent.color,
            agentAvatar: agent.avatar,
            role: "assistant",
            content: cleaned,
          });
        }

        conversationHistory.push({
          role: "user",
          content: `[${agent.name} - ${agent.role}]: ${rawResponse}`,
          agentId: agent.id,
        });

        const currentCount = await db
          .select()
          .from(messagesTable)
          .where(eq(messagesTable.sessionId, sessionId));

        await db
          .update(sessionsTable)
          .set({ messageCount: currentCount.length, updatedAt: new Date() })
          .where(eq(sessionsTable.id, sessionId));

        logger.info({ sessionId, agentName: agent.name, round }, "Agent responded");
      } catch (err) {
        logger.error({ err, agentName: agent.name }, "Agent call failed");
        const errMsg = `${agent.name} encountered an error: ${err instanceof Error ? err.message : String(err)}`;

        await db.insert(messagesTable).values({
          id: randomUUID(),
          sessionId,
          agentId: agent.id,
          agentName: agent.name,
          agentRole: agent.role,
          agentColor: agent.color,
          agentAvatar: agent.avatar,
          role: "system",
          content: errMsg,
        });

        conversationHistory.push({ role: "user", content: `[System error]: ${errMsg}` });
      }

      await new Promise((r) => setTimeout(r, 500));
    }
  }

  const finalCount = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.sessionId, sessionId));

  await db
    .update(sessionsTable)
    .set({ status: "paused", messageCount: finalCount.length, updatedAt: new Date() })
    .where(eq(sessionsTable.id, sessionId));

  logger.info({ sessionId }, "Session paused — awaiting user guidance");
}
