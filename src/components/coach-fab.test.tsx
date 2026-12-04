// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

let path = "/dashboard";
vi.mock("next/navigation", () => ({ usePathname: () => path }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
import { CoachFab } from "./coach-fab";

afterEach(cleanup);

describe("CoachFab", () => {
  it("floats on ordinary screens and opens the coach", () => {
    path = "/nutrition";
    render(<CoachFab />);
    expect(screen.getByRole("link", { name: "Ask Swole Mate" }).getAttribute("href")).toBe("/coach");
  });

  it("wears the coach's chosen name", () => {
    path = "/dashboard";
    render(<CoachFab persona={{ name: "Atlas", avatar: "🦁" }} />);
    expect(screen.getByRole("link", { name: "Ask Atlas" }).textContent).toBe("🦁");
  });

  it("carries the session on a workout page", () => {
    path = "/workouts/123e4567-e89b-12d3-a456-426614174000";
    render(<CoachFab />);
    expect(screen.getByRole("link", { name: "Ask Swole Mate" }).getAttribute("href")).toBe("/coach?w=123e4567-e89b-12d3-a456-426614174000");
  });

  it("hides on the coach screen and in the workout player", () => {
    for (const p of ["/coach", "/workouts/123e4567-e89b-12d3-a456-426614174000/start", "/nutrition/add"]) {
      path = p;
      const { container } = render(<CoachFab />);
      expect(container.querySelector("a")).toBeNull();
      cleanup();
    }
  });

  it("sits at the same height on the Fuel tab and moves into the page margin on wide screens", () => {
    path = "/nutrition";
    const { container } = render(<CoachFab />);
    expect((container.firstChild as HTMLElement).className).toContain("6.5rem");
    expect(container.querySelector("a")?.parentElement?.className).toContain("md:max-w-none");
  });
});
