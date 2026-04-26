import type { Bike } from "@workspace/db";

export const WEEKEND_MULTIPLIER = 1.25;

export function demandMultiplier(popularity: number): number {
  if (popularity >= 15) return 1.35;
  if (popularity >= 8) return 1.18;
  if (popularity >= 3) return 1.08;
  return 1.0;
}

export function demandLevel(popularity: number): "low" | "medium" | "high" {
  if (popularity >= 15) return "high";
  if (popularity >= 5) return "medium";
  return "low";
}

export function currentPrice(bike: Pick<Bike, "basePrice" | "popularity">): number {
  return Math.round(bike.basePrice * demandMultiplier(bike.popularity) * 100) / 100;
}

export interface PricingBreakdown {
  basePrice: number;
  days: number;
  weekendDays: number;
  weekdayDays: number;
  weekendMultiplier: number;
  demandMultiplier: number;
  subtotal: number;
  total: number;
  breakdown: { date: string; dayPrice: number; isWeekend: boolean }[];
}

export function priceQuote(
  bike: Pick<Bike, "basePrice" | "popularity">,
  startDate: string,
  endDate: string,
): PricingBreakdown {
  const start = new Date(startDate + "T00:00:00Z");
  const end = new Date(endDate + "T00:00:00Z");
  const dm = demandMultiplier(bike.popularity);
  const days: { date: string; dayPrice: number; isWeekend: boolean }[] = [];
  let weekendDays = 0;
  let weekdayDays = 0;
  let subtotal = 0;
  for (
    let d = new Date(start);
    d.getTime() <= end.getTime();
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    const day = d.getUTCDay();
    const isWeekend = day === 0 || day === 6;
    const dayPrice =
      Math.round(
        bike.basePrice * dm * (isWeekend ? WEEKEND_MULTIPLIER : 1) * 100,
      ) / 100;
    days.push({ date: d.toISOString().slice(0, 10), dayPrice, isWeekend });
    subtotal += dayPrice;
    if (isWeekend) weekendDays++;
    else weekdayDays++;
  }
  return {
    basePrice: bike.basePrice,
    days: days.length,
    weekendDays,
    weekdayDays,
    weekendMultiplier: WEEKEND_MULTIPLIER,
    demandMultiplier: dm,
    subtotal: Math.round(subtotal * 100) / 100,
    total: Math.round(subtotal * 100) / 100,
    breakdown: days,
  };
}
