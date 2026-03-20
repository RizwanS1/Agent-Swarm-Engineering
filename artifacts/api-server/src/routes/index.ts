import { Router, type IRouter } from "express";
import healthRouter from "./health";
import agentsRouter from "./agents";
import sessionsRouter from "./sessions";
import messagesRouter from "./messages";
import filesRouter from "./files";

const router: IRouter = Router();

router.use(healthRouter);
router.use(agentsRouter);
router.use(sessionsRouter);
router.use(messagesRouter);
router.use(filesRouter);

export default router;
