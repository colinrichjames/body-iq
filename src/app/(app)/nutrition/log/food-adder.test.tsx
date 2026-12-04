// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  addFoodEntries: vi.fn(async () => ({ error: null, added: 2 })),
  addFoodEntry: vi.fn(),
  copyDay: vi.fn(async () => ({ error: null, added: 3 })),
  copyMeal: vi.fn(async () => ({ error: null, added: 1 })),
  deleteSavedFood: vi.fn(),
  logSavedFood: vi.fn(async () => ({ error: null, added: 1 })),
  saveFoodSet: vi.fn(),
  updateSavedFood: vi.fn(async () => ({ error: null })),
}));
vi.mock("./actions", () => actions);
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock("./scanner", () => ({ Scanner: ({ onCode }: { onCode: (c: string) => void }) => <button onClick={() => onCode("0123456789012")}>fake scan</button> }));
import { FoodAdder } from "./food-adder";
import type { MealItem, SavedFood } from "@/lib/meals";

const item = (name: string, calories: number): MealItem => ({ name, brand: null, amount_label: null, calories, protein_g: 10, carbs_g: 20, fat_g: 5, sodium_mg: null, sugar_g: null, fiber_g: null });
const meal1: SavedFood = { id: "m1", kind: "meal", name: "Usual breakfast", portions: 1, items: [item("Eggs", 150), item("Toast", 100)] };
const recipe: SavedFood = { id: "r1", kind: "recipe", name: "Chili", portions: 4, items: [item("Beans", 400), item("Beef", 1000)] };

const mount = () => render(<FoodAdder day="2026-11-25" recents={[item("Eggs", 150), item("Oats", 200)]} frequent={[{ item: item("Oats", 200), count: 5 }]} favourites={[{ id: "f1", kind: "favorite", name: "Protein shake", portions: 1, items: [item("Shake", 160)] }]} meals={[meal1, recipe]} />);

const nameIt = (n = "Rice dinner") => {
  fireEvent.change(screen.getByLabelText("Meal name"), { target: { value: n } });
  fireEvent.click(screen.getByRole("button", { name: "Save name" }));
};

