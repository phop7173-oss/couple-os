import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";
import { CoupleMascot, type MascotMood } from "./CoupleMascot";

vi.mock("@expo/vector-icons", () => ({
  Ionicons: ({ name }: { name: string }) => <div data-testid={`icon-${name}`} />,
}));

function render(mood: MascotMood): { json: string; press: () => void } {
  const root = createRoot();
  act(() => {
    root.render(<CoupleMascot mood={mood} size={160} />);
  });
  const json = JSON.stringify(root.container.toJSON());
  const pressable = root.container.queryAll(
    (instance) =>
      instance.props?.accessibilityLabel === "Couple OS mascots — tap for hearts",
  )[0];
  return {
    json,
    press: () => {
      act(() => {
        pressable?.props?.onPress?.();
      });
    },
  };
}

describe("CoupleMascot", () => {
  it.each(["idle", "happy", "waiting", "watching"] as MascotMood[])(
    "renders the %s mood with a heart",
    (mood) => {
      const { json } = render(mood);
      expect(json).toContain("icon-heart");
    },
  );

  it("shows waiting dots only in waiting mood", () => {
    expect(render("waiting").json).toContain("···");
    expect(render("idle").json).not.toContain("···");
  });

  it("pressing triggers the heart burst without crashing", () => {
    const { press, json } = render("happy");
    expect(() => press()).not.toThrow();
    expect(json).toContain("icon-heart");
  });
});
