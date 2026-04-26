import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import bikesRouter from "./bikes";
import bookingsRouter from "./bookings";
import recommendationsRouter from "./recommendations";
import locationsRouter from "./locations";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(bikesRouter);
router.use(bookingsRouter);
router.use(recommendationsRouter);
router.use(locationsRouter);
router.use(adminRouter);

export default router;
