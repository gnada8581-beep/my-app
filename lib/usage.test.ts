import { describe, expect, it } from "vitest";
import { addUsage, usedToday } from "./usage";

// 한국 시간 2026-12-15 23:59와 2026-12-16 00:00
const night = new Date("2026-12-15T14:59:00Z");
const midnight = new Date("2026-12-15T15:00:00Z");

describe("하루 상담 횟수", () => {
  it("처음에는 0이고 상담마다 1씩 는다", () => {
    expect(usedToday(undefined, night)).toBe(0);
    const first = addUsage(undefined, night);
    expect(first).toBe("2026-12-15_1");
    expect(usedToday(addUsage(first, night), night)).toBe(2);
  });

  it("한국 시간 자정이 지나면 다시 0부터 센다", () => {
    expect(usedToday("2026-12-15_20", night)).toBe(20);
    expect(usedToday("2026-12-15_20", midnight)).toBe(0);
    expect(addUsage("2026-12-15_20", midnight)).toBe("2026-12-16_1");
  });

  it("형식이 틀린 기록은 0으로 본다", () => {
    expect(usedToday("아무 글", night)).toBe(0);
  });
});
