import { describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";
import { IdentityProvider, useIdentity } from "./identity";

function Probe(): React.JSX.Element {
  const { userId, signIn, signOut } = useIdentity();
  return (
    <div>
      <span>{userId === null ? "none" : userId}</span>
      <div id="sign-in" onClick={() => signIn("  user-alpha-01  ")} />
      <div id="sign-out" onClick={() => signOut()} />
    </div>
  );
}

async function renderProbe(): Promise<ReturnType<typeof createRoot>> {
  const root = createRoot();
  await act(async () => {
    root.render(
      <IdentityProvider>
        <Probe />
      </IdentityProvider>,
    );
  });
  return root;
}

function collectText(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") {
    out.push(node);
    return out;
  }
  if (Array.isArray(node)) {
    node.forEach((child) => collectText(child, out));
    return out;
  }
  if (node !== null && typeof node === "object") {
    const children = (node as { children?: unknown[] }).children ?? [];
    children.forEach((child) => collectText(child, out));
  }
  return out;
}

function findById(root: ReturnType<typeof createRoot>, id: string) {
  const matches = root.container.queryAll((instance) => instance.props?.id === id);
  return matches[0];
}

describe("IdentityProvider", () => {
  it("exposes a null identity before any sign-in", async () => {
    const root = await renderProbe();
    expect(collectText(root.container.toJSON())).toContain("none");
    root.unmount();
  });

  it("reflects a signed-in dev identity and trims it", async () => {
    const root = await renderProbe();
    const signIn = findById(root, "sign-in");
    expect(signIn).toBeTruthy();

    act(() => {
      signIn.props.onClick();
    });

    expect(collectText(root.container.toJSON())).toContain("user-alpha-01");
    root.unmount();
  });

  it("returns to a null identity after sign-out", async () => {
    const root = await renderProbe();

    act(() => {
      findById(root, "sign-in").props.onClick();
    });
    expect(collectText(root.container.toJSON())).toContain("user-alpha-01");

    act(() => {
      findById(root, "sign-out").props.onClick();
    });
    expect(collectText(root.container.toJSON())).toContain("none");
    root.unmount();
  });

  it("fails when used outside a provider", async () => {
    const uncaught: unknown[] = [];
    const root = createRoot({ onUncaughtError: (error) => uncaught.push(error) });

    let thrown: unknown = null;
    try {
      await act(async () => {
        root.render(
          <div>
            <Probe />
          </div>,
        );
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown !== null || uncaught.length > 0).toBe(true);
    root.unmount();
  });
});