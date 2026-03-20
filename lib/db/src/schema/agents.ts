import { pgTable, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const agentsTable = pgTable("agents", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  roleDescription: text("role_description").notNull(),
  model: text("model").notNull(),
  provider: text("provider").notNull(),
  apiKey: text("api_key"),
  color: text("color").notNull().default("#6366f1"),
  avatar: text("avatar").notNull().default("🤖"),
  isActive: boolean("is_active").notNull().default(true),
  systemPrompt: text("system_prompt").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertAgentSchema = createInsertSchema(agentsTable).omit({
  createdAt: true,
  updatedAt: true,
});

export type InsertAgent = z.infer<typeof insertAgentSchema>;
export type Agent = typeof agentsTable.$inferSelect;
