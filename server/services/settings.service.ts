import type { PrismaClient } from "@prisma/client";
import { expectedError } from "../lib/errors";

export interface RestaurantProfile {
  name: string;
  address: string;
  phone: string;
  receiptFooter: string;
}

export const RESTAURANT_PROFILE_DEFAULTS: RestaurantProfile = {
  name: "Delicious Restaurant",
  address: "",
  phone: "",
  receiptFooter: "",
};

const KEYS = {
  name: "restaurant.name",
  address: "restaurant.address",
  phone: "restaurant.phone",
  receiptFooter: "restaurant.receiptFooter",
} as const;

const LIMITS = { name: 60, address: 200, phone: 40, receiptFooter: 200 } as const;

function clean(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function getRestaurantProfile(prisma: PrismaClient): Promise<RestaurantProfile> {
  const rows = await prisma.applicationSetting.findMany({
    where: { key: { startsWith: "restaurant." } },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const read = (key: string): string => clean(map.get(key));
  return {
    name: read(KEYS.name) || RESTAURANT_PROFILE_DEFAULTS.name,
    address: read(KEYS.address),
    phone: read(KEYS.phone),
    receiptFooter: read(KEYS.receiptFooter),
  };
}

export async function updateRestaurantProfile(
  prisma: PrismaClient,
  input: Partial<Record<keyof RestaurantProfile, string>>,
): Promise<RestaurantProfile> {
  const next = { ...(await getRestaurantProfile(prisma)) };

  for (const field of Object.keys(KEYS) as (keyof RestaurantProfile)[]) {
    if (!(field in input)) continue;
    const value = clean(input[field]);
    const limit = LIMITS[field];
    if (field === "name" && !value) {
      throw expectedError("Restaurant name is required.");
    }
    if (value.length > limit) {
      throw expectedError(`${field} must be at most ${limit} characters.`);
    }
    next[field] = value;
  }

  const writes = (Object.keys(KEYS) as (keyof RestaurantProfile)[]).map((field) =>
    prisma.applicationSetting.upsert({
      where: { key: KEYS[field] },
      update: { value: next[field] },
      create: {
        key: KEYS[field],
        value: next[field],
        description: `Restaurant profile ${field}`,
        isSensitive: false,
      },
    }),
  );
  await prisma.$transaction(writes);
  return next;
}
