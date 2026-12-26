import { describe, expect, it } from "vitest";
import {
  demoRetrySchedule,
  productionRetrySchedule,
  retryDelay,
} from "./retry.js";

describe("retry policy", () => {
  it("uses the accelerated demo schedule and caps at the final delay", () => {
    expect(demoRetrySchedule).toEqual([3, 6, 12]);
    expect(retryDelay(0, demoRetrySchedule)).toBe(3);
    expect(retryDelay(2, demoRetrySchedule)).toBe(12);
    expect(retryDelay(99, demoRetrySchedule)).toBe(12);
  });

  it("covers the original twenty-minute outage with the production schedule", () => {
    expect(productionRetrySchedule).toEqual([30, 120, 300, 900, 1800, 3600]);
    expect(
      productionRetrySchedule.reduce((sum, delay) => sum + delay, 0)
    ).toBeGreaterThan(20 * 60);
  });
});
