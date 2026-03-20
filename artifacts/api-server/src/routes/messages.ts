import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { messagesTable, sessionsTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import { randomUUID } from "crypto";
import {
  GetSessionMessagesParams,
  AddUserMessageParams,
  AddUserMessageBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/sessions/:sessionId/messages", async (req, res) => {
  const params = GetSessionMessagesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }

  const messages = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.sessionId, params.data.sessionId))
    .orderBy(asc(messagesTable.createdAt));

  res.json(
    messages.map((m) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
    }))
  );
});

router.post("/sessions/:sessionId/messages", async (req, res) => {
  const params = AddUserMessageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }

  const parsed = AddUserMessageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const id = randomUUID();
  const now = new Date();

  await db.insert(messagesTable).values({
    id,
    sessionId: params.data.sessionId,
    agentId: "user",
    agentName: "You",
    agentRole: "User",
    agentColor: "#64748b",
    agentAvatar: "👤",
    role: "user",
    content: parsed.data.content,
    createdAt: now,
  });

  await db
    .update(sessionsTable)
    .set({ updatedAt: now })
    .where(eq(sessionsTable.id, params.data.sessionId));

  res.status(201).json({
    id,
    sessionId: params.data.sessionId,
    agentId: "user",
    agentName: "You",
    agentRole: "User",
    agentColor: "#64748b",
    agentAvatar: "👤",
    role: "user",
    content: parsed.data.content,
    createdAt: now.toISOString(),
  });
});

export default router;
