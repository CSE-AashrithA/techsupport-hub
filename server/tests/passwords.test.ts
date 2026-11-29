import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../src/auth/passwords.js";

describe("password hashing", () => {
  it("never stores the password itself", async () => {
    const hash = await hashPassword("correct horse battery");

    expect(hash).not.toContain("correct horse battery");
    expect(hash.startsWith("scrypt$")).toBe(true);
  });

  it("gives the same password a different hash each time (random salt)", async () => {
    const first = await hashPassword("same-password-123");
    const second = await hashPassword("same-password-123");

    expect(first).not.toBe(second);
  });

  it("accepts the right password", async () => {
    const hash = await hashPassword("let me in please");

    expect(await verifyPassword("let me in please", hash)).toBe(true);
  });

  it("rejects the wrong password", async () => {
    const hash = await hashPassword("let me in please");

    expect(await verifyPassword("let me in pleasE", hash)).toBe(false);
  });

  it("says no to a broken or empty stored hash instead of crashing", async () => {
    expect(await verifyPassword("anything", "")).toBe(false);
    expect(await verifyPassword("anything", "not-a-real-hash")).toBe(false);
    expect(await verifyPassword("anything", "scrypt$abc$8$1$xx$yy")).toBe(false);
  });
});
