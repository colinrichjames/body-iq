// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
import { AppHeader } from "./app-header";

afterEach(cleanup);

describe("AppHeader", () => {
  it("shows the wordmark and tagline, links home, and opens settings", () => {
    const { container } = render(<AppHeader />);
    expect(container.textContent).toContain("Body IQ");
    expect(container.textContent).toContain("Train · Fuel · Recover");
    expect(
      screen.getByRole("link", { name: "Body IQ home" }).getAttribute("href"),
    ).toBe("/dashboard");
    expect(
      screen.getByRole("link", { name: "Settings" }).getAttribute("href"),
    ).toBe("/settings");
  });

  it("does not show an email", () => {
    const { container } = render(<AppHeader />);
    expect(container.textContent).not.toContain("@");
  });
});
