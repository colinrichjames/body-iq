"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useToast } from "@/components/toast";
import { btnPrimary } from "@/components/ui";
import { addItemsToGrocery } from "../../nutrition/pantry/actions";

export function AddToGrocery({ items, label = "Add shortfall to grocery list", small = false }: { items: { name: string; qty: number }[]; label?: string; small?: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  if (!items.length) return null;
  return (
    <button
      type="button"
      disabled={pending}
      className={small ? "rounded-lg bg-zinc-700 px-3 py-1.5 text-sm font-semibold text-zinc-100 active:opacity-80 disabled:opacity-50" : `${btnPrimary} disabled:opacity-50`}
      onClick={() =>
        start(async () => {
          const res = await addItemsToGrocery(items);
          if (res.error) return toast(res.error, "error");
          toast(`${res.added} item${res.added === 1 ? "" : "s"} on your grocery list.`);
          router.refresh();
        })
      }
    >
      {label}
    </button>
  );
}
