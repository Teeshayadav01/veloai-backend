import { Router, type IRouter } from "express";
import { GetRecommendationsResponse } from "@workspace/api-zod";
import { optionalAuth } from "../lib/auth";
import { scoreBikes } from "../lib/recommendations";
import { serializeBike } from "./bikes";

const router: IRouter = Router();

router.get("/recommendations", optionalAuth, async (req, res): Promise<void> => {
  const budget =
    typeof req.query.budget === "string" && req.query.budget.length > 0
      ? Number(req.query.budget)
      : null;
  const userId = req.currentUser?.id ?? null;
  const scored = await scoreBikes(userId, budget);
  res.json(
    GetRecommendationsResponse.parse(
      scored.map((s) => ({
        bike: serializeBike(s.bike),
        score: s.score,
        scoreBreakdown: s.scoreBreakdown,
        reason: s.reason,
      })),
    ),
  );
});

export default router;
