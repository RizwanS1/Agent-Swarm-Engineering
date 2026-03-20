import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const sessionFilesTable = pgTable("session_files", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  path: text("path").notNull(),
  content: text("content").notNull(),
  language: text("language").notNull().default("plaintext"),
  createdByAgentId: text("created_by_agent_id").notNull(),
  createdByAgentName: text("created_by_agent_name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertSessionFileSchema = createInsertSchema(sessionFilesTable).omit({
  createdAt: true,
  updatedAt: true,
});

export type InsertSessionFile = z.infer<typeof insertSessionFileSchema>;
export type SessionFile = typeof sessionFilesTable.$inferSelect;
