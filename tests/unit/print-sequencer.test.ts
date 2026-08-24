import { describe, expect, it } from "vitest";
import { printCopiesSequentially, validatePrintInput, type PrintHost } from "../../electron/print";

function makeHost(): { host: PrintHost; order: string[] } {
  const order: string[] = [];
  return {
    order,
    host: {
      loadUrl: async (url) => {
        const m = url.match(/id%3D(\w+)/);
        order.push(`load:${m?.[1] ?? url.slice(0, 24)}`);
      },
      print: (_opts, cb) => {
        void _opts;
        setImmediate(() => cb(true));
      },
      destroy: () => undefined,
    },
  };
}

describe("printCopiesSequentially", () => {
  it("submits cashier copy before customer copy", async () => {
    const { host, order } = makeHost();
    const results = await printCopiesSequentially(
      [
        { id: "cashier", html: `<html id=cashier></html>` },
        { id: "customer", html: `<html id=customer></html>` },
      ],
      host,
    );
    expect(results).toEqual([
      { id: "cashier", ok: true },
      { id: "customer", ok: true },
    ]);
    expect(order[0]).toContain("cashier");
    expect(order[1]).toContain("customer");
  });

  it("reports per-copy failure without blocking the next job", async () => {
    const calls: string[] = [];
    const failingHost: PrintHost = {
      loadUrl: async () => calls.push("load"),
      print: (opts, cb) => {
        calls.push(opts.silent ? "print-silent" : "print");
        if (calls.filter((c) => c.startsWith("print")).length === 1) {
          cb(false, "printer offline");
          return;
        }
        cb(true);
      },
      destroy: () => undefined,
    };
    const results = await printCopiesSequentially(
      [
        { id: "cashier", html: "<html></html>" },
        { id: "customer", html: "<html></html>" },
      ],
      failingHost,
    );
    expect(results[0]).toEqual({ id: "cashier", ok: false, failureReason: "printer offline" });
    expect(results[1]).toEqual({ id: "customer", ok: true });
    expect(calls.filter((c) => c.startsWith("print")).length).toBe(2);
  });

  it("honours silent flag per copy", async () => {
    const optsSeen: boolean[] = [];
    const host: PrintHost = {
      loadUrl: async () => undefined,
      print: (opts, cb) => {
        optsSeen.push(opts.silent);
        cb(true);
      },
      destroy: () => undefined,
    };
    await printCopiesSequentially(
      [
        { id: "cashier", html: "<a/>" },
        { id: "customer", html: "<b/>", silent: true },
      ],
      host,
    );
    expect(optsSeen).toEqual([false, true]);
  });
});

describe("validatePrintInput", () => {
  it("accepts a well-formed request and normalizes optional fields", () => {
    const out = validatePrintInput({
      copies: [{ id: "cashier", html: "<x/>", silent: true }],
    });
    expect(out).toEqual([{ id: "cashier", html: "<x/>", silent: true }]);
  });

  it("rejects malformed requests before any window is created", () => {
    expect(() => validatePrintInput(null)).toThrow(/copies array/);
    expect(() => validatePrintInput({ copies: [] })).toThrow(/copies array/);
    expect(() => validatePrintInput({ copies: [{ id: "nope", html: "<x/>" }] })).toThrow(/copy id/);
    expect(() => validatePrintInput({ copies: [{ id: "cashier", html: "   " }] })).toThrow(/html/);
  });
});
