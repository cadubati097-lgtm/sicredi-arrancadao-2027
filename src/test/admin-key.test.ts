import { describe, expect, it } from "vitest";

import { readAdminKey } from "@/lib/admin-key";

describe("admin link code", () => {
  it("accepts the code carried by the link", () => {
    expect(readAdminKey(" abcd2345efgh ")).toBe("abcd2345efgh");
  });
  it("treats a missing or malformed code as no code", () => {
    expect(readAdminKey(undefined)).toBeUndefined();
    expect(readAdminKey(true)).toBeUndefined();
    expect(readAdminKey("abc")).toBeUndefined();
    expect(readAdminKey("x".repeat(65))).toBeUndefined();
  });
});
