import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import usersRouter from "./users";
import friendsRouter from "./friends";
import messagesRouter from "./messages";
import conversationsRouter from "./conversations";
import storageRouter from "./storage";
import groupsRouter from "./groups";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storageRouter);
router.use(authRouter);
router.use(usersRouter);
router.use(friendsRouter);
router.use(messagesRouter);
router.use(conversationsRouter);
router.use(groupsRouter);

export default router;
