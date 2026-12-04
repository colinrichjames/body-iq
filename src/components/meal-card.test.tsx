// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const remove = vi.hoisted(() => vi.fn(async () => ({ error: null as string | null, undo: "11111111-1111-1111-1111-111111111111" as string | null, label: "Banana" })));
vi.mock("@/app/(app)/nutrition/log/actions", () => ({ removeFoodEntry: remove, updateFoodEntry: vi.fn(async () => ({ error: null })) }));
const nav = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav }));
import { MealCard } from "./meal-card";

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const items = [
  { id: "a", name: "Triple Berry Blend", calories: 140 },
  { id: "b", name: "Banana", calories: 112 },
];
const mount = () => render(<MealCard label="Breakfast" icon={null} calories={252} logHref="/nutrition/add?meal=breakfast" items={items} day="2026-12-03" />);

describe("MealCard", () => {
  it("lists the foods, each with a remove button", () => {
    const { container } = mount();
    expect(screen.getByRole("button", { name: "Remove Banana from Breakfast", hidden: true })).toBeTruthy();
    expect(container.querySelectorAll("li")).toHaveLength(2);
  });

  it("removing a food calls the action in place, then updates the URL without scrolling, keeping other params", async () => {
    window.history.replaceState(null, "", "/nutrition?d=2026-12-02");
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Remove Banana from Breakfast", hidden: true }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledTimes(1));
    expect(remove).toHaveBeenCalledWith("b", "2026-12-03");
    const [url, opts] = nav.replace.mock.calls[0] as unknown as [string, { scroll: boolean }];
    expect(opts).toEqual({ scroll: false });
    expect(url).toContain("/nutrition?");
    expect(url).toContain("d=2026-12-02");
    expect(url).toContain("undo=11111111-1111-1111-1111-111111111111");
    expect(url).toContain("ul=Banana");
    expect(nav.refresh).toHaveBeenCalled();
  });

  it("a failed removal changes nothing on screen's URL", async () => {
    remove.mockResolvedValueOnce({ error: "That food is already gone.", undo: null, label: "Food" });
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Remove Banana from Breakfast", hidden: true }));
    await waitFor(() => expect(remove).toHaveBeenCalled());
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("tapping the meal name shows the remove buttons, and tapping again hides them", () => {
    const { container } = mount();
    const rows = () => [...container.querySelectorAll<HTMLElement>("li > div > div:last-child")].map((r) => r.style.paddingRight || "0");
    expect(rows()).toEqual(["0px", "0px"]);
    fireEvent.click(screen.getByRole("button", { name: /Breakfast, remove foods/ }));
    expect(rows()).toEqual(["104px", "104px"]);
    expect(screen.getByText(/Done/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Breakfast, done removing foods/ }));
    expect(rows()).toEqual(["0px", "0px"]);
  });

  it("sliding a food from right to left uncovers its trash button and keeps it open", () => {
    const { container } = mount();
    const row = container.querySelector<HTMLElement>("li > div > div:last-child")!;
    fireEvent.pointerDown(row, { clientX: 300, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(row, { clientX: 200, clientY: 12, pointerId: 1 });
    expect(row.style.transform).toBe("translateX(-100px)");
    fireEvent.pointerUp(row, { clientX: 200, clientY: 12, pointerId: 1 });
    expect(row.style.paddingRight).toBe("104px");
  });

  it("a short drag springs back, and a mostly vertical move does not swipe", () => {
    const { container } = mount();
    const row = container.querySelector<HTMLElement>("li > div > div:last-child")!;
    fireEvent.pointerDown(row, { clientX: 300, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(row, { clientX: 285, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(row, { clientX: 285, clientY: 10, pointerId: 1 });
    expect(row.style.transform).toBe("translateX(0px)");
    fireEvent.pointerDown(row, { clientX: 300, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(row, { clientX: 250, clientY: 120, pointerId: 1 });
    fireEvent.pointerUp(row, { clientX: 250, clientY: 120, pointerId: 1 });
    expect(row.style.transform).toBe("translateX(0px)");
  });

  it("sliding back to the right closes it", () => {
    const { container } = mount();
    const row = container.querySelector<HTMLElement>("li > div > div:last-child")!;
    fireEvent.pointerDown(row, { clientX: 300, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(row, { clientX: 200, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(row, { clientX: 200, clientY: 10, pointerId: 1 });
    fireEvent.pointerDown(row, { clientX: 200, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(row, { clientX: 290, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(row, { clientX: 290, clientY: 10, pointerId: 1 });
    expect(row.style.transform).toBe("translateX(0px)");
  });

  it("shows the empty-state children and no name toggle when nothing is logged", () => {
    render(<MealCard label="Lunch" icon={null} calories={0} logHref="/x" items={[]} day="2026-12-03"><p>Log yesterday&apos;s lunch again</p></MealCard>);
    expect(screen.getByText("Log yesterday's lunch again")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /remove foods/ })).toBeNull();
  });
});

describe("MealCard remove buttons can be tapped", () => {
  it("the trash button sits above the row (z-index) and takes taps only while it is shown", () => {
    const { container } = mount();
    const holder = () => container.querySelector<HTMLElement>("li > div > div:first-child")!;
    expect(holder().className).toContain("z-10");
    expect(holder().style.pointerEvents).toBe("none");
    fireEvent.click(screen.getByRole("button", { name: /Breakfast, remove foods/ }));
    expect(holder().style.pointerEvents).toBe("auto");
    fireEvent.click(screen.getAllByRole("button", { name: /^Remove / })[0]);
  });
});

describe("MealCard edit a logged food", () => {
  it("tapping a food with its entry opens the details prefilled, and Back closes it", () => {
    const entry = { id: "b", meal: "breakfast", name: "Banana", amount_label: "2 × 1 medium (118 g)", calories: 210, protein_g: 2.6, carbs_g: 54, fat_g: 0.8 };
    render(<MealCard label="Breakfast" icon={null} calories={210} logHref="/x" items={[{ id: "b", name: "Banana", calories: 210, entry }]} day="2026-12-03" />);
    fireEvent.click(screen.getByRole("button", { name: "Edit Banana" }));
    expect((screen.getByLabelText("Number of Servings") as HTMLInputElement).value).toBe("2");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.queryByLabelText("Number of Servings")).toBeNull();
  });
});
