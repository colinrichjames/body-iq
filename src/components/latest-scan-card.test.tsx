// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
import { LatestScanCard } from "./latest-scan-card";
import type { BodyScan } from "@/lib/types";

afterEach(cleanup);
const scan = (o: Partial<BodyScan>) => ({ scanned_at: "2026-11-20T10:00:00Z", source: "InBody", weight_lb: 180, body_fat_pct: 18, skeletal_muscle_lb: 80, ...o }) as BodyScan;

describe("LatestScanCard", () => {
  it("shows the latest scan with change vs the previous one", () => {
    render(<LatestScanCard latest={scan({ weight_lb: 178 })} previous={scan({ weight_lb: 180 })} />);
    expect(screen.getByText("178 lb")).toBeTruthy();
    expect(screen.getByText("-2")).toBeTruthy();
    expect(screen.getByRole("link", { name: "All scans" })).toBeTruthy();
  });

  it("prompts to log a first scan", () => {
    render(<LatestScanCard latest={null} previous={null} />);
    expect(screen.getByRole("link", { name: "Log one" })).toBeTruthy();
  });
});
