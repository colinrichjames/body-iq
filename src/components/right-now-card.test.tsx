// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { RightNowCard } from "./right-now-card";

afterEach(cleanup);

describe("RightNowCard", () => {
  it("shows the title, lines and a primary action with the others as links", () => {
    render(<RightNowCard card={{ kind: "pre", title: "Long ride at 11:00 AM", lines: ["Eat now: 2 × Banana", "Pack: Helmet."], actions: [{ label: "Start session", href: "/workouts/1" }, { label: "Fuel plan", href: "/day" }] }} />);
    expect(screen.getByText("Long ride at 11:00 AM")).toBeTruthy();
    expect(screen.getByText("Eat now: 2 × Banana")).toBeTruthy();
    expect(screen.getByText("Start session").getAttribute("href")).toBe("/workouts/1");
    expect(screen.getByText("Fuel plan").getAttribute("href")).toBe("/day");
  });
  it("renders with no actions", () => {
    render(<RightNowCard card={{ kind: "done", title: "Done for today", lines: ["Rest."], actions: [] }} />);
    expect(screen.getByText("Done for today")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
