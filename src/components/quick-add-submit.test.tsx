// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QuickAddSubmit } from "./quick-add-submit";

afterEach(cleanup);

function setup(existing: Record<string, number>, day = "2026-12-03") {
  const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
  render(
    <form onSubmit={onSubmit}>
      <input name="day" type="date" defaultValue={day} required />
      <input name="calories" type="number" defaultValue="500" required />
      <QuickAddSubmit existing={existing} />
    </form>,
  );
  return onSubmit;
}

describe("QuickAddSubmit", () => {
  it("submits straight away when the date has no quick add", () => {
    const onSubmit = setup({});
    fireEvent.click(screen.getByRole("button", { name: "Add to food log" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("asks before replacing an existing quick add, naming its calories", () => {
    const onSubmit = setup({ "2026-12-03": 300 });
    fireEvent.click(screen.getByRole("button", { name: "Add to food log" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog").textContent).toContain("Replace 2026-12-03's quick add of 300 cal?");
  });

  it("Cancel leaves it alone; Replace submits", () => {
    const onSubmit = setup({ "2026-12-03": 300 });
    fireEvent.click(screen.getByRole("button", { name: "Add to food log" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add to food log" }));
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("only asks for the date that actually has a quick add", () => {
    const onSubmit = setup({ "2026-12-01": 300 }, "2026-12-03");
    fireEvent.click(screen.getByRole("button", { name: "Add to food log" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
