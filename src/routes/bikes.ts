import { Router, type IRouter } from "express";
import { db, bikesTable, bookingsTable, type Bike } from "@workspace/db";
import { and, eq, gte, lte, ilike, or, sql } from "drizzle-orm";
import {
  CreateBikeBody,
  UpdateBikeBody,
  ListBikesResponse,
  GetBikeResponse,
  CreateBikeResponse,
  UpdateBikeResponse,
  GetBikePricingResponse,
} from "@workspace/api-zod";
import { requireAdmin } from "../lib/auth";
import { currentPrice, demandLevel, demandMultiplier, priceQuote } from "../lib/pricing";

const router: IRouter = Router();

function serializeBike(bike: Bike) {
  return {
    id: bike.id,
    name: bike.name,
    type: bike.type,
    description: bike.description,
    imageUrl: bike.imageUrl,
    basePrice: bike.basePrice,
    currentPrice: currentPrice(bike),
    location: bike.location,
    latitude: bike.latitude,
    longitude: bike.longitude,
    rating: bike.rating,
    reviewCount: bike.reviewCount,
    available: bike.available,
    popularity: bike.popularity,
    demandLevel: demandLevel(bike.popularity),
    priceMultiplier: demandMultiplier(bike.popularity),
    features: bike.features ?? [],
  };
}

router.get("/bikes", async (req, res): Promise<void> => {
  const { type, location, minPrice, maxPrice, search } = req.query;
  const conditions = [];
  if (typeof type === "string" && type.length > 0)
    conditions.push(eq(bikesTable.type, type));
  if (typeof location === "string" && location.length > 0)
    conditions.push(eq(bikesTable.location, location));
  if (typeof minPrice === "string" && minPrice.length > 0)
    conditions.push(gte(bikesTable.basePrice, Number(minPrice)));
  if (typeof maxPrice === "string" && maxPrice.length > 0)
    conditions.push(lte(bikesTable.basePrice, Number(maxPrice)));
  if (typeof search === "string" && search.length > 0) {
    const pattern = `%${search}%`;
    const cond = or(
      ilike(bikesTable.name, pattern),
      ilike(bikesTable.description, pattern),
      ilike(bikesTable.type, pattern),
    );
    if (cond) conditions.push(cond);
  }

  const rows = conditions.length
    ? await db
        .select()
        .from(bikesTable)
        .where(and(...conditions))
    : await db.select().from(bikesTable);

  res.json(ListBikesResponse.parse(rows.map(serializeBike)));
});

router.get("/bikes/:id", async (req, res): Promise<void> => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id) {
    res.status(400).json({ error: "Missing id" });
    return;
  }
  const [bike] = await db.select().from(bikesTable).where(eq(bikesTable.id, id));
  if (!bike) {
    res.status(404).json({ error: "Bike not found" });
    return;
  }

  const conflicts = await db
    .select({
      startDate: bookingsTable.startDate,
      endDate: bookingsTable.endDate,
    })
    .from(bookingsTable)
    .where(
      and(eq(bookingsTable.bikeId, id), eq(bookingsTable.status, "confirmed")),
    );

  const unavailableDates = new Set<string>();
  for (const c of conflicts) {
    const s = new Date(c.startDate + "T00:00:00Z");
    const e = new Date(c.endDate + "T00:00:00Z");
    for (
      let d = new Date(s);
      d.getTime() <= e.getTime();
      d.setUTCDate(d.getUTCDate() + 1)
    ) {
      unavailableDates.add(d.toISOString().slice(0, 10));
    }
  }

  res.json(
    GetBikeResponse.parse({
      ...serializeBike(bike),
      unavailableDates: Array.from(unavailableDates).sort(),
    }),
  );
});

router.get("/bikes/:id/pricing", async (req, res): Promise<void> => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const startDate = req.query.startDate;
  const endDate = req.query.endDate;
  if (!id || typeof startDate !== "string" || typeof endDate !== "string") {
    res.status(400).json({ error: "Missing id, startDate, or endDate" });
    return;
  }
  const [bike] = await db.select().from(bikesTable).where(eq(bikesTable.id, id));
  if (!bike) {
    res.status(404).json({ error: "Bike not found" });
    return;
  }
  const quote = priceQuote(bike, startDate, endDate);
  res.json(GetBikePricingResponse.parse(quote));
});

router.post("/bikes", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateBikeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [bike] = await db
    .insert(bikesTable)
    .values({
      name: parsed.data.name,
      type: parsed.data.type,
      description: parsed.data.description,
      imageUrl: parsed.data.imageUrl,
      basePrice: parsed.data.basePrice,
      location: parsed.data.location,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      features: parsed.data.features ?? [],
    })
    .returning();
  if (!bike) {
    res.status(500).json({ error: "Failed to create bike" });
    return;
  }
  res.json(CreateBikeResponse.parse(serializeBike(bike)));
});

router.patch("/bikes/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id) {
    res.status(400).json({ error: "Missing id" });
    return;
  }
  const parsed = UpdateBikeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [bike] = await db
    .update(bikesTable)
    .set(parsed.data)
    .where(eq(bikesTable.id, id))
    .returning();
  if (!bike) {
    res.status(404).json({ error: "Bike not found" });
    return;
  }
  res.json(UpdateBikeResponse.parse(serializeBike(bike)));
});

router.delete("/bikes/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id) {
    res.status(400).json({ error: "Missing id" });
    return;
  }
  const [bike] = await db.delete(bikesTable).where(eq(bikesTable.id, id)).returning();
  if (!bike) {
    res.status(404).json({ error: "Bike not found" });
    return;
  }
  res.json({ success: true, message: "Bike deleted" });
});

// helper used elsewhere
export { serializeBike };
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _suppress = sql;
export default router;
