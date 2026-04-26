import { Router, type IRouter } from "express";
import { db, bikesTable, bookingsTable, usersTable } from "@workspace/db";
import { eq, sql, desc } from "drizzle-orm";
import {
  GetAdminStatsResponse,
  ListAllBookingsResponse,
  GetRevenueAnalyticsResponse,
  GetTopBikesResponse,
} from "@workspace/api-zod";
import { requireAdmin } from "../lib/auth";

const router: IRouter = Router();

router.get("/admin/stats", requireAdmin, async (_req, res): Promise<void> => {
  const [bikeRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(bikesTable);
  const [bookingRow] = await db
    .select({
      count: sql<number>`count(*)::int`,
      revenue: sql<number>`coalesce(sum(${bookingsTable.totalPrice})::float, 0)`,
    })
    .from(bookingsTable)
    .where(eq(bookingsTable.status, "confirmed"));
  const [userRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usersTable);
  const [activeRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(bookingsTable)
    .where(
      sql`${bookingsTable.status} = 'confirmed' AND ${bookingsTable.endDate} >= current_date`,
    );
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 7);
  const [weekRow] = await db
    .select({
      revenue: sql<number>`coalesce(sum(${bookingsTable.totalPrice})::float, 0)`,
    })
    .from(bookingsTable)
    .where(
      sql`${bookingsTable.createdAt} >= ${sevenDaysAgo.toISOString()} AND ${bookingsTable.status} = 'confirmed'`,
    );

  const totalBikes = bikeRow?.count ?? 0;
  const totalBookings = bookingRow?.count ?? 0;
  const totalRevenue = bookingRow?.revenue ?? 0;
  const totalUsers = userRow?.count ?? 0;
  const activeBookings = activeRow?.count ?? 0;
  const revenueThisWeek = weekRow?.revenue ?? 0;
  const averageBookingValue =
    totalBookings > 0 ? totalRevenue / totalBookings : 0;
  const utilizationRate =
    totalBikes > 0 ? Math.min(activeBookings / totalBikes, 1) : 0;

  res.json(
    GetAdminStatsResponse.parse({
      totalBikes,
      totalBookings,
      activeBookings,
      totalUsers,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      revenueThisWeek: Math.round(revenueThisWeek * 100) / 100,
      averageBookingValue: Math.round(averageBookingValue * 100) / 100,
      utilizationRate: Math.round(utilizationRate * 100) / 100,
    }),
  );
});

router.get("/admin/bookings", requireAdmin, async (_req, res): Promise<void> => {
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
    .orderBy(desc(bookingsTable.createdAt));

  res.json(
    ListAllBookingsResponse.parse(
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

router.get(
  "/admin/revenue",
  requireAdmin,
  async (_req, res): Promise<void> => {
    const dailyRows = await db
      .select({
        date: sql<string>`to_char(${bookingsTable.createdAt}, 'YYYY-MM-DD')`,
        revenue: sql<number>`coalesce(sum(${bookingsTable.totalPrice})::float, 0)`,
        bookings: sql<number>`count(*)::int`,
      })
      .from(bookingsTable)
      .where(
        sql`${bookingsTable.createdAt} >= current_date - interval '14 days' AND ${bookingsTable.status} = 'confirmed'`,
      )
      .groupBy(sql`to_char(${bookingsTable.createdAt}, 'YYYY-MM-DD')`)
      .orderBy(sql`to_char(${bookingsTable.createdAt}, 'YYYY-MM-DD')`);

    const typeRows = await db
      .select({
        type: bikesTable.type,
        revenue: sql<number>`coalesce(sum(${bookingsTable.totalPrice})::float, 0)`,
        count: sql<number>`count(*)::int`,
      })
      .from(bookingsTable)
      .innerJoin(bikesTable, eq(bookingsTable.bikeId, bikesTable.id))
      .where(eq(bookingsTable.status, "confirmed"))
      .groupBy(bikesTable.type);

    res.json(
      GetRevenueAnalyticsResponse.parse({
        daily: dailyRows.map((r) => ({
          date: r.date,
          revenue: Math.round(r.revenue * 100) / 100,
          bookings: r.bookings,
        })),
        byType: typeRows.map((r) => ({
          type: r.type,
          revenue: Math.round(r.revenue * 100) / 100,
          count: r.count,
        })),
      }),
    );
  },
);

router.get("/admin/top-bikes", requireAdmin, async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      bikeId: bikesTable.id,
      name: bikesTable.name,
      imageUrl: bikesTable.imageUrl,
      type: bikesTable.type,
      bookingCount: sql<number>`count(${bookingsTable.id})::int`,
      revenue: sql<number>`coalesce(sum(${bookingsTable.totalPrice})::float, 0)`,
    })
    .from(bikesTable)
    .leftJoin(bookingsTable, eq(bookingsTable.bikeId, bikesTable.id))
    .groupBy(bikesTable.id, bikesTable.name, bikesTable.imageUrl, bikesTable.type)
    .orderBy(desc(sql`count(${bookingsTable.id})`))
    .limit(10);

  res.json(
    GetTopBikesResponse.parse(
      rows.map((r) => ({
        bikeId: r.bikeId,
        name: r.name,
        imageUrl: r.imageUrl,
        type: r.type,
        bookingCount: r.bookingCount,
        revenue: Math.round(r.revenue * 100) / 100,
      })),
    ),
  );
});

export default router;
