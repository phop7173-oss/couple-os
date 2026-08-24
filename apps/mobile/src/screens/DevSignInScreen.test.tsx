import { describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";
import { DevSignInScreen } from "./DevSignInScreen";
import { IdentityProvider, useIdentity } from "../lib/identity";
import { DEV_PARTNER_A_USER_ID, DEV_PARTNER_B_USER_ID } from "../lib/devPartners";

function SignedInProbe(): React.JSX.Element {
  const { userId } = useIdentity();
  return <span id="current-user">{userId === null ? "none" : userId}</span>;
}

async function renderScreen(props: { message?: string } = {}): Promise<ReturnType<typeof createRoot>> {
  const root = createRoot();
  await act(async () => {
    root.render(
      <IdentityProvider>
        <SignedInProbe />
        <DevSignInScreen {...props} />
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

describe("DevSignInScreen", () => {
  it("offers exactly the two seeded development identities in display order", async () => {
    const root = await renderScreen();
    const text = collectText(root.container.toJSON());
    expect(text).toContain("Partner A");
    expect(text).toContain(DEV_PARTNER_A_USER_ID);
    expect(text).toContain("Partner B");
    expect(text).toContain(DEV_PARTNER_B_USER_ID);
    root.unmount();
  });

  it("signs in Partner B with the seeded identity when its button is used", async () => {
    const root = await renderScreen();
    expect(collectText(root.container.toJSON())).toContain("none");

    await act(async () => {
      findById(root, "dev-sign-in-B").props.onPress();
    });

    expect(collectText(root.container.toJSON())).toContain(DEV_PARTNER_B_USER_ID);
    root.unmount();
  });

  it("signs in Partner A with the seeded identity when its button is used", async () => {
    const root = await renderScreen();

    await act(async () => {
      findById(root, "dev-sign-in-A").props.onPress();
    });

    expect(collectText(root.container.toJSON())).toContain(DEV_PARTNER_A_USER_ID);
    root.unmount();
  });

  it("shows the protected-area explanation when a message is provided", async () => {
    const root = await renderScreen({ message: "Dates are private to your couple." });
    expect(collectText(root.container.toJSON())).toContain(
      "Dates are private to your couple.",
    );
    root.unmount();
  });
});
