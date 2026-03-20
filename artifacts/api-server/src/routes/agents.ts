import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { agentsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import {
  CreateAgentBody,
  UpdateAgentBody,
  GetAgentParams,
  DeleteAgentParams,
  UpdateAgentParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/agents", async (req, res) => {
  const agents = await db.select().from(agentsTable).orderBy(agentsTable.createdAt);
  const result = agents.map((a) => ({
    ...a,
    apiKey: undefined,
    apiKeySet: !!a.apiKey,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  }));
  res.json(result);
});

router.post("/agents", async (req, res) => {
  const parsed = CreateAgentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { apiKey, ...rest } = parsed.data;
  const id = randomUUID();
  const now = new Date();

  await db.insert(agentsTable).values({
    id,
    name: rest.name,
    role: rest.role,
    roleDescription: rest.roleDescription,
    model: rest.model,
    provider: rest.provider,
    apiKey: apiKey ?? null,
    color: rest.color ?? "#6366f1",
    avatar: rest.avatar ?? "🤖",
    systemPrompt: rest.systemPrompt ?? "",
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  const rows = await db.select().from(agentsTable).where(eq(agentsTable.id, id));
  const a = rows[0]!;

  res.status(201).json({
    ...a,
    apiKey: undefined,
    apiKeySet: !!a.apiKey,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  });
});

router.get("/agents/:agentId", async (req, res) => {
  const params = GetAgentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }

  const rows = await db
    .select()
    .from(agentsTable)
    .where(eq(agentsTable.id, params.data.agentId));

  if (!rows.length) {
    res.status(404).json({ error: "Agent not found" });
    return;
  }

  const a = rows[0]!;
  res.json({
    ...a,
    apiKey: undefined,
    apiKeySet: !!a.apiKey,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  });
});

router.put("/agents/:agentId", async (req, res) => {
  const params = UpdateAgentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }

  const parsed = UpdateAgentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const rows = await db
    .select()
    .from(agentsTable)
    .where(eq(agentsTable.id, params.data.agentId));

  if (!rows.length) {
    res.status(404).json({ error: "Agent not found" });
    return;
  }

  const { apiKey, ...updateData } = parsed.data;
  const updateFields: Record<string, unknown> = {
    ...updateData,
    updatedAt: new Date(),
  };

  if (apiKey !== undefined) {
    updateFields.apiKey = apiKey || null;
  }

  await db
    .update(agentsTable)
    .set(updateFields)
    .where(eq(agentsTable.id, params.data.agentId));

  const updated = await db
    .select()
    .from(agentsTable)
    .where(eq(agentsTable.id, params.data.agentId));

  const a = updated[0]!;
  res.json({
    ...a,
    apiKey: undefined,
    apiKeySet: !!a.apiKey,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  });
});

router.delete("/agents/:agentId", async (req, res) => {
  const params = DeleteAgentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }

  await db
    .delete(agentsTable)
    .where(eq(agentsTable.id, params.data.agentId));

  res.json({ success: true, message: "Agent deleted" });
});

export default router;
