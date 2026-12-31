// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const toast = vi.fn();
vi.mock("@/components/toast", () => ({ useToast: () => ({ toast }) }));

import { CopyShare } from "./copy-share";
import { ShareOptionFields } from "./options";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ShareOptionFields", () => {
  it("starts with every switch off", () => {
    render(<ShareOptionFields />);
    const boxes = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes).toHaveLength(6);
    expect(boxes.every((b) => !b.checked)).toBe(true);
    expect(screen.getByText(/Health data is never shared/)).toBeTruthy();
  });
  it("shows saved choices when editing", () => {
    render(<ShareOptionFields value={{ weight: false, bodyFat: false, food: true, pantry: false, grocery: false, work: false }} />);
    expect((screen.getByLabelText(/Meals and calorie targets/) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText(/Weight/) as HTMLInputElement).checked).toBe(false);
  });
});

describe("CopyShare", () => {
  it("copies the full link", async () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    render(<CopyShare path="/s/abc" text="Week of Dec 28" title="Week" />);
    fireEvent.click(screen.getByText("Copy link"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/s/abc`));
  });
  it("copies text with the link on the end", async () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    render(<CopyShare path="/s/abc" text="Week of Dec 28" title="Week" />);
    fireEvent.click(screen.getByText("Copy text"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`Week of Dec 28\n\n${window.location.origin}/s/abc`));
  });
});
