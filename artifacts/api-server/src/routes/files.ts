import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { sessionFilesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import {
  ListSessionFilesParams,
  GetSessionFileParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/sessions/:sessionId/files", async (req, res) => {
  const params = ListSessionFilesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }

  const files = await db
    .select()
    .from(sessionFilesTable)
    .where(eq(sessionFilesTable.sessionId, params.data.sessionId));

  res.json(
    files.map((f) => ({
      ...f,
      createdAt: f.createdAt.toISOString(),
      updatedAt: f.updatedAt.toISOString(),
    }))
  );
});

router.get("/sessions/:sessionId/files/:fileId", async (req, res) => {
  const params = GetSessionFileParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid params" });
    return;
  }

  const rows = await db
    .select()
    .from(sessionFilesTable)
    .where(
      and(
        eq(sessionFilesTable.sessionId, params.data.sessionId),
        eq(sessionFilesTable.id, params.data.fileId)
      )
    );

  if (!rows.length) {
    res.status(404).json({ error: "File not found" });
    return;
  }

  const f = rows[0]!;
  res.json({
    ...f,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  });
});

export default router;
