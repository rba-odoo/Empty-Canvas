import { Router, type IRouter } from "express";
import healthRouter from "./health";
import mastersRouter from "./masters";
import projectsRouter from "./projects";

const router: IRouter = Router();

router.use(healthRouter);
router.use(mastersRouter);
router.use(projectsRouter);

export default router;
