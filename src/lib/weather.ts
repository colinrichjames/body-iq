import { addDays, formatDay, startOfWeek } from "./dates";

/**
 * Weather-aware swaps. Reads the free Open-Meteo forecast (no key) and, for planned outdoor rides and runs on a day
 * with storms, heavy rain, dangerous wind or heat, proposes either a move to a better day that week or an indoor
 * version of the same length. These are proposals only: nothing changes until the athlete confirms.
 */

export type DayWeather = { date: string; code: number; precipMm: number; precipProb: number; gustKmh: number; tempMaxC: number };
export type Severity = { score: number; reasons: string[]; dangerous: boolean };

/** How bad a day is for training outdoors, and why. 60 and up is a day to stay inside. */
export function severity(w: DayWeather): Severity {
  const reasons: string[] = [];
  let score = 0;
  const add = (n: number, why: string) => {
    score = Math.max(score, n);
    reasons.push(why);
  };
  if (w.code >= 95) add(100, "thunderstorms");
  if (w.precipMm >= 15 || (w.precipMm >= 8 && w.precipProb >= 80)) add(70, "heavy rain");
  else if (w.precipMm >= 4 && w.precipProb >= 60) add(30, "steady rain");
  if (w.gustKmh >= 60) add(80, `dangerous wind (gusts ${Math.round(w.gustKmh)} km/h)`);
  else if (w.gustKmh >= 45) add(40, `strong wind (gusts ${Math.round(w.gustKmh)} km/h)`);
  if (w.tempMaxC >= 35) add(80, `dangerous heat (${Math.round(w.tempMaxC)}°C)`);
  else if (w.tempMaxC >= 32) add(30, `hot (${Math.round(w.tempMaxC)}°C)`);
  if (w.tempMaxC <= -8) add(70, `dangerous cold (${Math.round(w.tempMaxC)}°C)`);
  if (w.code >= 71 && w.code <= 77) add(60, "snow");
  return { score, reasons, dangerous: score >= 60 };
}

export type Planned = { id: string; workout_date: string; title: string; sport: string; status: string; planned_duration_min: number | null; race_id?: string | null };
export type WeatherProposal = {
  kind: "reschedule" | "weather_indoor";
  params: Record<string, unknown>;
  title: string;
  lines: string[];
  /** The session this is about. */
  workoutId: string;
};

const outdoor = (w: Planned) => (w.sport === "bike" || w.sport === "run") && w.status === "planned" && !/race day|\(indoor\)|treadmill|trainer/i.test(w.title);
const isHardOrLong = (w: Planned) => /long|tempo|intervals|threshold|repeats|brick|compromised/i.test(w.title);

/**
 * Proposals for the next days of planned sessions. A swap moves the session to the best day the same week (a day
 * without storms, with no other session of that sport, not before today or a race), or, when no day works, converts it to
 * an indoor session of the same length. The most important session (long, then hard) is handled first.
 */
export function weatherProposals(opts: { today: string; sessions: Planned[]; forecast: DayWeather[] }): WeatherProposal[] {
  const { today, sessions, forecast } = opts;
  const byDate = new Map(forecast.map((d) => [d.date, d]));
  const out: WeatherProposal[] = [];
  const taken = new Map<string, number>();
  const occupied = (date: string) => sessions.filter((s) => s.workout_date === date && s.status !== "skipped").length + (taken.get(date) ?? 0);
  const raceDates = new Set(sessions.filter((s) => /^race day/i.test(s.title)).map((s) => s.workout_date));

  const bad = sessions
    .filter((s) => outdoor(s) && s.workout_date >= today && byDate.has(s.workout_date))
    .map((s) => ({ s, sev: severity(byDate.get(s.workout_date)!) }))
    .filter((x) => x.sev.dangerous)
    .sort((a, b) => Number(/long/i.test(b.s.title)) - Number(/long/i.test(a.s.title)) || Number(isHardOrLong(b.s)) - Number(isHardOrLong(a.s)));

  for (const { s, sev } of bad) {
    const week = startOfWeek(s.workout_date);
    const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter((d) => d >= today && d !== s.workout_date && byDate.has(d));
    const sameSportThatDay = (d: string) => sessions.some((x) => x.workout_date === d && x.sport === s.sport && x.status !== "skipped");
    const fits = days
      .filter((d) => !raceDates.has(d) && severity(byDate.get(d)!).score < 30 && !sameSportThatDay(d) && !raceDates.has(addDays(d, 1)) && !raceDates.has(addDays(d, -1)))
      .map((d) => ({ d, load: occupied(d), gap: Math.abs(Date.parse(d) - Date.parse(s.workout_date)) }))
      .sort((a, b) => a.load - b.load || a.gap - b.gap);
    const why = sev.reasons.join(", ");
    if (fits.length && (!isHardOrLong(s) || fits[0].load <= 1)) {
      const to = fits[0].d;
      taken.set(to, (taken.get(to) ?? 0) + 1);
      out.push({
        kind: "reschedule",
        workoutId: s.id,
        params: { id: s.id, to, from: s.title },
        title: `Move ${s.title} to ${formatDay(to, { weekday: true })}`,
        lines: [`${formatDay(s.workout_date, { weekday: true })} looks like ${why}. ${formatDay(to, { weekday: true })} is clearer.`, "Same session, nothing else changes. Undo moves it back."],
      });
    } else {
      const trainer = s.sport === "bike";
      out.push({
        kind: "weather_indoor",
        workoutId: s.id,
        params: { id: s.id, from: s.title, title: `${s.title} (indoor)`, indoor: trainer ? "trainer" : "treadmill" },
        title: `Do ${s.title} indoors`,
        lines: [`${formatDay(s.workout_date, { weekday: true })} looks like ${why}, and no other day this week is clear.`, `Same ${s.planned_duration_min ? `${s.planned_duration_min} min` : "length"} and the same intervals on the ${trainer ? "trainer" : "treadmill (1% incline)"}, so the training stress matches. Undo puts the original back.`],
      });
    }
  }
  return out;
}


/** The forecast from Open-Meteo: daily rows for the next `days` days, or [] if the service can't be reached. */
export async function fetchForecast(lat: number, lon: number, days = 10): Promise<DayWeather[]> {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max&forecast_days=${Math.min(16, days)}&timezone=auto`;
    const res = await fetch(url, { next: { revalidate: 1800 } });
    if (!res.ok) return [];
    return parseForecast(await res.json());
  } catch {
    return [];
  }
}

/** Open-Meteo's column-per-variable daily response as one row per day. */
export function parseForecast(json: unknown): DayWeather[] {
  const d = (json as { daily?: Record<string, unknown[]> } | null)?.daily;
  if (!d || !Array.isArray(d.time)) return [];
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return (d.time as string[]).map((date, i) => ({
    date,
    code: n(d.weather_code?.[i]),
    precipMm: n(d.precipitation_sum?.[i]),
    precipProb: n(d.precipitation_probability_max?.[i]),
    gustKmh: n(d.wind_gusts_10m_max?.[i]),
    tempMaxC: n(d.temperature_2m_max?.[i]),
  }));
}
