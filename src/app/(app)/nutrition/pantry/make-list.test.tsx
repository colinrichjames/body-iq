// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const makeMeal = vi.fn();
const undoMake = vi.fn();
const addNamesToGrocery = vi.fn();
vi.mock("./actions", () => ({ makeMeal: (...a: unknown[]) => makeMeal(...a), undoMake: (...a: unknown[]) => undoMake(...a), addNamesToGrocery: (...a: unknown[]) => addNamesToGrocery(...a) }));
vi.mock("../log/actions", () => ({ saveFoodSet: vi.fn() }));

import { MakeList } from "./make-list";
import type { MakeOption } from "@/lib/pantry";

const opt = (o: Partial<MakeOption>): MakeOption => ({ key: "saved:1", kind: "recipe", name: "Chicken bowl", meals: [], macros: { calories: 500, protein_g: 40, carbs_g: 50, fat_g: 10 }, estimated: false, uses: [{ label: "Rice", pantryId: "p1", servings: 1 }], missing: [], items: [], useSoon: [], fit: { score: 80, text: "500 cal, 40 g protein. Fits: 1,200 cal left" }, ...o });
const left = { calories: 1200, protein: 90 };

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("MakeList", () => {
  it("shows the groups with macros and what is missing", () => {
    render(<MakeList groups={{ useSoon: [], makeNow: [opt({})], missing: [opt({ key: "idea:x", kind: "idea", name: "Beef pasta", estimated: true, missing: ["Ground beef"] })] }} left={left} defaultMeal="lunch" />);
    expect(screen.getByText("Make now")).toBeTruthy();
    expect(screen.getByText("Missing 1-2")).toBeTruthy();
    expect(screen.getByText("Missing 1: Ground beef")).toBeTruthy();
    expect(screen.getByText("~500 cal")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add missing to list" })).toBeTruthy();
  });
  it("logs a meal, deducts by default, and undoes", async () => {
    makeMeal.mockResolvedValue({ error: null, day: "2026-12-30", entryIds: ["e1"], deductions: [{ id: "p1", qty: 3, status: "in_stock" }] });
    undoMake.mockResolvedValue({ error: null });
    render(<MakeList groups={{ useSoon: [], makeNow: [opt({})], missing: [] }} left={left} defaultMeal="lunch" />);
    fireEvent.click(screen.getByRole("button", { name: "Log this meal" }));
    await waitFor(() => expect(screen.getByText(/Logged to lunch/)).toBeTruthy());
    expect(makeMeal).toHaveBeenCalledWith({ key: "saved:1", meal: "lunch", deduct: true });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(undoMake).toHaveBeenCalledWith({ day: "2026-12-30", entryIds: ["e1"], deductions: [{ id: "p1", qty: 3, status: "in_stock" }] }));
  });
  it("adds only the missing foods to the list", async () => {
    addNamesToGrocery.mockResolvedValue({ error: null, added: 2 });
    render(<MakeList groups={{ useSoon: [], makeNow: [], missing: [opt({ missing: ["Soy sauce", "Broccoli"] })] }} left={left} defaultMeal="dinner" />);
    fireEvent.click(screen.getByRole("button", { name: "Add missing to list" }));
    await waitFor(() => expect(addNamesToGrocery).toHaveBeenCalledWith(["Soy sauce", "Broccoli"]));
  });
  it("says what to do when nothing fits", () => {
    render(<MakeList groups={{ useSoon: [], makeNow: [], missing: [] }} left={left} defaultMeal="lunch" />);
    expect(screen.getByText(/Add a few foods to your pantry/)).toBeTruthy();
  });
});
