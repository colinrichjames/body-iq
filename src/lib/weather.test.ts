import { describe, expect, it } from "vitest";
import { parseForecast, severity, weatherProposals, type DayWeather, type Planned } from "./weather";

const day = (date: string, over: Partial<DayWeather> = {}): DayWeather => ({ date, code: 1, precipMm: 0, precipProb: 10, gustKmh: 15, tempMaxC: 18, ...over });
const wk = ["2027-04-05", "2027-04-06", "2027-04-07", "2027-04-08", "2027-04-09", "2027-04-10", "2027-04-11"]; // Mon..Sun
const planned = (id: string, date: string, title: string, sport = "bike"): Planned => ({ id, workout_date: date, title, sport, status: "planned", planned_duration_min: 240 });

describe("weather severity", () => {
  it("flags storms, heavy rain, dangerous wind and heat; leaves a clear day alone", () => {
    expect(severity(day("d", { code: 95 })).dangerous).toBe(true);
    expect(severity(day("d", { precipMm: 20 })).reasons).toContain("heavy rain");
    expect(severity(day("d", { gustKmh: 70 })).dangerous).toBe(true);
    expect(severity(day("d", { tempMaxC: 37 })).dangerous).toBe(true);
    expect(severity(day("d", { precipMm: 2, gustKmh: 20 })).dangerous).toBe(false);
  });
});

describe("weather proposals", () => {
  const sessions = [planned("long", "2027-04-10", "Bike: Long"), planned("easy", "2027-04-08", "Run: Easy", "run"), { ...planned("push", "2027-04-05", "Strength: Push", "strength") }];

  it("a storm on the long-ride day proposes a move to the clearest day, and changes nothing by itself", () => {
    const forecast = wk.map((d) => day(d, d === "2027-04-10" ? { code: 96, gustKmh: 65 } : {}));
    const before = JSON.stringify(sessions);
    const p = weatherProposals({ today: "2027-04-05", sessions, forecast });
    expect(p).toHaveLength(1);
    expect(p[0].kind).toBe("reschedule");
    expect(p[0].workoutId).toBe("long");
    expect(p[0].params.to).not.toBe("2027-04-10");
    expect(p[0].lines[0]).toMatch(/thunderstorms/);
    expect(JSON.stringify(sessions)).toBe(before); // proposals only
  });

  it("does not move the ride into a day that is also bad, and falls back to an indoor session of equal length", () => {
    const forecast = wk.map((d) => day(d, { precipMm: 20, precipProb: 90 }));
    const p = weatherProposals({ today: "2027-04-05", sessions: [planned("long", "2027-04-10", "Bike: Long")], forecast });
    expect(p[0].kind).toBe("weather_indoor");
    expect(p[0].params.title).toBe("Bike: Long (indoor)");
    expect(p[0].lines.join(" ")).toMatch(/240 min/);
  });

  it("leaves indoor, strength, past and fine-weather sessions alone", () => {
    const forecast = wk.map((d) => day(d, { code: 96 }));
    const p = weatherProposals({ today: "2027-04-07", sessions: [planned("a", "2027-04-05", "Bike: Long"), planned("b", "2027-04-08", "Bike: Long (indoor)"), planned("c", "2027-04-09", "Strength: Push", "strength")], forecast });
    expect(p).toHaveLength(0);
  });

  it("reads Open-Meteo's daily response", () => {
    const rows = parseForecast({ daily: { time: ["2027-04-10"], weather_code: [95], temperature_2m_max: [14.2], precipitation_sum: [12.3], precipitation_probability_max: [88], wind_gusts_10m_max: [64] } });
    expect(rows).toEqual([{ date: "2027-04-10", code: 95, precipMm: 12.3, precipProb: 88, gustKmh: 64, tempMaxC: 14.2 }]);
    expect(parseForecast(null)).toEqual([]);
  });
});
