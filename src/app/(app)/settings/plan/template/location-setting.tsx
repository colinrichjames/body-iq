"use client";

import { useState } from "react";
import { btnGhost } from "@/components/ui";
import { saveLocation } from "../../../season/template-actions";

/** Asks the phone for its location once and keeps a rounded copy (about a kilometre) for the forecast. */
export function LocationSetting({ current }: { current: string | null }) {
  const [msg, setMsg] = useState(current ? `Using ${current}.` : "No location set.");
  const [busy, setBusy] = useState(false);
  function use() {
    if (!navigator.geolocation) return setMsg("This device can't share a location.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Math.round(pos.coords.latitude * 100) / 100;
        const lon = Math.round(pos.coords.longitude * 100) / 100;
        const r = await saveLocation(lat, lon, `${lat}, ${lon}`);
        setMsg(r.message);
        setBusy(false);
      },
      () => {
        setMsg("Couldn't get your location. Check that location is allowed for this app.");
        setBusy(false);
      },
      { timeout: 10000 },
    );
  }
  return (
    <div className="space-y-2">
      <button type="button" onClick={use} disabled={busy} className={`${btnGhost} w-full disabled:opacity-50`}>
        {busy ? "Finding you..." : "Use my location"}
      </button>
      <p className="text-sm text-zinc-400" role="status">{msg}</p>
    </div>
  );
}
