// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ saveFoodSet: vi.fn(async () => ({ error: null })), updateSavedFood: vi.fn(async () => ({ error: null })) }));
vi.mock("./actions", () => actions);
vi.mock("./scanner", () => ({ Scanner: ({ onCode }: { onCode: (c: string) => void }) => <button onClick={() => onCode("0123456789012")}>fake scan</button> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import { RecipeBuilder, ingredientFromItem } from "./recipe-builder";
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

describe("ingredientFromItem", () => {
  it("turns a saved '2 × 1 cup' item back into 2 servings of one cup", () => {
    const ing = ingredientFromItem({ ...item("Berries", 280, "2 × 1 cup (126 g)"), protein_g: 4, carbs_g: 68 });
    expect(ing.servings).toBe("2");
    expect(ing.food.servingLabel).toBe("1 cup (126 g)");
    expect(ing.food.calories).toBe(140);
    expect(ing.food.carbs_g).toBe(34);
  });
  it("treats an item with no amount as one serving", () => {
    expect(ingredientFromItem(item("Eggs", 150, "again")).servings).toBe("1");
    expect(ingredientFromItem({ ...item("Eggs", 150), amount_label: null }).food.servingLabel).toBe("serving");
  });
});

describe("RecipeBuilder editing a saved meal", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);
  it("saves with updateSavedFood and the same id, not as a new meal", async () => {
    const saved = { id: "m9", kind: "meal" as const, name: "Usual", portions: 1, items: [item("Berries", 140, "1 × 1 cup")] };
    render(<RecipeBuilder kind="meal" editing={saved} onDone={() => {}} />);
    expect(screen.getByText("Edit meal")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Meal name"), { target: { value: "Usual v2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(actions.updateSavedFood).toHaveBeenCalledTimes(1));
    expect(actions.updateSavedFood.mock.calls[0]).toMatchObject(["m9", { name: "Usual v2" }]);
    expect(actions.saveFoodSet).not.toHaveBeenCalled();
  });
});

describe("RecipeBuilder barcode scanning", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const food = { source: "off", barcode: "0123456789012", name: "Oikos Triple Zero", brand: "Oikos", servingLabel: "1 portion (150 g)", calories: 90, protein_g: 15, carbs_g: 7, fat_g: 0, sodium_mg: null, sugar_g: null, fiber_g: null };

  it("scanning a barcode adds that food to the meal", async () => {
    const fetchMock = vi.fn(async () => ({ json: async () => ({ food }) }));
    vi.stubGlobal("fetch", fetchMock);
    render(<RecipeBuilder kind="meal" onDone={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan barcode" }));
    fireEvent.click(screen.getByRole("button", { name: "fake scan" }));
    await waitFor(() => expect(screen.getByLabelText("Servings of Oikos Triple Zero")).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith("/api/food/barcode?code=0123456789012");
  });

  it("an unknown barcode says so and opens the by-hand form", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ json: async () => ({ food: null, notFound: true }) })));
    render(<RecipeBuilder kind="meal" onDone={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan barcode" }));
    fireEvent.click(screen.getByRole("button", { name: "fake scan" }));
    await waitFor(() => expect(screen.getByText(/isn't in Open Food Facts/)).toBeTruthy());
    expect(screen.getByLabelText("Food name")).toBeTruthy();
  });

  it("typing a barcode and pressing Enter looks it up", async () => {
    const fetchMock = vi.fn(async () => ({ json: async () => ({ food }) }));
    vi.stubGlobal("fetch", fetchMock);
    render(<RecipeBuilder kind="meal" onDone={() => {}} />);
    const box = screen.getByLabelText("Search a food");
    fireEvent.change(box, { target: { value: "0123456789012" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/food/barcode?code=0123456789012"));
  });
});
