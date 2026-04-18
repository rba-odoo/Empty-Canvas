import { Router, type IRouter } from "express";
import healthRouter from "./health";
import mastersRouter from "./masters";
import projectsRouter from "./projects";
import financeRouter from "./finance";

const router: IRouter = Router();

router.use(healthRouter);
router.use(mastersRouter);
router.use(projectsRouter);
router.use(financeRouter);

export default router;
