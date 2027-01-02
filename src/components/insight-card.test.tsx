// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

afterEach(cleanup);
import { InsightCard } from "./insight-card";
import { FormChart } from "./form-chart";
import { formSeries, type LoadWorkout } from "@/lib/form";

describe("InsightCard", () => {
  it("leads with the headline, then the content, then why and sources, then the action", () => {
    render(
      <InsightCard pillar="train" label="Form" headline="Fresh +5.6. Good week to absorb load." confidence={{ level: "medium", reason: "30 days of history." }} sources={["your sessions"]} why={<p>Form is fitness minus fatigue.</p>} action={{ label: "See this week", href: "/day" }}>
        <p>chart here</p>
      </InsightCard>,
    );
    expect(screen.getByRole("heading", { name: "Fresh +5.6. Good week to absorb load." })).toBeTruthy();
    expect(screen.getByText("chart here")).toBeTruthy();
    expect(screen.getByText(/Why and sources · medium confidence/)).toBeTruthy();
    expect(screen.getByText("Sources: your sessions.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "See this week" }).getAttribute("href")).toBe("/day");
  });
  it("has no Why section when there is nothing to say", () => {
    render(<InsightCard pillar="fuel" label="Protein" headline="Protein hit." />);
    expect(screen.queryByText(/Why and sources/)).toBeNull();
  });
});

describe("FormChart", () => {
  const w = (n: number): LoadWorkout => ({ workout_date: new Date(Date.UTC(2027, 0, 1) + n * 86400000).toISOString().slice(0, 10), status: "completed", sport: "run", title: "Run", rpe: 6, actual_duration_min: 60, planned_duration_min: 60 });
  it("draws, marks races inside the range and skips ones outside", () => {
    const s = formSeries(Array.from({ length: 31 }, (_, i) => w(i - 30)), "2027-01-01", "2026-12-10", "2027-01-15");
    const { container } = render(<FormChart series={s} today="2027-01-01" bands={[{ from: "2027-01-05", to: "2027-01-11", phase: "taper" }]} races={[{ date: "2027-01-10", name: "Bloomsday", priority: "C" }, { date: "2027-06-01", name: "Far away", priority: "A" }]} />);
    expect(screen.getByRole("img", { name: /Fitness, fatigue and form/ })).toBeTruthy();
    expect(container.textContent).toContain("C · Bloomsday");
    expect(container.textContent).not.toContain("Far away");
    expect(container.querySelectorAll("rect").length).toBe(1);
  });
  it("draws nothing without a series", () => {
    const { container } = render(<FormChart series={[]} today="2027-01-01" bands={[]} races={[]} />);
    expect(container.innerHTML).toBe("");
  });
});
