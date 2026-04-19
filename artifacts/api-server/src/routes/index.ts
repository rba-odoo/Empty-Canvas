import { Router, type IRouter } from "express";
import healthRouter from "./health";
import mastersRouter from "./masters";
import projectsRouter from "./projects";
import financeRouter from "./finance";
import mobileRouter from "./mobile";

const router: IRouter = Router();

router.use(healthRouter);
router.use(mastersRouter);
router.use(projectsRouter);
router.use(financeRouter);
router.use(mobileRouter);

export default router;
