import { describe, expect, it } from "vitest";
import {
  bucketOf,
  canEdit,
  dayStart,
  matchesSearch,
  summarize,
} from "../../src/renderer/lib/orderStatus";

const ALL_STATUSES = ["DRAFT", "CONFIRMED", "PAID", "COMPLETED", "CANCELLED", "REFUNDED"];

function searchable(overrides: Partial<Parameters<typeof matchesSearch>[0]> = {}) {
  return {
    id: 7,
    status: "DRAFT",
    customerName: null as string | null,
    tableLabel: null as string | null,
    ...overrides,
  };
}

describe("order status bucket mapping", () => {
  it("maps every stored status to exactly one of the four spec buckets", () => {
    expect(bucketOf("DRAFT")).toBe("PENDING");
    expect(bucketOf("CONFIRMED")).toBe("PREPARING");
    expect(bucketOf("PAID")).toBe("COMPLETED");
    expect(bucketOf("COMPLETED")).toBe("COMPLETED");
    expect(bucketOf("CANCELLED")).toBe("CANCELLED");
    expect(bucketOf("REFUNDED")).toBe("CANCELLED");
  });

  it("partitions all six statuses with no gaps", () => {
    const buckets = new Set(ALL_STATUSES.map(bucketOf));
    expect(buckets).toEqual(new Set(["PENDING", "PREPARING", "COMPLETED", "CANCELLED"]));
  });

  it("treats unknown statuses defensively as preparing-side pending? no — throws", () => {
    // Stored statuses are a closed set; anything else is a programming error.
    expect(() => bucketOf("SOMETHING_ELSE")).toThrow(/unknown/i);
  });
});

describe("dayStart", () => {
  it("returns local midnight for the same calendar date", () => {
    const now = new Date(2026, 7, 25, 15, 42, 9, 512);
    const start = dayStart(now);
    expect(start.getFullYear()).toBe(2026);
    expect(start.getMonth()).toBe(7);
    expect(start.getDate()).toBe(25);
    expect(start.getHours()).toBe(0);
    expect(start.getMinutes()).toBe(0);
    expect(start.getSeconds()).toBe(0);
    expect(start.getMilliseconds()).toBe(0);
  });

  it("keeps orders after midnight on the following day separate", () => {
    const lateNight = new Date(2026, 7, 25, 23, 59, 59);
    const justAfter = new Date(2026, 7, 26, 0, 0, 1);
    expect(dayStart(lateNight).getTime()).toBeLessThan(justAfter.getTime());
  });
});

describe("summarize", () => {
  it("counts five summary numbers from mixed-status fixtures", () => {
    const counts = summarize([
      { status: "DRAFT" },
      { status: "DRAFT" },
      { status: "CONFIRMED" },
      { status: "PAID" },
      { status: "COMPLETED" },
      { status: "COMPLETED" },
      { status: "CANCELLED" },
      { status: "REFUNDED" },
    ]);
    expect(counts).toEqual({
      total: 8,
      pending: 2,
      preparing: 1,
      completed: 3,
      cancelled: 2,
    });
  });

  it("returns zeroed counters for an empty day", () => {
    expect(summarize([])).toEqual({
      total: 0,
      pending: 0,
      preparing: 0,
      completed: 0,
      cancelled: 0,
    });
  });
});

describe("matchesSearch", () => {
  it("matches order numbers with or without the # prefix, partially", () => {
    expect(matchesSearch(searchable({ id: 123 }), "123")).toBe(true);
    expect(matchesSearch(searchable({ id: 123 }), "#123")).toBe(true);
    expect(matchesSearch(searchable({ id: 123 }), "23")).toBe(true);
    expect(matchesSearch(searchable({ id: 123 }), "#12")).toBe(true);
    expect(matchesSearch(searchable({ id: 123 }), "124")).toBe(false);
  });

  it("matches customer names case-insensitively and partially", () => {
    const o = searchable({ customerName: "Ali Khan" });
    expect(matchesSearch(o, "ali")).toBe(true);
    expect(matchesSearch(o, "KHAN")).toBe(true);
    expect(matchesSearch(o, "li K")).toBe(true);
    expect(matchesSearch(o, "aslam")).toBe(false);
  });

  it("matches table labels", () => {
    const o = searchable({ tableLabel: "T4" });
    expect(matchesSearch(o, "t4")).toBe(true);
    expect(matchesSearch(o, "T")).toBe(true);
    expect(matchesSearch(o, "T5")).toBe(false);
  });

  it("never matches absent optional fields", () => {
    expect(matchesSearch(searchable(), "ali")).toBe(false);
    expect(matchesSearch(searchable(), "null")).toBe(false);
  });

  it("treats empty or whitespace queries as match-everything", () => {
    expect(matchesSearch(searchable(), "")).toBe(true);
    expect(matchesSearch(searchable(), "   ")).toBe(true);
  });
});

describe("canEdit", () => {
  const base = { id: 1, customerName: null, tableLabel: null };

  it("allows drafts and confirmed orders without captured payments", () => {
    expect(canEdit({ ...base, status: "DRAFT" })).toBe(true);
    expect(canEdit({ ...base, status: "CONFIRMED", payments: [{ status: "PENDING" }] })).toBe(true);
    expect(canEdit({ ...base, status: "CONFIRMED" })).toBe(true);
  });

  it("blocks confirmed orders with captured payments and terminal statuses", () => {
    expect(canEdit({ ...base, status: "CONFIRMED", payments: [{ status: "PAID" }] })).toBe(false);
    expect(canEdit({ ...base, status: "PAID" })).toBe(false);
    expect(canEdit({ ...base, status: "COMPLETED" })).toBe(false);
    expect(canEdit({ ...base, status: "CANCELLED" })).toBe(false);
    expect(canEdit({ ...base, status: "REFUNDED" })).toBe(false);
  });
});