describe("FoodAdder tabs", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("opens on the meal you picked, with a back arrow, and shows the four tabs", () => {
    render(<FoodAdder day="2026-11-25" initialMeal="dinner" recents={[]} frequent={[]} favourites={[]} meals={[]} />);
    expect((screen.getByLabelText("Meal") as HTMLSelectElement).value).toBe("dinner");
    expect(screen.getByRole("link", { name: "Back to diary" }).getAttribute("href")).toBe("/nutrition");
    for (const t of ["History", "My Meals", "My Recipes", "My Foods"]) expect(screen.getByRole("tab", { name: t })).toBeTruthy();
  });

  it("History lists recently logged foods and a + adds one straight away", async () => {
    mount();
    expect(screen.getByText("Recently logged")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Add Eggs to / }));
    await waitFor(() => expect(actions.addFoodEntries).toHaveBeenCalledTimes(1));
    const [day, , items] = actions.addFoodEntries.mock.calls[0] as unknown as [string, string, MealItem[]];
    expect(day).toBe("2026-11-25");
    expect(items.map((i) => i.name)).toEqual(["Eggs"]);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("My Meals has Create meal and Copy previous meal, and a + logs a saved meal", async () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    expect(screen.getByRole("button", { name: "Create meal" })).toBeTruthy();
    expect(screen.getByText("Usual breakfast")).toBeTruthy();
    expect(screen.queryByText("Chili")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Add Usual breakfast to / }));
    await waitFor(() => expect(actions.logSavedFood).toHaveBeenCalled());
    expect((actions.logSavedFood.mock.calls[0] as unknown as [string, string, string, number])[0]).toBe("m1");
  });

  it("tapping a meal shows the foods in it with Edit, and Back returns to the list", () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Usual breakfast" }));
    expect(screen.getByRole("heading", { name: "Usual breakfast" })).toBeTruthy();
    expect(screen.getByText("Eggs")).toBeTruthy();
    expect(screen.getByText("Toast")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Back to My Meals/ }));
    expect(screen.getByRole("button", { name: "Create meal" })).toBeTruthy();
  });

  it("Edit opens the meal with its foods, lets you change an amount and remove a food, and saves the changes", async () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Usual breakfast" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByText("Edit Usual breakfast")).toBeTruthy();
    const eggs = screen.getByLabelText("Servings of Eggs") as HTMLInputElement;
    expect(eggs.value).toBe("1");
    fireEvent.change(eggs, { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Remove Toast" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(actions.updateSavedFood).toHaveBeenCalledTimes(1));
    const [id, input] = actions.updateSavedFood.mock.calls[0] as unknown as [string, { name: string; items: MealItem[] }];
    expect(id).toBe("m1");
    expect(input.name).toBe("Usual breakfast");
    expect(input.items).toHaveLength(1);
    expect(input.items[0]).toMatchObject({ name: "Eggs", calories: 300 });
    expect(actions.saveFoodSet).not.toHaveBeenCalled();
  });

  it("Copy previous meal copies yesterday's same meal into today's", async () => {
    render(<FoodAdder day="2026-11-25" initialMeal="lunch" recents={[]} frequent={[]} favourites={[]} meals={[]} />);
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy previous meal" }));
    await waitFor(() => expect(actions.copyMeal).toHaveBeenCalledWith("2026-11-24", "lunch", "2026-11-25", "lunch"));
  });

  it("Create meal opens the builder without a portions field", () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Create meal" }));
    expect(screen.getByLabelText("Meal name")).toBeTruthy();
    expect(screen.queryByLabelText("Search a food or type a barcode")).toBeNull();
    expect(screen.queryByRole("button", { name: "Barcode scan" })).toBeNull();
    nameIt("Rice dinner");
    expect(screen.getByText("Rice dinner")).toBeTruthy();
    expect(screen.getByLabelText("Search a food or type a barcode")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Barcode scan" })).toBeTruthy();
    expect(screen.queryByText(/Makes this many portions/)).toBeNull();
  });

  it("logs a recipe with the portions eaten", async () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Recipes" }));
    expect(screen.getByText(/Recipe · 4 portions · 350 cal each/)).toBeTruthy();
    fireEvent.change(screen.getByRole("spinbutton", { name: /Portions/ }), { target: { value: "1.5" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add Chili to / }));
    await waitFor(() => expect(actions.logSavedFood).toHaveBeenCalled());
    const args = actions.logSavedFood.mock.calls[0] as unknown as [string, string, string, number];
    expect(args[0]).toBe("r1");
    expect(args[3]).toBe(1.5);
  });

  it("Copy yesterday is one tap", async () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy yesterday" }));
    await waitFor(() => expect(actions.copyDay).toHaveBeenCalledWith("2026-11-24", "2026-11-25"));
  });

  it("lists hand-entered custom foods under My Foods", () => {
    render(<FoodAdder day="2026-11-25" recents={[]} frequent={[]} favourites={[]} meals={[]} customFoods={[item("Grandma's granola", 210)]} />);
    fireEvent.click(screen.getByRole("tab", { name: "My Foods" }));
    expect(screen.getByText("Foods you entered by hand")).toBeTruthy();
    expect(screen.getByText("Grandma's granola")).toBeTruthy();
  });

  it("copies yesterday's whole day by default", async () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: /^Copy$/ }));
    await waitFor(() => expect(actions.copyDay).toHaveBeenCalledWith("2026-11-24", "2026-11-25"));
  });

  it("lists favourites under My Foods", () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Foods" }));
    expect(screen.getByText("Protein shake")).toBeTruthy();
  });

  it("hand-add refreshes the log right away, like search-add", async () => {
    actions.addFoodEntry.mockResolvedValueOnce({ error: null });
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Add by hand" }));
    fireEvent.change(screen.getByLabelText("Food name"), { target: { value: "Test banana" } });
    fireEvent.change(screen.getByLabelText("Calories"), { target: { value: "105" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add to / }));
    await waitFor(() => expect(actions.addFoodEntry).toHaveBeenCalledTimes(1));
    expect(actions.addFoodEntry.mock.calls[0][0]).toMatchObject({ name: "Test banana", calories: 105 });
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it("suggests matching foods from your history while you type", () => {
    mount();
    fireEvent.change(screen.getByLabelText("Search a food or type a barcode"), { target: { value: "oa" } });
    expect(screen.getByLabelText("From your history")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Add Oats to / })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Add Eggs to / })).toBeNull();
    // each row carries calories, protein, carbs and fat
    expect(screen.getByLabelText("From your history").textContent).toContain("200 cal · 10g protein · 20g carbs · 5g fat");
  });

  describe("live search", () => {
    const fetchMock = vi.fn();
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      fetchMock.mockReset();
      vi.stubGlobal("fetch", fetchMock);
    });
    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });
    const type = (v: string) => fireEvent.change(screen.getByLabelText("Search a food or type a barcode"), { target: { value: v } });

    it("searches while typing, without pressing Enter, after a short pause", async () => {
      fetchMock.mockResolvedValue({ json: async () => ({ foods: [{ source: "off", barcode: null, name: "Rolled oats", brand: null, servingLabel: "100 g", calories: 379, protein_g: 13, carbs_g: 67, fat_g: 6, sodium_mg: null, sugar_g: null, fiber_g: null }], warning: null }) });
      mount();
      type("oats");
      expect(fetchMock).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(400);
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
      expect(String(fetchMock.mock.calls[0][0])).toContain("q=oats");
      expect(await screen.findByRole("button", { name: "Details for Rolled oats" })).toBeTruthy();
      expect(screen.getByText("oats", { selector: "strong" })).toBeTruthy();
    });

    it("shows best matches with a badge; the name opens the details and the + adds it", async () => {
      const good = { source: "off", barcode: null, name: "Banana", brand: null, servingLabel: "1 medium", calories: 105, protein_g: 1.3, carbs_g: 27, fat_g: 0.4, sodium_mg: null, sugar_g: null, fiber_g: null };
      const bad = { ...good, name: "Banana chips", calories: 600, protein_g: 1, carbs_g: 1, fat_g: 1 };
      fetchMock.mockResolvedValue({ json: async () => ({ foods: [bad, good], warning: null }) });
      actions.addFoodEntries.mockClear();
      mount();
      type("banana");
      await vi.advanceTimersByTimeAsync(400);
      expect(await screen.findByText(/Best matches/)).toBeTruthy();
      // the foods whose numbers add up come first and carry the shield
      const rows = screen.getAllByRole("button", { name: /^Details for / });
      expect(rows[0].getAttribute("aria-label")).toBe("Details for Banana");
      expect(rows[0].querySelector('[aria-label="Numbers check out"]')).not.toBeNull();
      expect(rows[1].querySelector('[aria-label="Numbers check out"]')).toBeNull();
      // + adds one serving straight away
      fireEvent.click(screen.getByRole("button", { name: /^Add Banana to / }));
      await waitFor(() => expect(actions.addFoodEntries).toHaveBeenCalledTimes(1));
      // the name opens the details screen where the amount can be changed
      fireEvent.click(rows[0]);
      expect(await screen.findByLabelText("Number of Servings")).toBeTruthy();
    });

    it("runs one search for a burst of typing", async () => {
      fetchMock.mockResolvedValue({ json: async () => ({ foods: [], warning: null }) });
      mount();
      for (const v of ["oa", "oat", "oats"]) type(v);
      await vi.advanceTimersByTimeAsync(400);
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    });

    it("shows a no-results state with an add-by-hand link that prefills the name", async () => {
      fetchMock.mockResolvedValue({ json: async () => ({ foods: [], warning: null }) });
      mount();
      type("zzzzqq");
      await vi.advanceTimersByTimeAsync(400);
      expect(await screen.findByText(/No exact match for/)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /Add .zzzzqq. by hand/ }));
      expect((screen.getByLabelText("Food name") as HTMLInputElement).value).toBe("zzzzqq");
    });

    it("never ends empty: a misspelled food lists similar foods you can add", async () => {
      fetchMock.mockResolvedValue({ json: async () => ({ foods: [], warning: null }) });
      mount();
      type("bananna");
      await vi.advanceTimersByTimeAsync(400);
      expect(await screen.findByText("Similar foods")).toBeTruthy();
      expect(screen.getAllByText(/Banana/i).length).toBeGreaterThan(0);
    });

    it("says what the results are similar to when the server loosened the search", async () => {
      fetchMock.mockResolvedValue({ json: async () => ({ foods: [{ source: "off", barcode: "1", name: "Chicken wrap", brand: null, servingLabel: "1 wrap", calories: 300, protein_g: 20, carbs_g: 30, fat_g: 10, sodium_mg: null, sugar_g: null, fiber_g: null }], warning: null, similarTo: "chicken" }) });
      mount();
      type("chiken wrapp");
      await vi.advanceTimersByTimeAsync(400);
      expect(await screen.findByText(/Similar to .chicken./)).toBeTruthy();
    });
  });
});

