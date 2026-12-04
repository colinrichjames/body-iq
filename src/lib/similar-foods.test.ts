import { describe, expect, it } from "vitest";
import { correctSpelling, editDistance, relaxedQueries, similarFoods, words } from "./similar-foods";

const names = (q: string, n = 5) => similarFoods(q, n).map((f) => f.name.toLowerCase());

describe("similar foods", () => {
  it("handles plurals and word order", () => {
    expect(words("Blueberries")).toEqual(["blueberry"]);
    expect(names("eggs")[0]).toContain("egg");
    expect(names("breast chicken").some((n) => n.includes("chicken breast"))).toBe(true);
  });
  it("forgives typos", () => {
    expect(names("bananna")[0]).toContain("banana");
    expect(names("chiken brest").some((n) => n.includes("chicken"))).toBe(true);
    expect(names("brocoli").some((n) => n.includes("broccoli"))).toBe(true);
  });
  it("always returns something for a real query, even a strange one", () => {
    expect(similarFoods("zzqxv gloop", 6).length).toBe(6);
    expect(similarFoods("   ")).toEqual([]);
  });
  it("finds partial words", () => {
    expect(names("sweet pot")[0]).toContain("sweet potato");
  });
  it("edit distance is capped", () => {
    expect(editDistance("abc", "abd", 2)).toBe(1);
    expect(editDistance("abc", "xyzxyz", 2)).toBe(3);
  });
  it("corrects spelling and offers looser searches", () => {
    expect(correctSpelling("chiken breast")).toBe("chicken breast");
    expect(correctSpelling("banana")).toBeNull();
    expect(relaxedQueries("chiken salad wrap")).toEqual(["chicken salad wrap", "chicken", "salad"]);
  });
});
