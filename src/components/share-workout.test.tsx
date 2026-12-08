// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShareWorkout } from "./share-workout";

const shareLinkFor = vi.fn();
vi.mock("@/app/(app)/workouts/share-actions", () => ({ shareLinkFor: (id: string) => shareLinkFor(id) }));

afterEach(() => {
  cleanup();
  shareLinkFor.mockReset();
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

  it("shares a private link that opens the workout when it has a workout id", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share });
    shareLinkFor.mockResolvedValue({ path: "/w/abc" });
    render(<ShareWorkout title="Push" text="Push" workoutId="w1" />);
    fireEvent.click(screen.getByRole("button", { name: "Share Push" }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(shareLinkFor).toHaveBeenCalledWith("w1");
    expect(share.mock.calls[0][0].text).toContain(`View the workout: ${window.location.origin}/w/abc`);
  });

  it("falls back to the app link if the private link can't be made", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share });
    shareLinkFor.mockRejectedValue(new Error("offline"));
    render(<ShareWorkout title="Push" text="Push" workoutId="w1" />);
    fireEvent.click(screen.getByRole("button", { name: "Share Push" }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(share.mock.calls[0][0].text).toContain("Train with Swole:");
  });
});
