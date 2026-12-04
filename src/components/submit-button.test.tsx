// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const status = vi.hoisted(() => ({ pending: false }));
vi.mock("react-dom", async (orig) => ({ ...(await orig<typeof import("react-dom")>()), useFormStatus: () => ({ pending: status.pending }) }));
import { SubmitButton } from "./submit-button";

afterEach(() => {
  cleanup();
  status.pending = false;
});

describe("SubmitButton", () => {
  it("shows its label and is enabled when idle", () => {
    render(<SubmitButton>Finish day</SubmitButton>);
    const b = screen.getByRole("button", { name: "Finish day" });
    expect((b as HTMLButtonElement).disabled).toBe(false);
  });

  it("while pending it is disabled, busy, shows a spinner and the pending text", () => {
    status.pending = true;
    render(<SubmitButton pendingText="Finishing...">Finish day</SubmitButton>);
    const b = screen.getByRole("button", { name: /Finishing/ }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
  });

  it("an icon-style button keeps its aria-label and shows only a spinner while pending", () => {
    status.pending = true;
    render(<SubmitButton pendingText="" ariaLabel="Add 250 millilitres">+250</SubmitButton>);
    const b = screen.getByRole("button", { name: "Add 250 millilitres" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.textContent).toBe("");
  });

  it("stays disabled when asked to, even when idle", () => {
    render(<SubmitButton disabled>Finish day</SubmitButton>);
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true);
  });
});
