import { describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";
import { AuthGate } from "./AuthGate";
import { IdentityProvider, useIdentity } from "../lib/identity";

function IdentityControls(): React.JSX.Element {
  const { signIn, signOut } = useIdentity();
  return (
    <div>
      <div id="control-sign-in" onClick={() => signIn("user-alpha-01")} />
      <div id="control-sign-out" onClick={() => signOut()} />
    </div>
  );
}

async function renderGate(props: { message?: string } = {}): Promise<ReturnType<typeof createRoot>> {
  const root = createRoot();
  await act(async () => {
    root.render(
      <IdentityProvider>
        <IdentityControls />
        <AuthGate {...props}>
          <span id="protected-content">PROTECTED</span>
        </AuthGate>
      </IdentityProvider>,
    );
  });
  return root;
}

function findById(root: ReturnType<typeof createRoot>, id: string) {
  const matches = root.container.queryAll((instance) => instance.props?.id === id);
  return matches[0];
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

describe("AuthGate", () => {
  it("renders the development sign-in screen with both partners while signed out", async () => {
    const root = await renderGate({ message: "Dates are private to your couple." });
    const text = collectText(root.container.toJSON());
    expect(text).toContain("Partner A");
    expect(text).toContain("Partner B");
    expect(text).toContain("Dates are private to your couple.");
    expect(text).not.toContain("PROTECTED");
    root.unmount();
  });

  it("grants access to protected content after signing in", async () => {
    const root = await renderGate();

    await act(async () => {
      findById(root, "control-sign-in").props.onClick();
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("PROTECTED");
    expect(text).not.toContain("Partner A");
    root.unmount();
  });

  it("returns to the development sign-in screen after signing out", async () => {
    const root = await renderGate();

    await act(async () => {
      findById(root, "control-sign-in").props.onClick();
    });
    expect(collectText(root.container.toJSON())).toContain("PROTECTED");

    await act(async () => {
      findById(root, "control-sign-out").props.onClick();
    });

    const text = collectText(root.container.toJSON());
    expect(text).toContain("Partner A");
    expect(text).not.toContain("PROTECTED");
    root.unmount();
  });
});
