// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BlockHelp, ExerciseHelp } from "./exercise-help";

afterEach(cleanup);

describe("ExerciseHelp", () => {
  it("shows steps, mistakes and a demo link for a known exercise", () => {
    render(<ExerciseHelp name="Romanian Deadlift" />);
    expect(screen.getByText("How to do this")).toBeTruthy();
    expect(screen.getByText(/Hips go back/)).toBeTruthy();
    expect(screen.getByText("Common mistakes")).toBeTruthy();
    const link = screen.getByRole("link", { name: /Watch a demo/ });
    expect(link.getAttribute("href")).toContain("youtube.com/results");
    expect(link.getAttribute("rel")).toContain("noopener");
  });

  it("is honest when there's no written guide, and still gives a demo link", () => {
    render(<ExerciseHelp name="Turkish get-up" />);
    expect(screen.getByText(/don't have a written guide/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Watch a demo/ }).getAttribute("href")).toContain("Turkish%20get-up");
  });
});

describe("BlockHelp", () => {
  it("lists every station named in a HYROX block", () => {
    render(<BlockHelp name="Round 1" detail="SkiErg 500 m, Sled push 25 m, Wall balls 30. Rest 60 s" />);
    expect(screen.getByText("How to do these")).toBeTruthy();
    expect(screen.getByText("Wall balls", { selector: "p" })).toBeTruthy();
    expect(screen.getByText("Sled push", { selector: "p" })).toBeTruthy();
  });
  it("renders nothing when no guide applies", () => {
    const { container } = render(<BlockHelp name="Free time" detail="Do whatever" />);
    expect(container.textContent).toBe("");
  });
});
