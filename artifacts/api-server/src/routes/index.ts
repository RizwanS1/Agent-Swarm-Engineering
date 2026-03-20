import { Router, type IRouter } from "express";
import healthRouter from "./health";
import agentsRouter from "./agents";
import sessionsRouter from "./sessions";
import messagesRouter from "./messages";

const router: IRouter = Router();

router.use(healthRouter);
router.use(agentsRouter);
router.use(sessionsRouter);
router.use(messagesRouter);

export default router;
