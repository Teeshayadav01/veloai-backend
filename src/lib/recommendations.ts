import { db, bikesTable, bookingsTable, type Bike } from "@workspace/db";
import { eq } from "drizzle-orm";
import { currentPrice, demandLevel } from "./pricing";

export interface ScoreBreakdown {
  history: number;
  popularity: number;
  budget: number;
  availability: number;
  rating: number;
}

export interface ScoredBike {
  bike: Bike;
  score: number;
  scoreBreakdown: ScoreBreakdown;
  reason: string;
}

/**
 * Smart recommendation scoring engine.
 *
 * Each bike receives a final score from 0–100 computed as a weighted sum
 * of five normalized signals. The weights total 100% so the resulting
 * score is directly interpretable as a percentage match.
 *
 * Signal               Weight   What it measures
 * ----------------------------------------------------------------
 * history              30%      Affinity with the rider's previous
 *                                bookings (matching bike type and
 *                                preferred locations).
 * popularity           25%      How often this bike is rented across
 *                                the whole platform — capped at 20
 *                                bookings to avoid runaway scores.
 * budget               20%      How well the bike's current price fits
 *                                the rider's budget. 1.0 if at/under
 *                                budget, decays linearly to 0 at 2x.
 * availability         15%      1.0 if the bike is currently available,
 *                                0 otherwise (so unavailable bikes never
 *                                surface at the top).
 * rating               10%      Bike's average rating, normalized
 *                                to 0–1 against a 5-star scale.
 *
 * For new users with no history, the history signal falls back to the
 * popularity signal (the platform's "wisdom of crowds"), so cold-start
 * users still get reasonable picks.
 */
export const WEIGHTS: ScoreBreakdown = {
  history: 0.3,
  popularity: 0.25,
  budget: 0.2,
  availability: 0.15,
  rating: 0.1,
};

export async function scoreBikes(
  userId: string | null,
  budget: number | null,
): Promise<ScoredBike[]> {
  const bikes = await db.select().from(bikesTable);

  // Build a profile of the user's bookings: which types and locations
  // they prefer, and which specific bikes they've already rented.
  const userBookings = userId
    ? await db
        .select()
        .from(bookingsTable)
        .where(eq(bookingsTable.userId, userId))
    : [];

  const bookedBikeIds = new Set(userBookings.map((b) => b.bikeId));
  const typePref = new Map<string, number>();
  const locPref = new Map<string, number>();
  for (const b of userBookings) {
    const bike = bikes.find((bb) => bb.id === b.bikeId);
    if (!bike) continue;
    typePref.set(bike.type, (typePref.get(bike.type) ?? 0) + 1);
    locPref.set(bike.location, (locPref.get(bike.location) ?? 0) + 1);
  }
  const totalBookings = userBookings.length || 1;

  const scored: ScoredBike[] = bikes.map((bike) => {
    // History signal: weighted blend of type affinity and location affinity.
    const typeWeight = (typePref.get(bike.type) ?? 0) / totalBookings;
    const locWeight = (locPref.get(bike.location) ?? 0) / totalBookings;
    let history = userBookings.length === 0
      ? Math.min(bike.popularity, 20) / 20 // cold-start fallback
      : Math.min(typeWeight * 0.7 + locWeight * 0.3, 1);

    // Slight discouragement of bikes the user already rented (so we don't
    // recommend the same bike over and over).
    if (bookedBikeIds.has(bike.id) && userBookings.length > 0) {
      history *= 0.4;
    }

    // Popularity: log-style cap at 20 bookings.
    const popularity = Math.min(bike.popularity, 20) / 20;

    // Budget fit: 1.0 if at/under budget, linearly decays to 0 at 2x budget.
    const price = currentPrice(bike);
    let budgetScore = 1;
    if (budget && budget > 0) {
      if (price <= budget) budgetScore = 1;
      else if (price >= budget * 2) budgetScore = 0;
      else budgetScore = 1 - (price - budget) / budget;
    }

    // Availability: hard signal.
    const availability = bike.available ? 1 : 0;

    // Rating: out of 5.
    const rating = Math.max(0, Math.min(bike.rating / 5, 1));

    const breakdown: ScoreBreakdown = {
      history: Math.round(history * WEIGHTS.history * 100),
      popularity: Math.round(popularity * WEIGHTS.popularity * 100),
      budget: Math.round(budgetScore * WEIGHTS.budget * 100),
      availability: Math.round(availability * WEIGHTS.availability * 100),
      rating: Math.round(rating * WEIGHTS.rating * 100),
    };

    const score =
      breakdown.history +
      breakdown.popularity +
      breakdown.budget +
      breakdown.availability +
      breakdown.rating;

    const reason = buildReason(bike, {
      hasHistory: userBookings.length > 0,
      typeMatch: typeWeight > 0,
      locMatch: locWeight > 0,
      budget,
      price,
    });

    return { bike, score, scoreBreakdown: breakdown, reason };
  });

  // Sort by score descending and return the top 8 results.
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 8);
}

interface ReasonContext {
  hasHistory: boolean;
  typeMatch: boolean;
  locMatch: boolean;
  budget: number | null;
  price: number;
}

function buildReason(bike: Bike, ctx: ReasonContext): string {
  const parts: string[] = [];
  if (ctx.hasHistory && ctx.typeMatch)
    parts.push(`matches your preference for ${bike.type} bikes`);
  if (ctx.hasHistory && ctx.locMatch)
    parts.push(`available in ${bike.location}, where you usually ride`);
  if (!ctx.hasHistory && bike.popularity >= 5)
    parts.push(`a top pick across the platform`);
  if (ctx.budget && ctx.price <= ctx.budget)
    parts.push(`fits comfortably under your $${ctx.budget} budget`);
  if (bike.rating >= 4.7) parts.push(`rated ${bike.rating.toFixed(1)} by riders`);
  if (demandLevel(bike.popularity) === "high")
    parts.push(`high demand right now`);
  if (parts.length === 0) parts.push(`a solid all-around choice`);
  return capitalize(parts.join(" • "));
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
