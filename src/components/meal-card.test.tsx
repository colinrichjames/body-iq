// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/(app)/nutrition/log/actions", () => ({ deleteFoodEntry: vi.fn() }));
import { MealCard } from "./meal-card";

afterEach(cleanup);

const items = [
  { id: "a", name: "Triple Berry Blend", calories: 140 },
  { id: "b", name: "Banana", calories: 112 },
];
const mount = () => render(<MealCard label="Breakfast" icon={null} calories={252} logHref="/nutrition/add?meal=breakfast" items={items} day="2026-12-03" />);

describe("MealCard", () => {
  it("lists the foods with a remove button for each, carrying the entry id, day and where to return", () => {
    const { container } = mount();
    const btn = screen.getByRole("button", { name: "Remove Banana from Breakfast", hidden: true });
    const form = btn.closest("form")!;
    expect((form.querySelector('input[name="id"]') as HTMLInputElement).value).toBe("b");
    expect((form.querySelector('input[name="day"]') as HTMLInputElement).value).toBe("2026-12-03");
    expect((form.querySelector('input[name="back"]') as HTMLInputElement).value).toBe("fuel");
    expect(container.querySelectorAll("li")).toHaveLength(2);
  });

  it("tapping the meal name shows the remove buttons, and tapping again hides them", () => {
    const { container } = mount();
    const rows = () => [...container.querySelectorAll<HTMLElement>("li > div > div:last-child")].map((r) => r.style.transform);
    expect(rows()).toEqual(["translateX(0px)", "translateX(0px)"]);
    fireEvent.click(screen.getByRole("button", { name: /Breakfast, remove foods/ }));
    expect(rows()).toEqual(["translateX(-88px)", "translateX(-88px)"]);
    expect(screen.getByText(/Done/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Breakfast, done removing foods/ }));
    expect(rows()).toEqual(["translateX(0px)", "translateX(0px)"]);
  });

  it("sliding a food from right to left uncovers its trash button and keeps it open", () => {
    const { container } = mount();
    const row = container.querySelector<HTMLElement>("li > div > div:last-child")!;
    fireEvent.pointerDown(row, { clientX: 300, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(row, { clientX: 200, clientY: 12, pointerId: 1 });
    expect(row.style.transform).toBe("translateX(-100px)");
    fireEvent.pointerUp(row, { clientX: 200, clientY: 12, pointerId: 1 });
    expect(row.style.transform).toBe("translateX(-88px)");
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
