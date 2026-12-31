// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { FuelSlot } from "@/lib/session-fuel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/components/toast", () => ({ useToast: () => ({ toast: () => {} }) }));
const logFuel = vi.fn(async () => ({ error: null, day: "2026-12-31", entryIds: ["e1"], deductions: [{ id: "banana", qty: 6, status: "in_stock" }] }));
const undoMake = vi.fn(async () => ({ error: null }));
const addNamesToGrocery = vi.fn(async () => ({ error: null, added: 1 }));
vi.mock("./fuel-actions", () => ({ logFuel: (...a: unknown[]) => (logFuel as (...x: unknown[]) => unknown)(...a) }));
vi.mock("../nutrition/pantry/actions", () => ({ undoMake: (...a: unknown[]) => (undoMake as (...x: unknown[]) => unknown)(...a), addNamesToGrocery: (...a: unknown[]) => (addNamesToGrocery as (...x: unknown[]) => unknown)(...a) }));

import { FuelSlotCard } from "./fuel-slot";

const pick = (name: string, extra = {}) => ({ pantryId: name, name, servings: 2, label: "2 × 1 medium", calories: 210, protein_g: 2, carbs_g: 54, fat_g: 0, short: false, guessed: false, ...extra });
const slot = (over: Partial<FuelSlot> = {}): FuelSlot => ({
  id: "r:before",
  when: "before",
  title: "Before Ride",
  timeText: "5:30 AM (90 min before)",
  why: "Easy carbs.",
  goal: { carbs: 55, protein: 0 },
  options: [
    { picks: [pick("Banana")], totals: { calories: 210, protein_g: 2, carbs_g: 54, fat_g: 0 }, missing: [] },
    { picks: [pick("Bagel")], totals: { calories: 280, protein_g: 11, carbs_g: 55, fat_g: 2 }, missing: [] },
  ],
  ...over,
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("FuelSlotCard", () => {
  it("shows item, amount, time and macros", () => {
    render(<ul><FuelSlotCard slot={slot()} day="2026-12-31" /></ul>);
    expect(screen.getByText(/5:30 AM/)).toBeTruthy();
    expect(screen.getByText("Banana")).toBeTruthy();
    expect(screen.getByText(/2 × 1 medium/)).toBeTruthy();
    expect(screen.getByText(/54 g carbs/)).toBeTruthy();
  });
  it("swaps to the next option", () => {
    render(<ul><FuelSlotCard slot={slot()} day="2026-12-31" /></ul>);
    fireEvent.click(screen.getByText("Swap"));
    expect(screen.getByText("Bagel")).toBeTruthy();
  });
  it("logs with pantry deduction, then undoes", async () => {
    render(<ul><FuelSlotCard slot={slot()} day="2026-12-31" /></ul>);
    fireEvent.click(screen.getByText("Log it"));
    await waitFor(() => expect(logFuel).toHaveBeenCalledWith({ day: "2026-12-31", picks: [{ pantryId: "Banana", servings: 2 }], deduct: true }));
    fireEvent.click(await screen.findByText("Undo"));
    await waitFor(() => expect(undoMake).toHaveBeenCalledWith({ day: "2026-12-31", entryIds: ["e1"], deductions: [{ id: "banana", qty: 6, status: "in_stock" }] }));
  });
  it("can log without touching the pantry", async () => {
    render(<ul><FuelSlotCard slot={slot()} day="2026-12-31" /></ul>);
    fireEvent.click(screen.getByLabelText(/Take it out of the pantry/));
    fireEvent.click(screen.getByText("Log it"));
    await waitFor(() => expect(logFuel).toHaveBeenCalledWith(expect.objectContaining({ deduct: false })));
  });
  it("adds missing foods to the grocery list", async () => {
    const s = slot({ options: [{ picks: [], totals: { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }, missing: ["Bananas or white rice"] }] });
    render(<ul><FuelSlotCard slot={s} day="2026-12-31" /></ul>);
    expect(screen.queryByText("Log it")).toBeNull();
    fireEvent.click(screen.getByText("Add missing to grocery list"));
    await waitFor(() => expect(addNamesToGrocery).toHaveBeenCalledWith(["Bananas or white rice"]));
  });
});
