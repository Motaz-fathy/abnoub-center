/** Pure password policy (no native deps) — safe to import from client components and schemas. */
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

/** Unicode NFC so Arabic passwords compose identically across keyboards/devices (no-op for ASCII). */
export function canonicalPassword(plain: string): string {
  return plain.normalize("NFC");
}

export function validatePasswordPolicy(password: string): string | null {
  const length = [...canonicalPassword(password)].length; // count real characters, not UTF-16 units
  if (length < MIN_PASSWORD_LENGTH) {
    return `كلمة المرور يجب أن تكون ${MIN_PASSWORD_LENGTH} أحرف على الأقل`;
  }
  if (length > MAX_PASSWORD_LENGTH) {
    return `كلمة المرور يجب ألا تزيد عن ${MAX_PASSWORD_LENGTH} حرفاً`;
  }
  if (/[\u0000-\u001F\u007F]/.test(password)) {
    return "كلمة المرور تحتوي على رموز غير مسموحة";
  }
  return null;
}
