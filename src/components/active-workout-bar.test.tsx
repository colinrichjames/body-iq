// @vitest-environment jsdom
import { act, cleanup, render, screen, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let path = "/nutrition";
vi.mock("next/navigation", () => ({ usePathname: () => path, useRouter: () => ({ refresh: () => {} }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { ActiveWorkoutBar } from "./active-workout-bar";
import { writeActiveWorkout } from "@/lib/active-workout";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-03T12:00:00Z"));
  localStorage.clear();
  path = "/nutrition";
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const w = (over = {}) => ({ id: "w1", title: "Strength: Push", elapsedMs: 80_000, at: Date.now(), paused: false, restEnd: null, ...over });

describe("ActiveWorkoutBar", () => {
  it("sits in the page flow instead of floating over the header and back button", () => {
    writeActiveWorkout(w());
    const { container } = render(<ActiveWorkoutBar />);
    const bar = container.firstElementChild as HTMLElement;
    expect(bar.className).not.toMatch(/\bfixed\b|\babsolute\b|\bsticky\b/);
  });

  it("shows nothing when no workout is minimized", () => {
    render(<ActiveWorkoutBar />);
    expect(screen.queryByText(/Resume/)).toBeNull();
  });

  it("shows the workout, its running clock and a link back", () => {
    writeActiveWorkout(w());
    render(<ActiveWorkoutBar />);
    expect(screen.getByText("Strength: Push")).toBeTruthy();
    expect(screen.getByText("1:20")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Return to workout/ }).getAttribute("href")).toBe("/workouts/w1/start");
    act(() => void vi.advanceTimersByTime(10_000));
    expect(screen.getByText("1:30")).toBeTruthy();
  });

  it("freezes the clock while paused", () => {
    writeActiveWorkout(w({ paused: true }));
    render(<ActiveWorkoutBar />);
    act(() => void vi.advanceTimersByTime(30_000));
    expect(screen.getByText("1:20")).toBeTruthy();
    expect(screen.getByText(/paused/)).toBeTruthy();
  });

  it("hides on the workout screen itself", () => {
    writeActiveWorkout(w());
    path = "/workouts/w1/start";
    render(<ActiveWorkoutBar />);
    expect(screen.queryByText("Strength: Push")).toBeNull();
  });

  it("the × hides the banner", () => {
    writeActiveWorkout(w());
    render(<ActiveWorkoutBar />);
    fireEvent.click(screen.getByRole("button", { name: "Hide workout banner" }));
    expect(screen.queryByText("Strength: Push")).toBeNull();
    expect(localStorage.getItem("bodyiq-active-workout")).toBeNull();
  });

  it("drops a banner left for 3 hours", () => {
    writeActiveWorkout(w({ at: Date.now() - 3 * 3600 * 1000 }));
    render(<ActiveWorkoutBar />);
    expect(screen.queryByText("Strength: Push")).toBeNull();
  });
});
