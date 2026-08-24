import { describe, expect, it } from "vitest";
import {
  DEV_PARTNERS,
  DEV_PARTNER_A_USER_ID,
  DEV_PARTNER_B_USER_ID,
} from "./devPartners";

describe("dev partners", () => {
  it("maps Partner A and Partner B to the canonical seeded backend users", () => {
    expect(DEV_PARTNER_A_USER_ID).toBe("user-alpha-01");
    expect(DEV_PARTNER_B_USER_ID).toBe("user-bravo-01");
    expect(DEV_PARTNERS).toEqual([
      { role: "A", label: "Partner A", userId: DEV_PARTNER_A_USER_ID },
      { role: "B", label: "Partner B", userId: DEV_PARTNER_B_USER_ID },
    ]);
  });

  it("never offers more than the two development identities", () => {
    expect(DEV_PARTNERS).toHaveLength(2);
    for (const partner of DEV_PARTNERS) {
      expect(partner.userId.trim()).not.toBe("");
      expect(["A", "B"]).toContain(partner.role);
    }
  });
});
