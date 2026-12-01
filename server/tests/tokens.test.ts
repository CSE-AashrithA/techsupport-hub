import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { createToken, verifyToken } from "../src/auth/tokens.js";

const priya = { id: 7, name: "Priya Shah", role: "employee" as const };

describe("login tokens", () => {
  it("gives back the same user from a token we made", async () => {
    const token = await createToken(priya);

    expect(await verifyToken(token)).toEqual(priya);
  });

  it("rejects a token that was changed after signing", async () => {
    const token = await createToken(priya);
    const [header, , signature] = token.split(".");
    // swap in a payload that claims to be an admin, keeping the old signature
    const fakePayload = Buffer.from(JSON.stringify({ sub: "7", role: "admin" })).toString(
      "base64url",
    );

    expect(await verifyToken(`${header}.${fakePayload}.${signature}`)).toBeNull();
  });

  it("rejects a token signed with someone else's secret", async () => {
    const forged = await new SignJWT({ name: "Hacker", role: "admin" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("1")
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("a-completely-different-secret-value-123"));

    expect(await verifyToken(forged)).toBeNull();
  });

  it("rejects garbage", async () => {
    expect(await verifyToken("")).toBeNull();
    expect(await verifyToken("not.a.token")).toBeNull();
  });
});
