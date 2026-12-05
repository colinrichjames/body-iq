import { cleanResults, foodFromOff, rankFoods, type Food } from "./food";

type Product = Parameters<typeof foodFromOff>[0];
const FIELDS = "code,product_name,product_name_en,brands,serving_size,serving_quantity,nutriments,categories_tags";
const UA = "Swole/0.1 (personal training app)";

/** One short Open Food Facts lookup, the same data the Fuel tab search uses. Empty on any failure or timeout. */
export async function searchOff(q: string): Promise<Food[]> {
  if (q.trim().length < 2 || process.env.VITEST) return [];
  try {
    const res = await fetch("https://search.openfoodfacts.org/search?" + new URLSearchParams({ q, page_size: "15", fields: FIELDS }), {
      headers: { "User-Agent": UA, Accept: "application/json" },
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const j = (await res.json()) as { hits?: Product[] };
    const foods: Food[] = [];
    for (const p of j.hits ?? []) {
      const f = foodFromOff(p);
      if (f) foods.push(f);
    }
    return rankFoods(cleanResults(foods), q).slice(0, 5);
  } catch {
    return [];
  }
}
