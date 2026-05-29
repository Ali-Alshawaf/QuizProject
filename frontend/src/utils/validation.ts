/* ─────────────────────────────────────────────────────────────────
   Shared client-side validation helpers
   All functions return '' when the value is valid, otherwise a
   human-readable EN error string (translate in the caller as needed).
───────────────────────────────────────────────────────────────── */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const HAS_DIGIT_OR_SPECIAL = /[0-9!@#$%^&*()\-_=+[\]{};:'",.<>/?\\|`~]/;

/* ── Email ─────────────────────────────────────────────────────── */
export function validateEmail(val: string, ar = false): string {
  if (!val.trim())
    return ar ? 'البريد الإلكتروني مطلوب.' : 'Email is required.';
  if (!EMAIL_RE.test(val.trim()))
    return ar ? 'يرجى إدخال بريد إلكتروني صالح.' : 'Please enter a valid email address.';
  return '';
}

/* ── Password strength ─────────────────────────────────────────── */
export function validateNewPassword(val: string, ar = false): string {
  if (!val)
    return ar ? 'كلمة المرور مطلوبة.' : 'Password is required.';
  if (val.length < 8)
    return ar ? 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.' : 'Password must be at least 8 characters.';
  if (!HAS_DIGIT_OR_SPECIAL.test(val))
    return ar
      ? 'يجب أن تحتوي كلمة المرور على رقم أو رمز خاص.'
      : 'Password must include at least one number or special character.';
  return '';
}

/* ── Password match ────────────────────────────────────────────── */
export function validateMatch(pwd: string, confirm: string, ar = false): string {
  if (!confirm) return '';
  if (pwd !== confirm)
    return ar ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.';
  return '';
}

/* ── Strength score 0-4 ────────────────────────────────────────── */
export type StrengthLevel = 0 | 1 | 2 | 3 | 4;

export function passwordStrength(val: string): StrengthLevel {
  if (!val) return 0;
  let score = 0;
  if (val.length >= 8)  score++;
  if (val.length >= 12) score++;
  if (/[A-Z]/.test(val)) score++;
  if (HAS_DIGIT_OR_SPECIAL.test(val)) score++;
  return Math.min(score, 4) as StrengthLevel;
}

export const STRENGTH_META: Record<StrengthLevel, { label: string; labelAr: string; color: string; pct: number }> = {
  0: { label: '',        labelAr: '',                color: 'transparent', pct: 0   },
  1: { label: 'Weak',    labelAr: 'ضعيفة',           color: '#ef4444',     pct: 25  },
  2: { label: 'Fair',    labelAr: 'مقبولة',           color: '#f97316',     pct: 50  },
  3: { label: 'Good',    labelAr: 'جيدة',            color: '#eab308',     pct: 75  },
  4: { label: 'Strong',  labelAr: 'قوية',            color: '#22c55e',     pct: 100 },
};
