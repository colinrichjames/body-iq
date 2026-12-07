// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShareWorkout } from "./share-workout";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.assign(navigator, { share: undefined, clipboard: undefined });
});

describe("ShareWorkout", () => {
  it("opens the share sheet with the workout text and a link to the app", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share });
    render(<ShareWorkout title="Long run" text="Long run\nFri" />);
    fireEvent.click(screen.getByRole("button", { name: "Share Long run" }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(share.mock.calls[0][0].title).toBe("Long run");
    expect(share.mock.calls[0][0].text).toContain("Long run\\nFri");
    expect(share.mock.calls[0][0].text).toContain("Train with Swole:");
  });

  it("copies the text when there is no share sheet", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share: undefined, clipboard: { writeText } });
    render(<ShareWorkout title="Long run" text="Long run" />);
    fireEvent.click(screen.getByRole("button", { name: "Share Long run" }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
  });

  it("stays quiet when the person cancels the share sheet", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("cancelled", "AbortError"));
    const writeText = vi.fn();
    Object.assign(navigator, { share, clipboard: { writeText } });
    render(<ShareWorkout title="Long run" text="Long run" />);
    fireEvent.click(screen.getByRole("button", { name: "Share Long run" }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(writeText).not.toHaveBeenCalled();
  });
});
