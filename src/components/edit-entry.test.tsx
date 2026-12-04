// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const updateFoodEntry = vi.fn(async (...args: unknown[]): Promise<{ error: string | null }> => (void args, { error: null }));
const refresh = vi.fn();
const toast = vi.fn();
vi.mock("@/app/(app)/nutrition/log/actions", () => ({ updateFoodEntry: (...a: unknown[]) => updateFoodEntry(...a) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/components/toast", () => ({ useToast: () => ({ toast }) }));

import { EditEntry } from "./edit-entry";

const entry = { id: "e1", meal: "dinner", name: "White rice, cooked", amount_label: "2 × 1 cup (158 g)", calories: 410, protein_g: 8.6, carbs_g: 89.2, fat_g: 0.8 };

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("EditEntry", () => {
  it("opens prefilled with the current servings, meal and totals", () => {
    const { container } = render(<EditEntry entry={entry} onClose={() => {}} />);
    expect((screen.getByLabelText("Number of Servings") as HTMLInputElement).value).toBe("2");
    expect((screen.getByLabelText("Meal") as HTMLSelectElement).value).toBe("dinner");
    expect(container.textContent).toContain("410");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeTruthy();
  });

  it("recalculates live as the servings change", () => {
    const { container } = render(<EditEntry entry={entry} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("Number of Servings"), { target: { value: "3" } });
    expect(container.textContent).toContain("615");
  });

  it("saves the new servings and meal in place, then refreshes and closes", async () => {
    const onClose = vi.fn();
    render(<EditEntry entry={entry} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText("Number of Servings"), { target: { value: "1.5" } });
    fireEvent.change(screen.getByLabelText("Meal"), { target: { value: "lunch" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(updateFoodEntry).toHaveBeenCalledWith("e1", { servings: 1.5, meal: "lunch" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(refresh).toHaveBeenCalled();
  });

  it("can be switched to grams: 2 servings of 158 g is 316 g", () => {
    render(<EditEntry entry={entry} onClose={() => {}} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Serving size" }), { target: { value: "g" } });
    expect((screen.getByLabelText("Amount (g)") as HTMLInputElement).value).toBe("316");
  });

  it("shows the server's error and stays open", async () => {
    updateFoodEntry.mockResolvedValueOnce({ error: "That food is already gone." });
    const onClose = vi.fn();
    render(<EditEntry entry={entry} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("That food is already gone.")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});
