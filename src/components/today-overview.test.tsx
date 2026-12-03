// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
import { TodayOverview } from "./today-overview";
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
});
