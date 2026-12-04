// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const setBeta = vi.hoisted(() => vi.fn(async (on: boolean) => ({ error: null as string | null, on })));
vi.mock("@/app/(app)/profile/beta-actions", () => ({ setBetaCoach: setBeta }));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
import { BetaFeatures } from "./beta-features";

afterEach(cleanup);

describe("BetaFeatures", () => {
  it("starts off and turns the chat coach on", async () => {
    render(<BetaFeatures coachOn={false} />);
    const box = screen.getByRole("checkbox", { name: /Chat coach \(beta\)/ }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    fireEvent.click(box);
    await waitFor(() => expect(setBeta).toHaveBeenCalledWith(true));
    await waitFor(() => expect(box.checked).toBe(true));
    expect(refresh).toHaveBeenCalled();
  });
});
