export type CheckinValue = { sleep_hours: number | null; soreness: number | null; energy: number | null };

const scale = (v: FormDataEntryValue | null | undefined): number | null | "bad" => {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : "bad";
};

/** Validates a check-in. At least one answer is required; sleep is 0-16 hours, soreness and energy 1-5. */
export function parseCheckin(raw: { sleep: FormDataEntryValue | null | undefined; soreness: FormDataEntryValue | null | undefined; energy: FormDataEntryValue | null | undefined }): { value: CheckinValue } | { error: string } {
  const sleepText = raw.sleep === null || raw.sleep === undefined ? "" : String(raw.sleep).trim();
  let sleep: number | null = null;
  if (sleepText !== "") {
    sleep = Number(sleepText);
    if (!Number.isFinite(sleep) || sleep < 0 || sleep > 16) return { error: "Sleep should be between 0 and 16 hours." };
    sleep = Math.round(sleep * 10) / 10;
  }
  const soreness = scale(raw.soreness);
  const energy = scale(raw.energy);
  if (soreness === "bad" || energy === "bad") return { error: "Soreness and energy are a number from 1 to 5." };
  if (sleep === null && soreness === null && energy === null) return { error: "Answer at least one question." };
  return { value: { sleep_hours: sleep, soreness, energy } };
}

export const SORENESS_LABELS = ["None", "Mild", "Moderate", "High", "Very high"];
export const ENERGY_LABELS = ["Drained", "Low", "OK", "Good", "Great"];
export const FATIGUE_LABELS = ["Fresh", "Light", "Some", "Heavy", "Wiped"];
export const MOOD_LABELS = ["Low", "Flat", "OK", "Good", "Great"];
export const STRESS_LABELS = ["Calm", "Low", "Some", "High", "Maxed"];

export const AREAS = ["legs", "hips", "knees", "back", "shoulders", "feet"] as const;
export type Area = (typeof AREAS)[number];
export const ILLNESS_LABELS = ["Well", "Mild symptoms", "Fever or flu-like"];

export type CheckinMore = { rhr: number | null; hrv_ms: number | null; soreness_areas: Area[]; fatigue: number | null; mood: number | null; stress: number | null; illness: number; weight_lb: number | null };

const int = (v: FormDataEntryValue | null | undefined, lo: number, hi: number): number | null | "bad" => {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= lo && n <= hi ? n : "bad";
};

/** The optional part of the check-in. Anything left blank stays empty; a wrong value is an error, not a guess. */
export function parseCheckinMore(f: { get(k: string): FormDataEntryValue | null; getAll(k: string): FormDataEntryValue[] }): { value: CheckinMore; any: boolean } | { error: string } {
  const rhr = int(f.get("rhr"), 25, 140);
  const hrv = int(f.get("hrv_ms"), 5, 300);
  const fatigue = int(f.get("fatigue"), 1, 5);
  const mood = int(f.get("mood"), 1, 5);
  const stress = int(f.get("stress"), 1, 5);
  const ill = int(f.get("illness"), 0, 2);
  if (rhr === "bad") return { error: "Resting heart rate should be a whole number from 25 to 140." };
  if (hrv === "bad") return { error: "HRV should be a whole number of milliseconds, 5 to 300." };
  if (fatigue === "bad" || mood === "bad" || stress === "bad" || ill === "bad") return { error: "Fatigue, mood and stress are a number from 1 to 5." };
  const wText = String(f.get("weight_lb") ?? "").trim();
  let weight: number | null = null;
  if (wText !== "") {
    weight = Number(wText);
    if (!Number.isFinite(weight) || weight < 60 || weight > 700) return { error: "Weight should be between 60 and 700 lb." };
    weight = Math.round(weight * 10) / 10;
  }
  const areas = [...new Set(f.getAll("soreness_areas").map(String).filter((a): a is Area => (AREAS as readonly string[]).includes(a)))];
  const value: CheckinMore = { rhr, hrv_ms: hrv, soreness_areas: areas, fatigue, mood, stress, illness: ill ?? 0, weight_lb: weight };
  const any = rhr !== null || hrv !== null || fatigue !== null || mood !== null || stress !== null || weight !== null || areas.length > 0 || (ill ?? 0) > 0;
  return { value, any };
}
