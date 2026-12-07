import { timingSafeEqual, randomBytes } from "node:crypto";
import { argon2id } from "@noble/hashes/argon2.js";

export const accountRandom = size => randomBytes(size).toString("hex");
export const accountEmail = input => typeof input === "string" && input.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim()) ? input.trim().toLowerCase() : null;
export const accountPassword = input => typeof input === "string" && input.length <= 256 && [...input].length >= 15;

export function accountHash(password, salt) {
  return Buffer.from(argon2id(password, Buffer.from(salt, "hex"), {
    t: 2, m: 19 * 1024, p: 1, dkLen: 32
  })).toString("hex");
}

export function accountEqual(a, b) {
  const actual = Buffer.from(a, "hex");
  const expected = Buffer.from(b, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