describe("FoodAdder category chips", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const off = (name: string, category?: string) => ({ source: "off", barcode: "1", name, brand: "Acme", servingLabel: "100 g", calories: 100, protein_g: 5, carbs_g: 15, fat_g: 2, sodium_mg: null, sugar_g: null, fiber_g: null, category });

  it("with Produce on and nothing typed, lists fruit and vegetables instead of the tabs", () => {
    mount();
    const chip = screen.getByRole("button", { name: "Produce" });
    expect(chip.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(chip);
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByRole("heading", { name: "Fruit" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Vegetables" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Add Banana to / })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Add Spinach, raw to / })).toBeTruthy();
    fireEvent.click(chip);
    expect(screen.getByRole("tablist")).toBeTruthy();
  });

  it("a + on a produce row adds that serving straight away", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Produce" }));
    fireEvent.click(screen.getByRole("button", { name: /^Add Banana to / }));
    await waitFor(() => expect(actions.addFoodEntries).toHaveBeenCalledTimes(1));
    const [, , items] = actions.addFoodEntries.mock.calls[0] as unknown as [string, string, MealItem[]];
    expect(items[0]).toMatchObject({ name: "Banana", calories: 105 });
  });

  it("while searching, shows the plain produce first and drops packaged results that are not produce", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ json: async () => ({ foods: [off("Banana chips"), off("Banana, organic", "produce")], warning: null }) })));
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Produce" }));
    fireEvent.change(screen.getByLabelText("Search a food or type a barcode"), { target: { value: "banana" } });
    expect(screen.getByRole("button", { name: "Details for Banana" })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: "Details for Banana, organic" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Details for Banana chips" })).toBeNull();
    const names = screen.getAllByRole("button", { name: /^Details for Banana/ }).map((b) => b.getAttribute("aria-label"));
    expect(names[0]).toBe("Details for Banana");
  });

  it("with Produce off, packaged results come back", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ json: async () => ({ foods: [off("Banana chips")], warning: null }) })));
    mount();
    fireEvent.change(screen.getByLabelText("Search a food or type a barcode"), { target: { value: "banana" } });
    await waitFor(() => expect(screen.getByRole("button", { name: "Details for Banana chips" })).toBeTruthy());
  });
});

