import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  DeviceLimitError,
  InMemoryConnectionStore,
  InMemoryCoupleStore,
  InviteInvalidError,
} from "../src/index";

function hash(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

describe("InMemoryConnectionStore", () => {
  it("consumes an invite exactly once under concurrent accepts", async () => {
    const couples = new InMemoryCoupleStore();
    const connection = new InMemoryConnectionStore(couples);
    await connection.createInvite({
      id: "invite-race-0001",
      inviterUserId: "user-race-alpha",
      codeHash: hash("AAAA-BBBB-CCCC-DDDD"),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

    const results = await Promise.allSettled([
      connection.acceptInvite({
        codeHash: hash("AAAA-BBBB-CCCC-DDDD"),
        accepterUserId: "user-race-bravo",
        coupleId: "couple-race-0001",
        now: new Date().toISOString(),
      }),
      connection.acceptInvite({
        codeHash: hash("AAAA-BBBB-CCCC-DDDD"),
        accepterUserId: "user-race-charlie",
        coupleId: "couple-race-0002",
        now: new Date().toISOString(),
      }),
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(InviteInvalidError);
  });

  it("enforces the device limit at the store boundary", async () => {
    const connection = new InMemoryConnectionStore(new InMemoryCoupleStore());
    for (let i = 1; i <= 3; i += 1) {
      await connection.registerDevice({
        id: `device-limit-000${i}`,
        userId: "user-device-limit",
        installationId: `install-limit-000${i}`,
        name: "Android phone",
        platform: "android",
      });
    }
    await expect(
      connection.registerDevice({
        id: "device-limit-0004",
        userId: "user-device-limit",
        installationId: "install-limit-0004",
        name: "Android phone",
        platform: "android",
      }),
    ).rejects.toBeInstanceOf(DeviceLimitError);
  });
});
