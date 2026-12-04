/**
 * Seven small bars, oldest to newest. Today is the pillar colour, the other days are mid-grey.
 * Minimal on purpose: no gridlines, no legend, small grey day labels.
 */
export function MiniBars({
  values,
  labels,
  color,
  label,
}: {
  values: number[];
  labels: string[];
  color: "train" | "fuel" | "recover";
  label: string;
}) {
  const max = Math.max(1, ...values);
  const fill = { train: "bg-train", fuel: "bg-fuel", recover: "bg-recover" }[
    color
  ];
  return (
    <div role="img" aria-label={label}>
      <div className="flex h-16 items-end gap-2 border-b border-dotted border-zinc-600">
        {values.map((v, i) => (
          <div key={i} className="flex h-full flex-1 items-end">
            <div
              className={`w-full rounded-t-sm ${i === values.length - 1 ? fill : "bg-track"}`}
              style={{
                height: `${v > 0 ? Math.max(6, Math.round((v / max) * 100)) : 0}%`,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-2">
        {labels.map((l, i) => (
          <span key={i} className="flex-1 text-center text-xs text-zinc-500">
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}