describe("FoodAdder with one search bar while building a meal", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const startMeal = () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Create meal" }));
    nameIt();
  };

  it("shows only the top search bar, not a second one inside the meal", () => {
    startMeal();
    expect(screen.getByText("Rice dinner")).toBeTruthy();
    expect(screen.getAllByRole("textbox", { name: /Search/ })).toHaveLength(1);
    expect(screen.getByLabelText("Search a food or type a barcode")).toBeTruthy();
  });

  it("a + on a search result adds it to the meal, not to the diary, and clears the search", () => {
    startMeal();
    const box = screen.getByLabelText("Search a food or type a barcode") as HTMLInputElement;
    fireEvent.change(box, { target: { value: "eggs" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add Eggs to the meal/ }));
    expect(actions.addFoodEntries).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Servings of Eggs")).toBeTruthy();
    expect(box.value).toBe("");
    expect(screen.getByText("Rice dinner")).toBeTruthy();
  });

  it("the meal stays on screen while you search, so you can keep adding foods", () => {
    startMeal();
    fireEvent.change(screen.getByLabelText("Search a food or type a barcode"), { target: { value: "eggs" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add Eggs to the meal/ }));
    fireEvent.change(screen.getByLabelText("Search a food or type a barcode"), { target: { value: "oat" } });
    expect(screen.getByLabelText("Servings of Eggs")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Add Oats to the meal/ }));
    expect(screen.getByLabelText("Servings of Oats")).toBeTruthy();
    expect(screen.getByLabelText("Servings of Eggs")).toBeTruthy();
  });

  it("opening a food's details offers 'Add to meal' with the servings you set, and keeps the meal you were building", () => {
    startMeal();
    fireEvent.change(screen.getByLabelText("Search a food or type a barcode"), { target: { value: "oat" } });
    fireEvent.click(screen.getByRole("button", { name: "Details for Oats" }));
    expect(document.getElementById("meal")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Number of Servings|Servings/i, { selector: "input" }), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to meal" }));
    expect(actions.addFoodEntry).not.toHaveBeenCalled();
    expect(screen.getByText("Rice dinner")).toBeTruthy();
    expect((screen.getByLabelText("Servings of Oats") as HTMLInputElement).value).toBe("2");
  });

  it("editing a saved meal uses the top bar too", () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Usual breakfast" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getAllByRole("textbox", { name: /Search/ })).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Search a food or type a barcode"), { target: { value: "oat" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add Oats to the meal/ }));
    expect(screen.getByLabelText("Servings of Oats")).toBeTruthy();
    expect(screen.getByLabelText("Servings of Eggs")).toBeTruthy();
  });

  it("outside the builder, + still logs to the meal as before", async () => {
    mount();
    fireEvent.change(screen.getByLabelText("Search a food or type a barcode"), { target: { value: "oat" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add Oats to (Breakfast|Lunch|Dinner|Snacks|breakfast|lunch|dinner|snack)/ }));
    await waitFor(() => expect(actions.addFoodEntries).toHaveBeenCalledTimes(1));
  });
});

