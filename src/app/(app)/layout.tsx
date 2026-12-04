import { CoachFab } from "@/components/coach-fab";
import { BottomNav } from "@/components/bottom-nav";
import { Suspense } from "react";
import { TzSync } from "@/components/tz-sync";
import { FlashToast, ToastProvider } from "@/components/toast";
import { ActiveWorkoutBar } from "@/components/active-workout-bar";
import { UndoBanner } from "@/components/undo-banner";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <ToastProvider>
      <TzSync />
      <ActiveWorkoutBar />
      <FlashToast />
      <Suspense fallback={null}>
        <UndoBanner />
      </Suspense>
      <div className="pb-40">{children}</div>
      <CoachFab />
      <BottomNav />
    </ToastProvider>
  );
}
