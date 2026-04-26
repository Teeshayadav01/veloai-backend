import { Router, type IRouter } from "express";
import { db, bikesTable } from "@workspace/db";
import { ListLocationsResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/locations", async (_req, res): Promise<void> => {
  const rows = await db.select().from(bikesTable);
  const map = new Map<
    string,
    { name: string; latitude: number; longitude: number; bikeCount: number }
  >();
  for (const b of rows) {
    const existing = map.get(b.location);
    if (existing) {
      existing.bikeCount += 1;
    } else {
      map.set(b.location, {
        name: b.location,
        latitude: b.latitude,
        longitude: b.longitude,
        bikeCount: 1,
      });
    }
  }
  res.json(ListLocationsResponse.parse(Array.from(map.values())));
});

export default router;
