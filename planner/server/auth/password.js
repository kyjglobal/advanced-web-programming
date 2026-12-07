import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const deriveKey = promisify(scrypt);
const keyLength = 64;
const options = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const missingUserHash = `${randomBytes(16).toString("hex")}:${randomBytes(keyLength).toString("hex")}`;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, keyLength, options);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function checkPassword(password, hash = missingUserHash) {
  const [salt, hexKey] = hash.split(":");
  const key = await deriveKey(password, Buffer.from(salt, "hex"), keyLength, options);
  return timingSafeEqual(key, Buffer.from(hexKey, "hex"));
}
