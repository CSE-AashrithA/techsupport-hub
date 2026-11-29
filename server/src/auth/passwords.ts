import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// we never store passwords, only a salted scrypt hash of them.
// scrypt is built into node and is deliberately slow and memory-hungry,
// which makes guessing passwords from a stolen hash very expensive.

const KEY_LENGTH = 64;
const SALT_BYTES = 16;
const COST = { N: 16384, r: 8, p: 1 }; // node's recommended defaults

function derive(password: string, salt: Buffer, cost: typeof COST): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, { ...cost, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

// returns something like "scrypt$16384$8$1$<salt>$<hash>", which is what goes in the database.
// the cost settings are saved alongside so they can be raised later without breaking old hashes.
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(password, salt, COST);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64"), key.toString("base64")].join("$");
}

// true if the password matches the stored hash. never throws on a bad hash, just says no.
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, saltB64, keyB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !keyB64) return false;

  const cost = { N: Number(n), r: Number(r), p: Number(p) };
  if (![cost.N, cost.r, cost.p].every(Number.isSafeInteger)) return false;

  const expected = Buffer.from(keyB64, "base64");
  if (expected.length !== KEY_LENGTH) return false;

  const actual = await derive(password, Buffer.from(saltB64, "base64"), cost);
  // compares in constant time, so response timing can't leak how close a guess was
  return timingSafeEqual(actual, expected);
}
