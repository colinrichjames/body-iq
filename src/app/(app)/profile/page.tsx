import { ChevronRight } from "lucide-react";
import { betaCoachOn } from "@/lib/beta";
import { newestScanFirst } from "@/lib/scan-order";
import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { LatestScanCard } from "@/components/latest-scan-card";
import { FirstRunChecklist } from "@/components/first-run-checklist";
import { requireUser } from "@/lib/auth";
import { buildChecklist } from "@/lib/checklist";
import { dismissChecklist } from "../dashboard/guest-actions";
import { GoalCard } from "@/components/goal-card";
import { loadCoach } from "@/lib/coach-data";
import { getTimeZone, getToday } from "@/lib/today";
import { addDays, diffDays } from "@/lib/dates";
import { BetaFeatures } from "@/components/beta-features";
import { CoachCard } from "@/components/coach-card";
import { ExportLinks, NextRaceCard, ReadinessCard, ScoreCard } from "@/components/profile-insights";
import { scanReminder } from "@/lib/reminders";
import { computeInsights } from "@/lib/insights";
import { phaseInfo, planStartFrom } from "@/lib/race-phase";
import { computeReadiness, mergeCheckins } from "@/lib/readiness";
import { loadNutritionDays } from "@/lib/nutrition-data";
import { loadGarminStatus } from "@/lib/garmin-status";
import type { BodyScan, DailyHealth, Profile, Race, RecoveryCheckin, Workout } from "@/lib/types";
import { signOut } from "./actions";

function Row({ href, title, detail }: { href: string; title: string; detail?: string | null }) {
  return (
    <Link href={href} className="flex items-center justify-between gap-3 px-4 py-3.5 active:bg-zinc-800/60">
      <span className="min-w-0">
        <span className="block font-medium">{title}</span>
        {detail && <span className="block truncate text-xs text-zinc-500">{detail}</span>}
      </span>
      <ChevronRight aria-hidden="true" size={18} strokeWidth={1.75} className="shrink-0 text-zinc-500" />
    </Link>
  );
}

