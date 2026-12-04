import { highlightParts } from "@/lib/food";

/** Green shield with a tick: the calories match the protein, carbs and fat. */
export function CheckedBadge({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" role="img" aria-label="Numbers check out" className={`inline-block shrink-0 align-[-3px] text-emerald-400 ${className}`}>
      <title>Calories match the protein, carbs and fat</title>
      <path d="M12 2.5 4.5 5.5v5.7c0 4.6 3 8.4 7.5 10.3 4.5-1.9 7.5-5.7 7.5-10.3V5.5L12 2.5Z" fill="currentColor" />
      <path d="m8.6 12.2 2.4 2.4 4.5-4.7" fill="none" stroke="#09090b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Name with the part you typed in bold. */
export function Highlighted({ text, query }: { text: string; query?: string }) {
  if (!query?.trim()) return <>{text}</>;
  return (
    <>
      {highlightParts(text, query).map((part, i) => (part.hit ? <strong key={i} className="font-bold text-zinc-50">{part.text}</strong> : <span key={i}>{part.text}</span>))}
    </>
  );
}

/** One food in a list: the brand on its own line, the name on the next (with a badge when the numbers check out), then the serving and calories with protein, carbs and fat. */
export function FoodInfo({ brand, name, detail, calories, protein_g, carbs_g, fat_g, extra, query, checked }: { brand?: string | null; name: string; detail?: string | null; calories: number; protein_g: number; carbs_g: number; fat_g: number; extra?: string; query?: string; checked?: boolean }) {
  const r = (n: number) => Math.round(Number(n) || 0);
  return (
    <span className="block min-w-0">
      {brand ? <span className="block truncate text-xs uppercase tracking-wide text-zinc-500" data-field="brand">{brand}</span> : null}
      <span className="block truncate font-medium text-zinc-300" data-field="name">
        <Highlighted text={name} query={query} />
        {checked && <CheckedBadge className="ml-1.5" />}
        {extra && <span className="ml-1 text-xs font-normal text-zinc-500">{extra}</span>}
      </span>
      {detail ? <span className="block truncate text-xs text-zinc-500" data-field="serving">{detail}</span> : null}
      <span className="mt-0.5 block text-sm tabular-nums text-zinc-400" data-field="macros">
        {r(calories)} cal <span className="text-zinc-600">&middot;</span> {r(protein_g)}g protein <span className="text-zinc-600">&middot;</span> {r(carbs_g)}g carbs <span className="text-zinc-600">&middot;</span> {r(fat_g)}g fat
      </span>
    </span>
  );
}
