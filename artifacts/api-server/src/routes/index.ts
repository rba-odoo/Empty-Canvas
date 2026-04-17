import { Router, type IRouter } from "express";
import healthRouter from "./health";
import mastersRouter from "./masters";

const router: IRouter = Router();

router.use(healthRouter);
router.use(mastersRouter);

export default router;