export default async function ProfilePage() {
  const { supabase, userId, email, isGuest } = await requireUser();
  const betaCoach = await betaCoachOn(supabase, userId);
  const [profileRes, scanRes, raceCount, workoutCount, scanCount, foodCount, garminConn] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle<Profile>(),
    newestScanFirst(supabase.from("body_scans").select("*")).limit(2).returns<BodyScan[]>(),
    supabase.from("races").select("id", { count: "exact", head: true }),
    supabase.from("workouts").select("id", { count: "exact", head: true }),
    supabase.from("body_scans").select("id", { count: "exact", head: true }),
    supabase.from("food_entries").select("id", { count: "exact", head: true }),
    supabase.from("garmin_connections").select("user_id", { count: "exact", head: true }),
  ]);
  const profile = profileRes.data ?? null;
  const today = await getToday();
  const [coach, nextRes, workoutsRes, nutrition, healthRes, checkinRes, garmin, tz] = await Promise.all([
    loadCoach(supabase, today, profile),
    supabase.from("races").select("*").gte("race_date", today).order("race_date").limit(1).returns<Race[]>(),
    supabase.from("workouts").select("*").gte("workout_date", addDays(today, -27)).lte("workout_date", addDays(today, 1)).returns<Workout[]>(),
    loadNutritionDays(supabase, addDays(today, -13)),
    supabase.from("daily_health").select("*").order("day", { ascending: false }).limit(14).returns<DailyHealth[]>(),
    supabase.from("recovery_checkins").select("day,sleep_hours,soreness,energy").order("day", { ascending: false }).limit(14).returns<RecoveryCheckin[]>(),
    loadGarminStatus(supabase),
    getTimeZone(),
  ]);
  const next = nextRes.data?.[0] ?? null;
  const { data: planRows } = next
    ? await supabase.from("workouts").select("workout_date,created_at").eq("race_id", next.id).eq("generated", true).returns<{ workout_date: string; created_at: string }[]>()
    : { data: null };
  const workouts = workoutsRes.data ?? [];
  const health = mergeCheckins(healthRes.data ?? [], checkinRes.data ?? []);
  const readiness = computeReadiness(health);
  const todaysCheckin = (checkinRes.data ?? []).find((c) => c.day === today) ?? null;
  const phase = next ? phaseInfo(next.race_type, next.race_date, today, planStartFrom(planRows ?? [])) : null;
  const raceDetail = next ? `${next.name} · ${diffDays(today, next.race_date)} days` : (raceCount.count ?? 0) > 0 ? "No upcoming races" : "Add a race to build a plan";
  const metric = profile?.unit_system === "metric";
  const scan = scanRes.data?.[0] ?? null;
  const scanNudge = scanReminder(scan?.scanned_at?.slice(0, 10) ?? null, today);
  const prevScan = scanRes.data?.[1] ?? null;
  const weightKg = scan?.weight_lb ? scan.weight_lb * 0.45359237 : null;
  const insights = computeInsights({ today, scans: scanRes.data ?? [], workouts, nutrition, health, profile, nextRace: next, planStart: planStartFrom(planRows ?? []) });
  const checklist = buildChecklist({
    races: raceCount.count ?? 0,
    hasTargets: !!profile?.calorie_target && !!profile?.protein_target_g,
    scans: scanCount.count ?? 0,
    workouts: workoutCount.count ?? 0,
    foodEntries: foodCount.count ?? 0,
    garminConnected: (garminConn.count ?? 0) > 0,
  });
  const name = profile?.display_name?.trim() || (isGuest ? "Guest" : (email ?? "").split("@")[0]) || "You";
  const scanSummary = scan
    ? [
        scan.weight_lb !== null ? (metric ? `${(scan.weight_lb * 0.45359237).toFixed(1)} kg` : `${scan.weight_lb} lb`) : null,
        scan.body_fat_pct !== null ? `${scan.body_fat_pct}% body fat` : null,
        scan.scanned_at.slice(0, 10),
      ]
        .filter(Boolean)
        .join(" · ")
    : "No scans yet";
  const targets = profile?.calorie_target ? `${profile.calorie_target} kcal${profile.protein_target_g ? ` · ${profile.protein_target_g} g protein` : ""}` : "Not set";

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>

      <section className="mt-5 flex items-center gap-4 rounded-2xl border border-zinc-800 p-4">
        <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xl font-semibold text-emerald-300">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-medium">{name}</p>
          <p className="truncate text-sm text-zinc-500">{isGuest ? "Guest session, nothing is kept" : email}</p>
        </div>
      </section>

      {!profile?.onboarding_dismissed_at && checklist.some((i) => !i.done) && <FirstRunChecklist items={checklist} dismiss={dismissChecklist} />}

      <GoalCard goal={coach.goal} rate={coach.rate} weightLb={coach.latest?.weight ?? scan?.weight_lb ?? null} proteinTarget={profile?.protein_target_g ?? null} />

      {scanNudge && (
        <Link href={scanNudge.href} className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-900/60 bg-amber-950/20 px-4 py-3 text-sm">
          <span className="text-amber-200">{scanNudge.text}</span>
          <span className="shrink-0 font-medium text-amber-400">{scanNudge.action} <ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} className="inline" /></span>
        </Link>
      )}
      <div className="mt-4"><LatestScanCard latest={scan} previous={prevScan} /></div>

      <ul className="mt-4 divide-y divide-zinc-800 overflow-hidden rounded-2xl border border-zinc-800">
        <li><Row href="/guide" title="Exercise guide" detail="How to do each movement, with demos" /></li>
        <li><Row href="/races" title="Races" detail={raceDetail} /></li>
        <li><Row href="/scans" title="Body" detail={scanSummary} /></li>
        <li><Row href="/settings" title="Settings" detail={`Targets: ${targets} · ${metric ? "Metric" : "Imperial"}`} /></li>
        <li><Row href="/connect" title="Garmin" detail={(garminConn.count ?? 0) > 0 ? "Connected" : "Not connected"} /></li>
      </ul>

      <CoachCard coach={coach} today={today} from="/profile" />
      <ReadinessCard readiness={readiness} today={today} checkin={todaysCheckin} />
      <NextRaceCard race={next} today={today} phase={phase} weightKg={weightKg} />
      <ScoreCard insights={insights} garmin={garmin} tz={tz} />
      <ExportLinks />
      <BetaFeatures coachOn={betaCoach} />

      <form action={signOut} className="mt-6">
        {isGuest ? (
          <ConfirmButton confirmLabel="Leave" message="Leave the guest session? Everything you entered as a guest is deleted and can't be restored." className="w-full rounded-xl border border-zinc-700 px-4 py-3 text-zinc-200 active:bg-zinc-800">
            Leave guest session
          </ConfirmButton>
        ) : (
          <button type="submit" className="w-full rounded-xl border border-zinc-700 px-4 py-3 text-zinc-200 active:bg-zinc-800">
            Sign out
          </button>
        )}
      </form>
    </main>
  );
}
