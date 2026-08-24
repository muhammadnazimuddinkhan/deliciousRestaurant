import { describe, expect, it } from "vitest";
import {
  buildReceiptCopies,
  type ReceiptInput,
  type RestaurantProfile,
} from "../../src/renderer/lib/receipt";

const profile: RestaurantProfile = {
  name: "Delicious Restaurant",
  address: "",
  phone: "",
  receiptFooter: "",
};

const sample: ReceiptInput = {
  orderId: 1024,
  createdAt: "2026-08-24T14:05:00.000Z",
  paidAt: "2026-08-24T14:06:00.000Z",
  lines: [
    { name: "Biryani", quantity: 2, unitPriceCents: 35000, lineTotalCents: 70000 },
    { name: "Kebab Plate", quantity: 1, unitPriceCents: 65000, lineTotalCents: 65000 },
  ],
  subtotalCents: 135000,
  discountCents: 5000,
  taxRateBps: 1000,
  taxCents: 13000,
  totalCents: 143000,
  payments: [
    {
      method: "CASH",
      amountCents: 143000,
      tenderedCents: 150000,
      changeCents: 7000,
      status: "PAID",
    },
  ],
};

describe("receipt copy mapping", () => {
  const copies = buildReceiptCopies(sample, {
    profile,
    cashierName: "m.raheem",
    now: new Date("2026-08-24T14:07:00"),
  });

  it("produces both labeled copies", () => {
    expect(copies.cashier.banner).toBe("CASHIER COPY");
    expect(copies.customer.banner).toBe("CUSTOMER COPY");
  });

  it("includes the full field set on each copy", () => {
    for (const copy of [copies.cashier, copies.customer]) {
      expect(copy.orderNumber).toBe("#1024");
      expect(copy.cashierName).toBe("m.raheem");
      expect(copy.dateText).toMatch(/^\d{2}-[A-Za-z]{3}-\d{4}$/);
      expect(copy.timeText).toMatch(/^\d{2}:\d{2}$/);
      expect(copy.lines).toHaveLength(2);
      expect(copy.lines[0]).toMatchObject({ name: "Biryani", qtyLabel: "2 x Biryani" });
      expect(copy.subtotal).toBe("Rs. 1,350");
      expect(copy.discount).toBe("Rs. -50");
      expect(copy.taxLabel).toContain("10.00%");
      expect(copy.tax).toBe("Rs. 130");
      expect(copy.total).toBe("Rs. 1,430");
      expect(copy.paymentRows).toHaveLength(1);
      expect(copy.paymentRows[0].method).toBe("Cash");
      expect(copy.paymentRows[0].tendered).toBe("Rs. 1,500");
      expect(copy.paymentRows[0].change).toBe("Rs. 70");
    }
  });

  it("omits blank optional profile fields and footer", () => {
    expect(copies.cashier.profile.address).toBeUndefined();
    expect(copies.cashier.profile.phone).toBeUndefined();
    expect(copies.cashier.footer).toBeUndefined();
  });

  it("renders configured identity and footer", () => {
    const withProfile = buildReceiptCopies(sample, {
      profile: {
        name: "Delicious BBQ",
        address: "Gulberg, Lahore",
        phone: "+92 300 1234567",
        receiptFooter: "Thank you! Visit again.",
      },
      cashierName: "admin",
      now: new Date(),
    });
    expect(withProfile.cashier.profile.name).toBe("Delicious BBQ");
    expect(withProfile.cashier.profile.address).toBe("Gulberg, Lahore");
    expect(withProfile.cashier.footer).toBe("Thank you! Visit again.");
  });

  it("throws on malformed payloads", () => {
    expect(() =>
      buildReceiptCopies({ ...sample, totalCents: Number.NaN }, { profile, cashierName: "a" }),
    ).toThrow();
    expect(() =>
      buildReceiptCopies(
        { ...sample, lines: [{ ...sample.lines[0], unitPriceCents: Number.NaN }] },
        { profile, cashierName: "a" },
      ),
    ).toThrow();
  });
});
