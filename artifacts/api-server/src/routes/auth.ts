import { Router } from "express";
import { createHash, randomInt, timingSafeEqual } from "crypto";
import { Resend } from "resend";

const router = Router();

interface OtpEntry {
  codeHash: string;
  expiresAt: number;
  attempts: number;
}

interface RateEntry {
  count: number;
  resetAt: number;
}

const otpStore = new Map<string, OtpEntry>();
const rateStore = new Map<string, RateEntry>();

const MAX_SEND_PER_HOUR = 5;
const MAX_VERIFY_ATTEMPTS = 5;
const OTP_TTL_MS = 10 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

setInterval(() => {
  const now = Date.now();
  for (const [email, entry] of otpStore) {
    if (now > entry.expiresAt) otpStore.delete(email);
  }
  for (const [email, entry] of rateStore) {
    if (now > entry.resetAt) rateStore.delete(email);
  }
}, CLEANUP_INTERVAL_MS).unref();

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

function generateCode(): string {
  return String(randomInt(100000, 1000000));
}

function codesMatch(rawCode: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashCode(rawCode), "hex");
  const expected = Buffer.from(storedHash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

function checkRate(email: string): boolean {
  const now = Date.now();
  const entry = rateStore.get(email);
  if (!entry || now > entry.resetAt) {
    rateStore.set(email, { count: 1, resetAt: now + 60 * 60 * 1000 });
    return true;
  }
  if (entry.count >= MAX_SEND_PER_HOUR) return false;
  entry.count++;
  return true;
}

async function sendEmailResend(to: string, code: string): Promise<void> {
  const apiKey = process.env["RESEND_API_KEY"];
  if (!apiKey) throw new Error("Email service is not configured.");

  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from: "Sage <onboarding@resend.dev>",
    to: [to],
    subject: "Your Sage verification code",
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px">
        <h2 style="color:#1aba8f;margin-bottom:8px">Your verification code</h2>
        <p style="color:#555;margin-bottom:24px">Enter this code in the Sage app to complete sign-in:</p>
        <div style="font-size:36px;font-weight:700;letter-spacing:12px;color:#111;padding:20px;background:#f5f5f5;border-radius:12px;text-align:center">${code}</div>
        <p style="color:#aaa;font-size:12px;margin-top:24px">This code expires in 10 minutes. If you did not request it, you can safely ignore this email.</p>
      </div>
    `,
  });

  if (error) {
    console.error("[Resend] Email delivery error:", error);
    throw new Error(error.message);
  }
}

router.post("/auth/send-otp", async (req, res) => {
  const { email } = req.body as { email?: string };
  if (!email || !isValidEmail(email)) {
    res.status(400).json({ error: "Valid email is required" });
    return;
  }

  const key = normalizeEmail(email);
  if (!checkRate(key)) {
    res.status(429).json({ error: "Too many requests. Please wait before requesting another code." });
    return;
  }

  const code = generateCode();
  otpStore.set(key, {
    codeHash: hashCode(code),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  });

  if (!process.env["RESEND_API_KEY"]) {
    if (process.env["NODE_ENV"] === "development") {
      res.json({ success: true, devCode: code });
    } else {
      otpStore.delete(key);
      res.status(500).json({ error: "Email service is not configured. Contact support." });
    }
    return;
  }

  try {
    await sendEmailResend(key, code);
    res.json({ success: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown email delivery error";
    console.error("[OTP] Email delivery failed:", msg);
    otpStore.delete(key);
    res.status(500).json({ error: `Unable to send verification code: ${msg}` });
  }
});

router.post("/auth/verify-otp", (req, res) => {
  const { email, code } = req.body as { email?: string; code?: string };
  if (!email || !code) {
    res.status(400).json({ error: "email and code are required" });
    return;
  }

  const key = normalizeEmail(email);
  const entry = otpStore.get(key);

  if (!entry) {
    res.status(400).json({ valid: false, error: "No code found. Please request a new one." });
    return;
  }
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(key);
    res.status(400).json({ valid: false, error: "Code has expired. Please request a new one." });
    return;
  }
  if (entry.attempts >= MAX_VERIFY_ATTEMPTS) {
    otpStore.delete(key);
    res.status(429).json({ valid: false, error: "Too many attempts. Please request a new code." });
    return;
  }

  entry.attempts++;

  if (!codesMatch(code, entry.codeHash)) {
    res.status(400).json({ valid: false, error: "Incorrect code. Please try again." });
    return;
  }

  otpStore.delete(key);
  res.json({ valid: true });
});

export default router;
