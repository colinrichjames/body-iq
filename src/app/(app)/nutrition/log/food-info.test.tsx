// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FoodInfo } from "./food-info";

afterEach(cleanup);
const field = (c: HTMLElement, f: string) => c.querySelector(`[data-field="${f}"]`)?.textContent ?? null;

describe("FoodInfo", () => {
  it("shows brand and name as separate fields, then calories with protein, carbs and fat", () => {
    const { container } = render(<FoodInfo brand="Kirkland" name="Protein bar" detail="100 g" calories={190.4} protein_g={20.2} carbs_g={15.6} fat_g={8} />);
    expect(field(container, "brand")).toBe("Kirkland");
    expect(field(container, "name")).toBe("Protein bar");
    expect(field(container, "serving")).toBe("100 g");
    expect(field(container, "macros")).toBe("190 cal · 20g protein · 16g carbs · 8g fat");
  });

  it("leaves out the brand line when there is no brand, and still shows the macros", () => {
    const { container } = render(<FoodInfo brand={null} name="Eggs" calories={150} protein_g={12} carbs_g={1} fat_g={10} />);
    expect(field(container, "brand")).toBeNull();
    expect(field(container, "serving")).toBeNull();
    expect(field(container, "macros")).toContain("12g protein");
  });
});
