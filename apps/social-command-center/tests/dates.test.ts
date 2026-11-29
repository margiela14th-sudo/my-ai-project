import { describe, expect, it } from "vitest";
import { addDays, dateRange, isValidYmd, isoToLocalInput, localInputToIso, monthEnd, normalizeYmd, periodPair, toJstDate, weekStart } from "@/lib/dates";

describe("日付（Asia/Tokyo）", () => {
  it("UTC の 15:00 以降は東京では翌日", () => {
    expect(toJstDate("2026-11-28T14:59:00Z")).toBe("2026-11-28");
    expect(toJstDate("2026-11-28T15:00:00Z")).toBe("2026-11-29");
  });
  it("暦日の加減算と範囲", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(dateRange("2026-11-29", "2026-12-01")).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
  });
  it("入力の正規化と検証", () => {
    expect(normalizeYmd("2026/1/5")).toBe("2026-01-05");
    expect(normalizeYmd("2026-02-30")).toBeNull();
    expect(isValidYmd("2028-02-29")).toBe(true);
  });
  it("週の始まり（月曜）と月末", () => {
    expect(weekStart("2026-11-29")).toBe("2026-11-23"); // 日曜 → 前の月曜
    expect(monthEnd("2026-02-10")).toBe("2026-02-28");
  });
  it("比較期間は同じ長さで直前", () => {
    const { current, previous } = periodPair("week", "2026-11-28");
    expect(current).toMatchObject({ from: "2026-11-22", to: "2026-11-28" });
    expect(previous).toMatchObject({ from: "2026-11-15", to: "2026-11-21" });
  });
  it("datetime-local と ISO の相互変換（東京時間）", () => {
    expect(localInputToIso("2026-11-28T07:30")).toBe("2026-11-28T07:30:00+09:00");
    expect(isoToLocalInput("2026-11-27T22:30:00Z")).toBe("2026-11-28T07:30");
  });
});
