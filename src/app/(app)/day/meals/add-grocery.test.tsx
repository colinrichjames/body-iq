// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/components/toast", () => ({ useToast: () => ({ toast: () => {} }) }));
const add = vi.fn(async () => ({ error: null, added: 2 }));
vi.mock("../../nutrition/pantry/actions", () => ({ addItemsToGrocery: (...a: unknown[]) => (add as (...x: unknown[]) => unknown)(...a) }));

import { AddToGrocery } from "./add-grocery";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AddToGrocery", () => {
  it("sends the shortfall to the grocery list", async () => {
    const items = [{ name: "Chicken breast", qty: 2 }, { name: "Salmon", qty: 1 }];
    render(<AddToGrocery items={items} />);
    fireEvent.click(screen.getByText("Add shortfall to grocery list"));
    await waitFor(() => expect(add).toHaveBeenCalledWith(items));
  });
  it("shows nothing when there is nothing to buy", () => {
    const { container } = render(<AddToGrocery items={[]} />);
    expect(container.innerHTML).toBe("");
  });
});