describe("FoodAdder saved meals: delete only inside the meal", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);
  const openMeal = () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Usual breakfast" }));
  };

  it("the My Meals and My Recipes lists no longer have a Delete button", () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    expect(screen.queryByRole("button", { name: /^Delete/ })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "My Recipes" }));
    expect(screen.queryByRole("button", { name: /^Delete/ })).toBeNull();
  });

  it("inside the meal you can delete the whole meal", () => {
    openMeal();
    expect(screen.getByRole("button", { name: "Delete meal" })).toBeTruthy();
  });

  it("removing a food from the meal saves the meal without it, same name and id", async () => {
    openMeal();
    fireEvent.click(screen.getByRole("button", { name: "Remove Toast from Usual breakfast", hidden: true }));
    await waitFor(() => expect(actions.updateSavedFood).toHaveBeenCalledTimes(1));
    const [id, input] = actions.updateSavedFood.mock.calls[0] as unknown as [string, { name: string; portions: number; items: MealItem[] }];
    expect(id).toBe("m1");
    expect(input.name).toBe("Usual breakfast");
    expect(input.items.map((i) => i.name)).toEqual(["Eggs"]);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("removing from a recipe keeps its portions", async () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Recipes" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Chili" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Beef from Chili", hidden: true }));
    await waitFor(() => expect(actions.updateSavedFood).toHaveBeenCalledTimes(1));
    expect(actions.updateSavedFood.mock.calls[0]).toMatchObject(["r1", { portions: 4 }]);
  });

  it("will not remove the last food in a meal", () => {
    const one: SavedFood = { id: "m2", kind: "meal", name: "Just eggs", portions: 1, items: [item("Eggs", 150)] };
    render(<FoodAdder day="2026-11-25" recents={[]} frequent={[]} favourites={[]} meals={[one]} />);
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Just eggs" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Eggs from Just eggs", hidden: true }));
    expect(actions.updateSavedFood).not.toHaveBeenCalled();
  });
});

describe("FoodAdder barcode scan and add by hand at the top", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const oikos = { source: "off", barcode: "0123456789012", name: "Oikos Triple Zero", brand: "Oikos", servingLabel: "1 portion (150 g)", calories: 90, protein_g: 15, carbs_g: 7, fat_g: 0, sodium_mg: null, sugar_g: null, fiber_g: null };

  it("shows Barcode scan and Add by hand under the search bar, on every tab", () => {
    mount();
    expect(screen.getByRole("button", { name: "Barcode scan" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add by hand" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    expect(screen.getByRole("button", { name: "Barcode scan" })).toBeTruthy();
  });

  it("a scan outside the builder opens the food's details", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ json: async () => ({ food: oikos }) })));
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Barcode scan" }));
    fireEvent.click(screen.getByRole("button", { name: "fake scan" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /^Add to / })).toBeTruthy());
  });

  it("while building a meal, a scan and Add to meal put the food in the meal", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ json: async () => ({ food: oikos }) })));
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Create meal" }));
    nameIt();
    fireEvent.click(screen.getByRole("button", { name: "Barcode scan" }));
    fireEvent.click(screen.getByRole("button", { name: "fake scan" }));
    fireEvent.click(await screen.findByRole("button", { name: "Add to meal" }));
    expect(screen.getByLabelText("Servings of Oikos Triple Zero")).toBeTruthy();
    expect(actions.addFoodEntry).not.toHaveBeenCalled();
  });

  it("while building a meal, Add by hand adds the typed food to the meal, not the diary", async () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Create meal" }));
    nameIt();
    fireEvent.click(screen.getByRole("button", { name: "Add by hand" }));
    fireEvent.change(screen.getByLabelText("Food name"), { target: { value: "Homemade granola" } });
    fireEvent.change(screen.getByLabelText(/^Calories/), { target: { value: "300" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add/ }));
    await waitFor(() => expect(screen.getByLabelText("Servings of Homemade granola")).toBeTruthy());
    expect(actions.addFoodEntry).not.toHaveBeenCalled();
  });
});

