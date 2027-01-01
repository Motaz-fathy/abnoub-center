import { hash, verify } from "@node-rs/argon2";
import { canonicalPassword } from "@/lib/password-policy";

export { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, validatePasswordPolicy } from "@/lib/password-policy";

export async function hashPassword(plain: string): Promise<string> {
  return hash(canonicalPassword(plain), {
    algorithm: 2, // Argon2id
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(hashStr: string, plain: string): Promise<boolean> {
  try {
    return await verify(hashStr, canonicalPassword(plain));
  } catch {
    return false;
  }
}
