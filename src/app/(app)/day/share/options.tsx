import { OPTION_LABEL, type ShareOptions } from "@/lib/share-card";

const KEYS = ["weight", "bodyFat", "food", "pantry", "grocery", "work"] as const;

/** The privacy switches. Every one starts off; nothing is shared unless it is ticked. */
export function ShareOptionFields({ value }: { value?: ShareOptions }) {
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm text-zinc-400">Also share (all off unless you tick them)</legend>
      {KEYS.map((k) => (
        <label key={k} className="flex items-center gap-2 text-[15px]">
          <input type="checkbox" name={k} defaultChecked={value?.[k] ?? false} /> {OPTION_LABEL[k]}
        </label>
      ))}
      <p className="pt-1 text-xs text-zinc-500">Health data is never shared. The link shows training only until you tick something.</p>
    </fieldset>
  );
}