describe("FoodAdder Meat and Grains chips", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("has Produce, Meat and Grains chips, and only one is on at a time", () => {
    mount();
    const [produce, meat, grains] = ["Produce", "Meat", "Grains"].map((n) => screen.getByRole("button", { name: n }));
    fireEvent.click(meat);
    expect(meat.getAttribute("aria-pressed")).toBe("true");
    expect(produce.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(grains);
    expect(grains.getAttribute("aria-pressed")).toBe("true");
    expect(meat.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(grains);
    expect(grains.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("tablist")).toBeTruthy();
  });

  it("Meat lists chicken, beef and fish groups, and a + adds a serving", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Meat" }));
    for (const g of ["Chicken & turkey", "Beef & pork", "Fish & seafood"]) expect(screen.getByRole("heading", { name: g })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Add Chicken breast, cooked to / }));
    await waitFor(() => expect(actions.addFoodEntries).toHaveBeenCalledTimes(1));
    const [, , items] = actions.addFoodEntries.mock.calls[0] as unknown as [string, string, MealItem[]];
    expect(items[0]).toMatchObject({ name: "Chicken breast, cooked", calories: 186 });
  });

  it("Grains lists rice, oats, bread and other grains", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Grains" }));
    for (const g of ["Rice & pasta", "Oats & cereal", "Bread & wraps", "Other grains"]) expect(screen.getByRole("heading", { name: g })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Add White rice, cooked to / })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Add Banana to / })).toBeNull();
  });

  it("searching with Meat on shows matching meat first and drops other online results", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ json: async () => ({ foods: [{ source: "off", barcode: "1", name: "Chicken nuggets", brand: "Acme", servingLabel: "100 g", calories: 100, protein_g: 5, carbs_g: 15, fat_g: 2, sodium_mg: null, sugar_g: null, fiber_g: null }, { source: "off", barcode: "2", name: "Chicken, whole", brand: "Farm", servingLabel: "100 g", calories: 100, protein_g: 5, carbs_g: 15, fat_g: 2, sodium_mg: null, sugar_g: null, fiber_g: null, category: "meat" }], warning: null }) })));
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Meat" }));
    fireEvent.change(screen.getByLabelText("Search a food or type a barcode"), { target: { value: "chicken" } });
    expect(screen.getByRole("button", { name: "Details for Chicken breast, cooked" })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: "Details for Chicken, whole" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Details for Chicken nuggets" })).toBeNull();
  });

  it("the chips work while building a meal too", () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Create meal" }));
    nameIt();
    fireEvent.click(screen.getByRole("button", { name: "Grains" }));
    fireEvent.click(screen.getByRole("button", { name: /^Add White rice, cooked to the meal/ }));
    expect(screen.getByLabelText("Servings of White rice, cooked")).toBeTruthy();
    expect(actions.addFoodEntries).not.toHaveBeenCalled();
  });
});

describe("FoodAdder add confirmation", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("tapping + shows a check and sparkles, then settles back to +", async () => {
    vi.useFakeTimers();
    try {
      mount();
      fireEvent.change(screen.getByLabelText("Search a food or type a barcode"), { target: { value: "oat" } });
      const plus = screen.getByRole("button", { name: /^Add Oats to / });
      expect(plus.textContent).toBe("+");
      expect(screen.queryAllByTestId("added-star")).toHaveLength(0);
      fireEvent.click(plus);
      expect(plus.textContent).toBe("\u2713");
      expect(screen.getAllByTestId("added-star").length).toBeGreaterThan(3);
      await act(async () => void vi.advanceTimersByTime(900));
      expect(plus.textContent).toBe("+");
      expect(screen.queryAllByTestId("added-star")).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("FoodAdder lists show a new save at once", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("a saved meal appears under My Meals without waiting for the page to refresh", async () => {
    vi.mocked(actions.saveFoodSet).mockResolvedValue({ error: null });
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "My Meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Create meal" }));
    nameIt("Rice dinner");
    fireEvent.change(screen.getByLabelText("Search a food or type a barcode"), { target: { value: "eggs" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add Eggs to the meal/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save meal" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Open Rice dinner" })).toBeTruthy());
    expect(screen.getByRole("button", { name: "Open Usual breakfast" })).toBeTruthy();
  });
});
