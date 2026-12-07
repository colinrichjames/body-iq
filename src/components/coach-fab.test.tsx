// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

let path = "/dashboard";
vi.mock("next/navigation", () => ({ usePathname: () => path }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
import { CoachFab } from "./coach-fab";

afterEach(cleanup);

vi.mock("next/dynamic", () => ({ default: () => () => <div data-testid="chat" /> }));

describe("CoachFab", () => {
  it("floats on ordinary screens and opens the chat in place, without leaving the page", () => {
    path = "/nutrition";
    render(<CoachFab />);
    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
    const btn = screen.getByRole("button", { name: "Ask Swole Mate" });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(btn);
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("dialog", { name: "Swole Mate chat" })).toBeTruthy();
    expect(screen.getByTestId("chat")).toBeTruthy();
    fireEvent.click(btn);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes with Escape and with the close button", () => {
    path = "/dashboard";
    render(<CoachFab />);
    fireEvent.click(screen.getByRole("button", { name: "Ask Swole Mate" }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ask Swole Mate" }));
    fireEvent.click(screen.getByRole("button", { name: "Close chat" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("wears the coach's chosen name", () => {
    path = "/dashboard";
    render(<CoachFab persona={{ name: "Atlas", avatar: "🦁" }} />);
    expect(screen.getByRole("button", { name: "Ask Atlas" }).textContent).toBe("🦁");
  });

  it("offers the full screen, carrying the session on a workout page", () => {
    path = "/workouts/123e4567-e89b-12d3-a456-426614174000";
    render(<CoachFab />);
    fireEvent.click(screen.getByRole("button", { name: "Ask Swole Mate" }));
    expect(screen.getByRole("link", { name: "Full screen" }).getAttribute("href")).toBe("/coach?w=123e4567-e89b-12d3-a456-426614174000");
  });

  it("hides on the coach screen, in the workout player and in food search", () => {
    for (const p of ["/coach", "/workouts/123e4567-e89b-12d3-a456-426614174000/start", "/nutrition/add"]) {
      path = p;
      const { container } = render(<CoachFab />);
      expect(container.querySelector("button")).toBeNull();
      cleanup();
    }
  });

  it("sits at the same height on the Fuel tab and moves into the page margin on wide screens", () => {
    path = "/nutrition";
    const { container } = render(<CoachFab />);
    expect((container.firstChild as HTMLElement).className).toContain("6.5rem");
    expect(container.querySelector("button")?.parentElement?.className).toContain("md:max-w-none");
  });
});
