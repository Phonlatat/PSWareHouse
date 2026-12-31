export const INTERNAL_STAFF_EMAIL_DOMAIN = "staff.pswarehouse.app";
export const MIN_PASSWORD_LENGTH = 6;

const LOGIN_ID_REGEX = /^[a-z0-9][a-z0-9._-]{1,31}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ResolvedLoginIdentifier =
  | {
      ok: true;
      authEmail: string;
      displayIdentifier: string;
      isInternalId: boolean;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * แปลงค่าที่ผู้ใช้กรอก (ไอดี ID เช่น "ton", "01" หรือ อีเมลจริง)
 * ให้เป็นอีเมลสำหรับใช้งานกับ Supabase Auth
 */
export function resolveLoginIdentifier(raw: string): ResolvedLoginIdentifier {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) {
    return { ok: false, error: "กรุณากรอกไอดี (ID) หรืออีเมล" };
  }

  if (cleaned.includes("@")) {
    if (!EMAIL_REGEX.test(cleaned)) {
      return { ok: false, error: "รูปแบบอีเมลไม่ถูกต้อง" };
    }
    const suffix = `@${INTERNAL_STAFF_EMAIL_DOMAIN}`;
    const isInternalId = cleaned.endsWith(suffix);
    return {
      ok: true,
      authEmail: cleaned,
      displayIdentifier: isInternalId
        ? cleaned.slice(0, -suffix.length)
        : cleaned,
      isInternalId,
    };
  }

  if (!LOGIN_ID_REGEX.test(cleaned)) {
    return {
      ok: false,
      error:
        "ไอดี (ID) ใช้ได้เฉพาะตัวอักษรอังกฤษหรือตัวเลข 2–32 ตัว (ไม่มีเว้นวรรค) เช่น ton, staff01 หรือ 01",
    };
  }

  return {
    ok: true,
    authEmail: `${cleaned}@${INTERNAL_STAFF_EMAIL_DOMAIN}`,
    displayIdentifier: cleaned,
    isInternalId: true,
  };
}

export function isInternalStaffEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase().endsWith(`@${INTERNAL_STAFF_EMAIL_DOMAIN}`);
}

/**
 * แสดงไอดีให้อ่านง่ายในหน้าเว็บ (ตัดโดเมนภายในออก)
 */
export function formatLoginIdentifier(email: string | null | undefined): string {
  if (!email) return "";
  const trimmed = email.trim();
  const suffix = `@${INTERNAL_STAFF_EMAIL_DOMAIN}`;
  if (trimmed.toLowerCase().endsWith(suffix)) {
    return trimmed.slice(0, -suffix.length);
  }
  return trimmed;
}
