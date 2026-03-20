import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { sessionsTable, messagesTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import { randomUUID } from "crypto";
import {
  CreateSessionBody,
  GetSessionParams,
  DeleteSessionParams,
  StartSessionParams,
  StartSessionBody,
} from "@workspace/api-zod";
import { runSession } from "../lib/ai-orchestrator";

const router: IRouter = Router();

router.get("/sessions", async (req, res) => {
  const sessions = await db
    .select()
    .from(sessionsTable)
    .orderBy(sessionsTable.createdAt);

  const result = sessions.map((s) => ({
    ...s,
    agentIds: JSON.parse(s.agentIds),
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  }));

  res.json(result);
});

router.post("/sessions", async (req, res) => {
  const parsed = CreateSessionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const id = randomUUID();
  const now = new Date();

  await db.insert(sessionsTable).values({
    id,
    title: parsed.data.title,
    description: parsed.data.description,
    status: "idle",
    agentIds: JSON.stringify(parsed.data.agentIds),
    messageCount: 0,
    createdAt: now,
    updatedAt: now,
  });

  const rows = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.id, id));
  const s = rows[0]!;

  res.status(201).json({
    ...s,
    agentIds: JSON.parse(s.agentIds),
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  });
});

router.get("/sessions/:sessionId", async (req, res) => {
  const params = GetSessionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }

  const rows = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.id, params.data.sessionId));

  if (!rows.length) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  const s = rows[0]!;
  const messages = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.sessionId, params.data.sessionId))
    .orderBy(asc(messagesTable.createdAt));

  res.json({
    ...s,
    agentIds: JSON.parse(s.agentIds),
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
    messages: messages.map((m) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
    })),
  });
});

router.delete("/sessions/:sessionId", async (req, res) => {
  const params = DeleteSessionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }

  await db
    .delete(messagesTable)
    .where(eq(messagesTable.sessionId, params.data.sessionId));

  await db
    .delete(sessionsTable)
    .where(eq(sessionsTable.id, params.data.sessionId));

  res.json({ success: true, message: "Session deleted" });
});

router.post("/sessions/:sessionId/start", async (req, res) => {
  const params = StartSessionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }

  const parsed = StartSessionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const rows = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.id, params.data.sessionId));

  if (!rows.length) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  if (rows[0]!.status === "running") {
    res.status(400).json({ error: "Session is already running" });
    return;
  }

  const { prompt, rounds } = parsed.data;

  res.json({ success: true, message: "Session started" });

  runSession(params.data.sessionId, prompt, rounds ?? 3).catch((err) => {
    req.log.error({ err, sessionId: params.data.sessionId }, "Session run failed");
  });
});

export default router;
