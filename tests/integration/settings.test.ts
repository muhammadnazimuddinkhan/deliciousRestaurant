import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeDb } from "../helpers/db";
import {
  getRestaurantProfile,
  updateRestaurantProfile,
} from "../../server/services/settings.service";

let db: Awaited<ReturnType<typeof makeDb>>;
beforeEach(async () => {
  db = await makeDb();
});
afterEach(async () => {
  await db.cleanup();
});

describe("restaurant profile settings", () => {
  it("returns defaults when nothing is configured", async () => {
    const p = await getRestaurantProfile(db.prisma);
    expect(p).toEqual({
      name: "Delicious Restaurant",
      address: "",
      phone: "",
      receiptFooter: "",
    });
  });

  it("persists updates through the existing key/value store", async () => {
    await updateRestaurantProfile(db.prisma, {
      name: "Delicious BBQ",
      address: "Gulberg, Lahore",
      phone: "+92 300 1234567",
      receiptFooter: "Shukriya!",
    });
    const p = await getRestaurantProfile(db.prisma);
    expect(p.name).toBe("Delicious BBQ");
    expect(p.address).toBe("Gulberg, Lahore");

    const rows = await db.prisma.applicationSetting.findMany({
      where: { key: { startsWith: "restaurant." } },
    });
    expect(rows.map((r) => r.key).sort()).toEqual([
      "restaurant.address",
      "restaurant.name",
      "restaurant.phone",
      "restaurant.receiptFooter",
    ]);
  });

  it("trims whitespace and enforces length limits", async () => {
    await expect(updateRestaurantProfile(db.prisma, { name: "   " })).rejects.toThrow(/required/);
    await expect(updateRestaurantProfile(db.prisma, { name: "x".repeat(61) })).rejects.toThrow(
      /60 characters/,
    );
    await expect(
      updateRestaurantProfile(db.prisma, { name: "Ok", address: "y".repeat(201) }),
    ).rejects.toThrow(/200 characters/);
    const p = await updateRestaurantProfile(db.prisma, { name: "  Spaced  " });
    expect(p.name).toBe("Spaced");
  });

  it("allows clearing back to blanks", async () => {
    await updateRestaurantProfile(db.prisma, { name: "A", address: "somewhere" });
    const p = await updateRestaurantProfile(db.prisma, { name: "A", address: "" });
    expect(p.address).toBe("");
  });
});
