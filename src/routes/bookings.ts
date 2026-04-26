import { Router, type IRouter } from "express";
import { db, bikesTable, bookingsTable, usersTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import {
  CreateBookingBody,
  ListMyBookingsResponse,
  CreateBookingResponse,
  CancelBookingResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";
import { priceQuote } from "../lib/pricing";

const router: IRouter = Router();

function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return !(aEnd < bStart || bEnd < aStart);
}

router.get("/bookings", requireAuth, async (req, res): Promise<void> => {
  const userId = req.currentUser!.id;
  const rows = await db
    .select({
      id: bookingsTable.id,
      bikeId: bookingsTable.bikeId,
      userId: bookingsTable.userId,
      startDate: bookingsTable.startDate,
      endDate: bookingsTable.endDate,
      totalPrice: bookingsTable.totalPrice,
      status: bookingsTable.status,
      createdAt: bookingsTable.createdAt,
      bikeName: bikesTable.name,
      bikeImageUrl: bikesTable.imageUrl,
      userName: usersTable.name,
    })
    .from(bookingsTable)
    .innerJoin(bikesTable, eq(bookingsTable.bikeId, bikesTable.id))
    .innerJoin(usersTable, eq(bookingsTable.userId, usersTable.id))
    .where(eq(bookingsTable.userId, userId))
    .orderBy(sql`${bookingsTable.createdAt} desc`);

  res.json(
    ListMyBookingsResponse.parse(
      rows.map((r) => ({
        id: r.id,
        bikeId: r.bikeId,
        bikeName: r.bikeName,
        bikeImageUrl: r.bikeImageUrl,
        userId: r.userId,
        userName: r.userName,
        startDate: r.startDate,
        endDate: r.endDate,
        totalPrice: r.totalPrice,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
      })),
    ),
  );
});

router.post("/bookings", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateBookingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { bikeId } = parsed.data;
  const startDate = parsed.data.startDate.toISOString().slice(0, 10);
  const endDate = parsed.data.endDate.toISOString().slice(0, 10);
  if (startDate > endDate) {
    res.status(400).json({ error: "End date must be on or after start date" });
    return;
  }

  const [bike] = await db.select().from(bikesTable).where(eq(bikesTable.id, bikeId));
  if (!bike) {
    res.status(404).json({ error: "Bike not found" });
    return;
  }

  // Check for double-booking against confirmed bookings.
  const existing = await db
    .select()
    .from(bookingsTable)
    .where(
      and(eq(bookingsTable.bikeId, bikeId), eq(bookingsTable.status, "confirmed")),
    );
  for (const b of existing) {
    if (rangesOverlap(startDate, endDate, b.startDate, b.endDate)) {
      res
        .status(409)
        .json({ error: "Bike is already booked for those dates" });
      return;
    }
  }

  const quote = priceQuote(bike, startDate, endDate);
  const [booking] = await db
    .insert(bookingsTable)
    .values({
      userId: req.currentUser!.id,
      bikeId,
      startDate,
      endDate,
      totalPrice: quote.total,
      status: "confirmed",
    })
    .returning();
  if (!booking) {
    res.status(500).json({ error: "Failed to create booking" });
    return;
  }

  // Bump popularity to influence dynamic pricing and recommendations.
  await db
    .update(bikesTable)
    .set({ popularity: bike.popularity + 1 })
    .where(eq(bikesTable.id, bikeId));

  res.json(
    CreateBookingResponse.parse({
      id: booking.id,
      bikeId: booking.bikeId,
      bikeName: bike.name,
      bikeImageUrl: bike.imageUrl,
      userId: booking.userId,
      userName: req.currentUser!.name,
      startDate: booking.startDate,
      endDate: booking.endDate,
      totalPrice: booking.totalPrice,
      status: booking.status,
      createdAt: booking.createdAt.toISOString(),
    }),
  );
});

router.post(
  "/bookings/:id/cancel",
  requireAuth,
  async (req, res): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      res.status(400).json({ error: "Missing id" });
      return;
    }
    const [booking] = await db
      .select()
      .from(bookingsTable)
      .where(eq(bookingsTable.id, id));
    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    if (
      booking.userId !== req.currentUser!.id &&
      req.currentUser!.role !== "admin"
    ) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    const [updated] = await db
      .update(bookingsTable)
      .set({ status: "cancelled" })
      .where(eq(bookingsTable.id, id))
      .returning();
    if (!updated) {
      res.status(500).json({ error: "Failed to cancel booking" });
      return;
    }
    const [bike] = await db
      .select()
      .from(bikesTable)
      .where(eq(bikesTable.id, updated.bikeId));
    res.json(
      CancelBookingResponse.parse({
        id: updated.id,
        bikeId: updated.bikeId,
        bikeName: bike?.name ?? "",
        bikeImageUrl: bike?.imageUrl ?? "",
        userId: updated.userId,
        userName: req.currentUser!.name,
        startDate: updated.startDate,
        endDate: updated.endDate,
        totalPrice: updated.totalPrice,
        status: updated.status,
        createdAt: updated.createdAt.toISOString(),
      }),
    );
  },
);

export default router;
