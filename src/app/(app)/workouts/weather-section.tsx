import { requireUser } from "@/lib/auth";
import { weatherCards } from "../coach/weather";
import { WeatherCards } from "./weather-cards";

/** Streams in behind Today: only shows when the forecast threatens an outdoor session. */
export async function WeatherSection({ today }: { today: string }) {
  const { supabase, userId } = await requireUser();
  const cards = await weatherCards(supabase, userId, today).catch(() => []);
  return cards.length ? <WeatherCards cards={cards} /> : null;
}
