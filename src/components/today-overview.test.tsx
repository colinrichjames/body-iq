// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
import { TodayOverview, type FoodSummary } from "./today-overview";
import type { Workout } from "@/lib/types";

afterEach(cleanup);
const mk = (o: Partial<Workout>) => ({ id: "w1", title: "Strength A", sport: "strength", status: "planned", workout_date: "2026-12-03", description: null, planned_duration_min: 45, planned_distance_km: null, structure: { exercises: [{ name: "Squat", sets: 3, reps: 5 }] }, distance_unit: "mi", ...o }) as Workout;

describe("TodayOverview", () => {
  it("shows the session and a Start workout button to the player", () => {
    render(<TodayOverview today="2026-12-03" todays={[mk({})]} tomorrow={[]} />);
    expect(screen.getByText("Strength A")).toBeTruthy();
    expect(screen.getByText("Squat: 3 x 5")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Start workout" }).getAttribute("href")).toBe("/workouts/w1/start");
  });

  it("offers Resume for a session in progress", () => {
    render(<TodayOverview today="2026-12-03" todays={[mk({ status: "in_progress" })]} tomorrow={[]} />);
    expect(screen.getByRole("link", { name: "Resume" })).toBeTruthy();
  });

  it("shows Done with no start button for a finished session", () => {
    render(<TodayOverview today="2026-12-03" todays={[mk({ status: "completed" })]} tomorrow={[]} />);
    expect(screen.queryByRole("link", { name: /Start/ })).toBeNull();
    expect(screen.getByText("Done")).toBeTruthy();
  });

  it("shows a rest day with tomorrow's session and an add link", () => {
    render(<TodayOverview today="2026-12-03" todays={[]} tomorrow={[mk({ title: "Long run" })]} />);
    expect(screen.getByText(/Nothing planned today/)).toBeTruthy();
    expect(screen.getByText(/Tomorrow: Long run/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add a workout" })).toBeTruthy();
  });

  const food = (o: Partial<FoodSummary> = {}): FoodSummary => ({ calories: 0, protein: 0, carbs: 0, targets: { calories: 2400, protein: 160, carbs: 250 }, label: "Training day", note: null, lines: [], streak: 0, streakDone: false, ...o });

  it("is titled like the other home sections", () => {
    render(<TodayOverview today="2026-12-03" todays={[]} tomorrow={[]} />);
    expect(screen.getByRole("heading", { name: "Today's Overview" }).className).toContain("text-lg");
  });

  it("has a food part with a Log food button and the day's progress", () => {
    render(<TodayOverview today="2026-12-03" todays={[mk({})]} tomorrow={[]} food={food({ calories: 900, protein: 60, carbs: 100, streak: 3 })} />);
    expect(screen.getByRole("link", { name: "Log food" }).getAttribute("href")).toBe("/nutrition");
    expect(screen.getByText("900")).toBeTruthy();
    expect(screen.getByText(/Logging streak: 3 days/)).toBeTruthy();
  });

  it("says nothing is logged and shows the target when empty", () => {
    render(<TodayOverview today="2026-12-03" todays={[]} tomorrow={[]} food={food()} />);
    expect(screen.getByText(/Nothing logged yet. Target 2400 cal/)).toBeTruthy();
  });
});
