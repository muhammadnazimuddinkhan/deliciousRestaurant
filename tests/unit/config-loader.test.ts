import { describe, expect, it } from "vitest";
import { CONFIG_DEFAULTS, parseConfig } from "../../server/services/config.service";

describe("parseConfig", () => {
  it("returns safe defaults for no rows", () => {
    const { config, warnings } = parseConfig([]);
    expect(config).toEqual(CONFIG_DEFAULTS);
    expect(warnings).toHaveLength(0);
  });

  it("applies valid overrides", () => {
    const { config, warnings } = parseConfig([
      { key: "windowWidth", value: "1400" },
      { key: "windowHeight", value: "900" },
      { key: "logLevel", value: "debug" },
    ]);
    expect(config.windowWidth).toBe(1400);
    expect(config.windowHeight).toBe(900);
    expect(config.logLevel).toBe("DEBUG");
    expect(warnings).toHaveLength(0);
  });

  it("falls back with warning on invalid integers", () => {
    const { config, warnings } = parseConfig([{ key: "windowWidth", value: "banana" }]);
    expect(config.windowWidth).toBe(CONFIG_DEFAULTS.windowWidth);
    expect(warnings.some((w) => w.includes("windowWidth"))).toBe(true);
  });

  it("falls back with warning on invalid log level", () => {
    const { config, warnings } = parseConfig([{ key: "logLevel", value: "shouty" }]);
    expect(config.logLevel).toBe("INFO");
    expect(warnings.some((w) => w.includes("logLevel"))).toBe(true);
  });
});
