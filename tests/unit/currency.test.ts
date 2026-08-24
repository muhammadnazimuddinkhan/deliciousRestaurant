import { describe, expect, it } from "vitest";
import { formatPkr, formatPkrSigned, parseRupeesToCents } from "../../src/renderer/lib/currency";

describe("PKR currency formatting", () => {
  it("formats whole rupee amounts without decimals", () => {
    expect(formatPkr(150000)).toBe("Rs. 1,500");
    expect(formatPkr(2500000)).toBe("Rs. 25,000");
    expect(formatPkr(0)).toBe("Rs. 0");
  });

  it("formats fractional amounts with two decimals", () => {
    expect(formatPkr(125050)).toBe("Rs. 1,250.50");
    expect(formatPkr(1)).toBe("Rs. 0.01");
    expect(formatPkr(99)).toBe("Rs. 0.99");
  });

  it("groups thousands at every scale", () => {
    expect(formatPkr(123456789)).toBe("Rs. 1,234,567.89");
  });

  it("formatPkrSigned marks negatives for discount/refund contexts", () => {
    expect(formatPkrSigned(-5000)).toBe("Rs. -50");
    expect(formatPkrSigned(5000)).toBe("Rs. 50");
  });

  it("parses rupee input to cents matching service conventions", () => {
    expect(parseRupeesToCents("1500")).toBe(150000);
    expect(parseRupeesToCents("4.50")).toBe(450);
    expect(parseRupeesToCents("0.1")).toBe(10);
    expect(parseRupeesToCents("")).toBe(0);
    expect(parseRupeesToCents("abc")).toBe(0);
  });

  it("round-trips formatted fractional values through the parser", () => {
    expect(parseRupeesToCents(formatPkr(125050).replace(/Rs\. |,/g, ""))).toBe(125050);
  });
});
