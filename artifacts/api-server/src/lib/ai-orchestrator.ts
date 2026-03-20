import { db } from "@workspace/db";
import { agentsTable, messagesTable, sessionsTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import { randomUUID } from "crypto";
import { logger } from "./logger";

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
}

async function callOpenAI(
  apiKey: string,
  model: string,
  messages: Message[],
  systemPrompt: string
): Promise<string> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        ...messages,
      ],
      max_tokens: 1024,
      temperature: 0.8,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`OpenAI API error: ${response.status} - ${err}`);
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
      max_tokens: 1024,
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
      generationConfig: { maxOutputTokens: 1024, temperature: 0.8 },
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
  if (p === "openai") return callOpenAI(apiKey, model, messages, systemPrompt);
  if (p === "anthropic") return callAnthropic(apiKey, model, messages, systemPrompt);
  if (p === "google") return callGoogle(apiKey, model, messages, systemPrompt);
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
  const agents = await db
    .select()
    .from(agentsTable)
    .where(eq(agentsTable.isActive, true));

  const sessionAgents = agents.filter(
    (a) => agentIds.includes(a.id) && a.apiKey
  );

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

  const conversationHistory: Message[] = [
    {
      role: "user",
      content: `TASK/DISCUSSION: ${prompt}`,
    },
    ...existingMessages
      .filter((m) => m.agentId !== "user")
      .map((m) => ({
        role: "assistant" as const,
        content: `[${m.agentName} - ${m.agentRole}]: ${m.content}`,
      })),
  ];

  for (let round = 0; round < rounds; round++) {
    for (const agent of sessionAgents) {
      const systemPrompt = `You are ${agent.name}, a ${agent.role} on a software engineering team.

Your role: ${agent.roleDescription}

${agent.systemPrompt || ""}

Team members working with you:
${teamContext}

Guidelines:
- Stay in character as ${agent.name} with the role of ${agent.role}
- Make concrete, actionable contributions based on your role
- Build on what others have said
- Be concise but substantive (2-5 paragraphs)
- Announce decisions, blockers, or questions clearly
- Reference specific team members by name when relevant
- Think like a real software engineer in this role`;

      try {
        const response = await callAgent(
          agent.provider,
          agent.apiKey!,
          agent.model,
          conversationHistory,
          systemPrompt
        );

        const msgId = randomUUID();
        await db.insert(messagesTable).values({
          id: msgId,
          sessionId,
          agentId: agent.id,
          agentName: agent.name,
          agentRole: agent.role,
          agentColor: agent.color,
          agentAvatar: agent.avatar,
          role: "assistant",
          content: response,
        });

        await db
          .update(sessionsTable)
          .set({
            messageCount: existingMessages.length + 1,
            updatedAt: new Date(),
          })
          .where(eq(sessionsTable.id, sessionId));

        conversationHistory.push({
          role: "assistant",
          content: `[${agent.name} - ${agent.role}]: ${response}`,
        });

        logger.info(
          { sessionId, agentName: agent.name, round },
          "Agent responded"
        );
      } catch (err) {
        logger.error({ err, agentName: agent.name }, "Agent call failed");
        const errMsg = `[System]: ${agent.name} encountered an error and could not respond this round. Error: ${err instanceof Error ? err.message : String(err)}`;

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

        conversationHistory.push({
          role: "user",
          content: errMsg,
        });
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
    .set({ status: "completed", messageCount: finalCount.length, updatedAt: new Date() })
    .where(eq(sessionsTable.id, sessionId));

  logger.info({ sessionId }, "Session completed");
}
