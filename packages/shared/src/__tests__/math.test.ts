import { describe, expect, it } from "vitest";
import { distributeProportional, distributeEven } from "../math";

describe("distributeProportional", () => {
  it("combines duplicate weights without losing cents", () => {
    expect(distributeProportional(100, [
      { participantId: "alice", weight: 1 },
      { participantId: "alice", weight: 1 },
      { participantId: "bob", weight: 1 },
    ])).toEqual({ alice: 67, bob: 33 });
  });
  it("distributes evenly with equal weights", () => {
    const result = distributeProportional(1000, [
      { participantId: "a", weight: 1 },
      { participantId: "b", weight: 1 },
    ]);
    expect(result).toEqual({ a: 500, b: 500 });
  });

  it("distributes proportionally with different weights", () => {
    const result = distributeProportional(1000, [
      { participantId: "a", weight: 2 },
      { participantId: "b", weight: 1 },
    ]);
    expect(result).toEqual({ a: 667, b: 333 });
  });

  it("handles remainder distribution correctly", () => {
    const result = distributeProportional(100, [
      { participantId: "a", weight: 1 },
      { participantId: "b", weight: 1 },
      { participantId: "c", weight: 1 },
    ]);
    // 100 / 3 = 33.33... each, total = 99, remainder = 1
    expect(result.a + result.b + result.c).toBe(100);
  });

  it("handles zero total", () => {
    const result = distributeProportional(0, [
      { participantId: "a", weight: 1 },
      { participantId: "b", weight: 1 },
    ]);
    expect(result).toEqual({ a: 0, b: 0 });
  });

  it("throws on no positive weights", () => {
    expect(() => distributeProportional(100, [
      { participantId: "a", weight: 0 },
    ])).toThrow();
  });

  it("ignores zero-weight participants", () => {
    const result = distributeProportional(100, [
      { participantId: "a", weight: 1 },
      { participantId: "b", weight: 0 },
    ]);
    expect(result).toEqual({ a: 100 });
  });
});

describe("distributeEven", () => {
  it("distributes evenly among participants", () => {
    const result = distributeEven(1000, ["a", "b"]);
    expect(result).toEqual({ a: 500, b: 500 });
  });

  it("handles odd divisions", () => {
    const result = distributeEven(100, ["a", "b", "c"]);
    expect(result.a + result.b + result.c).toBe(100);
  });
});
