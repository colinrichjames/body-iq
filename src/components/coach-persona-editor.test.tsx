// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const save = vi.hoisted(() => vi.fn(async (name: string, avatar: string) => ({ error: null as string | null, name, avatar })));
vi.mock("@/app/(app)/coach/persona-actions", () => ({ saveCoachPersona: save }));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
import { CoachPersonaEditor } from "./coach-persona-editor";

afterEach(cleanup);

describe("CoachPersonaEditor", () => {
  it("saves the name and avatar you pick", async () => {
    render(<CoachPersonaEditor persona={{ name: "Coach", avatar: "💪" }} />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Atlas" } });
    fireEvent.click(screen.getByRole("radio", { name: "Avatar 🦁" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith("Atlas", "🦁"));
    expect(await screen.findByText("Saved.")).toBeTruthy();
    expect(refresh).toHaveBeenCalled();
  });
});
