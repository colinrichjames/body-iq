/** One food in a list: the brand on its own line, the name on the next, then the serving and calories with protein, carbs and fat. */
export function FoodInfo({ brand, name, detail, calories, protein_g, carbs_g, fat_g, extra }: { brand?: string | null; name: string; detail?: string | null; calories: number; protein_g: number; carbs_g: number; fat_g: number; extra?: string }) {
  const r = (n: number) => Math.round(Number(n) || 0);
  return (
    <span className="block min-w-0">
      {brand ? <span className="block truncate text-xs uppercase tracking-wide text-zinc-500" data-field="brand">{brand}</span> : null}
      <span className="block truncate font-medium" data-field="name">
        {name}
        {extra && <span className="ml-1 text-xs font-normal text-zinc-500">{extra}</span>}
      </span>
      {detail ? <span className="block truncate text-xs text-zinc-500" data-field="serving">{detail}</span> : null}
      <span className="mt-0.5 block text-sm tabular-nums text-zinc-400" data-field="macros">
        {r(calories)} cal <span className="text-zinc-600">&middot;</span> P {r(protein_g)} <span className="text-zinc-600">&middot;</span> C {r(carbs_g)} <span className="text-zinc-600">&middot;</span> F {r(fat_g)}
      </span>
    </span>
  );
}
