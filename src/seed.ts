
  import { db, bikesTable, usersTable, bookingsTable } from "@workspace/db";
  import bcrypt from "bcryptjs";

  async function main() {
    // Wipe in dependency order
    await db.delete(bookingsTable);
    await db.delete(bikesTable);
    await db.delete(usersTable);

    const adminHash = await bcrypt.hash("admin123", 10);
    const userHash = await bcrypt.hash("rider123", 10);

    const [admin] = await db
      .insert(usersTable)
      .values({ name: "Admin", email: "admin@veloai.com", passwordHash: adminHash, role: "admin" })
      .returning();
    const [rider] = await db
      .insert(usersTable)
      .values({ name: "Avery Rider", email: "rider@veloai.com", passwordHash: userHash, role: "user" })
      .returning();

    const bikes = [
  {
    "name": "Aurora Glide X1",
    "type": "Electric",
    "description": "Whisper-quiet pedal-assist e-bike with 80km range and integrated turn signals.",
    "basePrice": 32,
    "location": "Brooklyn, NY",
    "latitude": 40.6782,
    "longitude": -73.9442,
    "rating": 4.9,
    "reviewCount": 138,
    "popularity": 22,
    "features": [
      "Pedal Assist",
      "80km Range",
      "Turn Signals",
      "USB Port"
    ],
    "imageUrl": "/attached_assets/bikes/aurora-glide-x1.png"
  },
  {
    "name": "Summit Vortex",
    "type": "Mountain",
    "description": "Full-suspension trail crusher built for technical singletrack.",
    "basePrice": 28,
    "location": "Boulder, CO",
    "latitude": 40.015,
    "longitude": -105.2705,
    "rating": 4.8,
    "reviewCount": 92,
    "popularity": 17,
    "features": [
      "Full Suspension",
      "Hydraulic Brakes",
      "29 inch wheels"
    ],
    "imageUrl": "/attached_assets/bikes/summit-vortex.png"
  },
  {
    "name": "Boulevard Cruiser",
    "type": "Cruiser",
    "description": "Relaxed beach cruiser with a wicker basket and chromed bell.",
    "basePrice": 14,
    "location": "Santa Monica, CA",
    "latitude": 34.0195,
    "longitude": -118.4912,
    "rating": 4.6,
    "reviewCount": 64,
    "popularity": 8,
    "features": [
      "Comfort Saddle",
      "Front Basket",
      "Beach Tires"
    ],
    "imageUrl": "/attached_assets/bikes/boulevard-cruiser.png"
  },
  {
    "name": "Velocity Carbon Pro",
    "type": "Road",
    "description": "Aero carbon road bike with electronic shifting for serious riders.",
    "basePrice": 38,
    "location": "Brooklyn, NY",
    "latitude": 40.6892,
    "longitude": -73.9542,
    "rating": 4.9,
    "reviewCount": 110,
    "popularity": 14,
    "features": [
      "Carbon Frame",
      "Electronic Shifting",
      "Aero Wheels"
    ],
    "imageUrl": "/attached_assets/bikes/velocity-carbon-pro.png"
  },
  {
    "name": "Metro Hopper",
    "type": "City",
    "description": "Compact urban commuter with internal hub gears and rack mounts.",
    "basePrice": 18,
    "location": "Chicago, IL",
    "latitude": 41.8781,
    "longitude": -87.6298,
    "rating": 4.5,
    "reviewCount": 44,
    "popularity": 9,
    "features": [
      "Internal Hub",
      "Fenders",
      "Rear Rack"
    ],
    "imageUrl": "/attached_assets/bikes/metro-hopper.png"
  },
  {
    "name": "Hybrid Drift 700",
    "type": "Hybrid",
    "description": "Versatile hybrid bike that handles paved paths and light gravel.",
    "basePrice": 20,
    "location": "Austin, TX",
    "latitude": 30.2672,
    "longitude": -97.7431,
    "rating": 4.4,
    "reviewCount": 38,
    "popularity": 6,
    "features": [
      "Disc Brakes",
      "Tubeless Ready",
      "Suspension Seat Post"
    ],
    "imageUrl": "/attached_assets/bikes/hybrid-drift-700.png"
  },
  {
    "name": "Nimbus Volt",
    "type": "Electric",
    "description": "Folding e-bike that fits under your desk and unfolds in 3 seconds.",
    "basePrice": 26,
    "location": "Austin, TX",
    "latitude": 30.2672,
    "longitude": -97.7331,
    "rating": 4.7,
    "reviewCount": 71,
    "popularity": 12,
    "features": [
      "Folding",
      "Pedal Assist",
      "Disc Brakes"
    ],
    "imageUrl": "/attached_assets/bikes/nimbus-volt.png"
  },
  {
    "name": "Trailblazer Iron",
    "type": "Mountain",
    "description": "Hardtail mountain bike with steel frame and dropper post.",
    "basePrice": 22,
    "location": "Boulder, CO",
    "latitude": 40.025,
    "longitude": -105.2605,
    "rating": 4.6,
    "reviewCount": 53,
    "popularity": 5,
    "features": [
      "Hardtail",
      "Dropper Post",
      "27.5 inch wheels"
    ],
    "imageUrl": "/attached_assets/bikes/trailblazer-iron.png"
  },
  {
    "name": "Coast Glider",
    "type": "Cruiser",
    "description": "Single-speed cruiser with wide whitewall tires and leather grips.",
    "basePrice": 12,
    "location": "Santa Monica, CA",
    "latitude": 34.0095,
    "longitude": -118.4812,
    "rating": 4.5,
    "reviewCount": 41,
    "popularity": 4,
    "features": [
      "Single Speed",
      "Whitewall Tires",
      "Leather Grips"
    ],
    "imageUrl": "/attached_assets/bikes/coast-glider.png"
  },
  {
    "name": "Pulse City S",
    "type": "City",
    "description": "Belt-driven smart bike with built-in GPS and theft alerts.",
    "basePrice": 24,
    "location": "Chicago, IL",
    "latitude": 41.8881,
    "longitude": -87.6198,
    "rating": 4.8,
    "reviewCount": 83,
    "popularity": 11,
    "features": [
      "Belt Drive",
      "GPS Tracking",
      "Smart Alerts"
    ],
    "imageUrl": "/attached_assets/bikes/pulse-city-s.png"
  }
];

    const inserted = await db.insert(bikesTable).values(bikes).returning();

    // A few sample bookings for the rider so recommendations and analytics have data
    const today = new Date();
    function ymd(d) { return d.toISOString().slice(0, 10); }
    function offset(days) { const d = new Date(today); d.setUTCDate(d.getUTCDate() + days); return d; }
    const sampleBookings = [
      { bikeName: "Boulevard Cruiser", start: -25, end: -22 },
      { bikeName: "Coast Glider", start: -14, end: -12 },
      { bikeName: "Velocity Carbon Pro", start: -6, end: -4 },
      { bikeName: "Nimbus Volt", start: 3, end: 5 },
    ];
    for (const sb of sampleBookings) {
      const bike = inserted.find(b => b.name === sb.bikeName);
      if (!bike) continue;
      const days = sb.end - sb.start + 1;
      await db.insert(bookingsTable).values({
        userId: rider.id, bikeId: bike.id,
        startDate: ymd(offset(sb.start)),
        endDate: ymd(offset(sb.end)),
        totalPrice: Math.round(days * bike.basePrice * 1.1 * 100) / 100,
        status: "confirmed",
      });
    }

    // Throw extra anonymous bookings to populate revenue charts
    for (let i = 0; i < 18; i++) {
      const bike = inserted[Math.floor(Math.random() * inserted.length)];
      const startOffset = -Math.floor(Math.random() * 13);
      const len = 1 + Math.floor(Math.random() * 4);
      const start = offset(startOffset);
      const end = offset(startOffset + len);
      await db.insert(bookingsTable).values({
        userId: admin.id, bikeId: bike.id,
        startDate: ymd(start), endDate: ymd(end),
        totalPrice: Math.round(len * bike.basePrice * 1.15 * 100) / 100,
        status: "confirmed",
      });
    }

    console.log("Seed complete. Bikes:", inserted.length);
    process.exit(0);
  }
  main().catch(e => { console.error(e); process.exit(1); });
  