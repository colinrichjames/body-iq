import { CoachFab } from "@/components/coach-fab";
import { BottomNav } from "@/components/bottom-nav";
import { Suspense } from "react";
import { TzSync } from "@/components/tz-sync";
import { FlashToast, ToastProvider } from "@/components/toast";
import { ActiveWorkoutBar } from "@/components/active-workout-bar";
import { UndoBanner } from "@/components/undo-banner";
import { PillarScope } from "@/components/pillar-scope";
import { requireUser } from "@/lib/auth";
import { coachPersona } from "@/lib/coach-persona";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { supabase, userId } = await requireUser();
  const { data: prof } = await supabase
    .from("profiles")
    .select("coach_name,coach_avatar,beta_coach")
    .eq("id", userId)
    .maybeSingle<{
      coach_name: string | null;
      coach_avatar: string | null;
      beta_coach: boolean | null;
    }>();
  return (
    <ToastProvider>
      <TzSync />
      <ActiveWorkoutBar />
      <FlashToast />
      <Suspense fallback={null}>
        <UndoBanner />
      </Suspense>
      <PillarScope>
        <div className="pb-40">{children}</div>
      </PillarScope>
      {prof?.beta_coach === true && <CoachFab persona={coachPersona(prof)} />}
      <BottomNav />
    </ToastProvider>
  );
}
