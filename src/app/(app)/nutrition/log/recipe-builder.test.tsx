// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ saveFoodSet: vi.fn(async () => ({ error: null })) }));
vi.mock("./actions", () => actions);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import { RecipeBuilder } from "./recipe-builder";
import type { MealItem } from "@/lib/meals";

const item = (name: string, calories: number, amount = "1 cup"): MealItem => ({ name, brand: null, amount_label: amount, calories, protein_g: 2, carbs_g: 30, fat_g: 0, sodium_mg: null, sugar_g: null, fiber_g: null });
const berries = item("Triple Berry Blend", 140, "1 cup (126 g)");

describe("RecipeBuilder for a meal", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("asks for a food, not an ingredient", () => {
    render(<RecipeBuilder kind="meal" onDone={() => {}} />);
    expect(screen.getByLabelText("Search a food")).toBeTruthy();
    expect(screen.getByText("Add a food by hand")).toBeTruthy();
    expect(screen.queryByText(/ingredient/i)).toBeNull();
  });

  it("still says ingredient for a recipe", () => {
    render(<RecipeBuilder kind="recipe" onDone={() => {}} />);
    expect(screen.getByLabelText("Search an ingredient")).toBeTruthy();
  });

  it("suggests foods from your history as you type, before any search", () => {
    render(<RecipeBuilder kind="meal" history={[berries, item("Eggs", 150)]} onDone={() => {}} />);
    fireEvent.change(screen.getByLabelText("Search a food"), { target: { value: "tri" } });
    expect(screen.getByLabelText("From your history")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Triple Berry Blend/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Eggs/ })).toBeNull();
  });

  it("lets you clear the servings box and type a new number", () => {
    render(<RecipeBuilder kind="meal" history={[berries]} onDone={() => {}} />);
    fireEvent.change(screen.getByLabelText("Search a food"), { target: { value: "tri" } });
    fireEvent.click(screen.getByRole("button", { name: /Triple Berry Blend/ }));
    const box = screen.getByLabelText("Servings of Triple Berry Blend") as HTMLInputElement;
    expect(box.value).toBe("1");
    fireEvent.change(box, { target: { value: "" } });
    expect(box.value).toBe("");
    fireEvent.change(box, { target: { value: "2" } });
    expect(box.value).toBe("2");
    expect(screen.getAllByText(/280 cal/).length).toBeGreaterThan(0);
  });

  it("won't save while a serving box is empty, then saves a meal with the typed amount", async () => {
    render(<RecipeBuilder kind="meal" history={[berries]} onDone={() => {}} />);
    fireEvent.change(screen.getByLabelText("Meal name"), { target: { value: "Breakfast" } });
    fireEvent.change(screen.getByLabelText("Search a food"), { target: { value: "tri" } });
    fireEvent.click(screen.getByRole("button", { name: /Triple Berry Blend/ }));
    const box = screen.getByLabelText("Servings of Triple Berry Blend");
    fireEvent.change(box, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save meal" }));
    expect(await screen.findByText("Enter how many servings of each.")).toBeTruthy();
    expect(actions.saveFoodSet).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save meal" }));
    await waitFor(() => expect(actions.saveFoodSet).toHaveBeenCalledTimes(1));
    const arg = (actions.saveFoodSet.mock.calls[0] as unknown as [{ kind: string; items: MealItem[] }])[0];
    expect(arg.kind).toBe("meal");
    expect(arg.items[0]).toMatchObject({ name: "Triple Berry Blend", calories: 280 });
  });
});
