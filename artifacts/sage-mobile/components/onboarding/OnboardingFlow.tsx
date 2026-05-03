import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Feather, Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import Animated2, {
  useSharedValue,
  useAnimatedProps,
  withRepeat,
  withSequence,
  withTiming,
  Easing as REasing,
} from "react-native-reanimated";

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

import { supabase, supabaseConfigured } from "@/lib/supabase";
import {
  useOnboardingStore,
} from "@/store/useOnboardingStore";
import { useTheme } from "@/context/ThemeContext";
import { THEMES } from "@/constants/themes";
import { LEGAL_DOCUMENTS, LegalDocumentSlug } from "@/constants/legalDocuments";
import { syncOwnerUserSummary } from "@/services/ownerIntake";

function newGuestId() {
  return "guest_" + Math.random().toString(36).slice(2, 10);
}

const AnimatedPath = Animated2.createAnimatedComponent(Path);

interface Props {
  onComplete: () => void;
}

const BG = "#061a14";
const BG2 = "#0a2a1a";
const ACCENT = "#1aba8f";
const ACCENT2 = "#14d4a4";
const MUTED = "#5a9080";
const TEXT = "#e2f5ef";
const CARD = "#0f2920";
const BORDER = "#1a3d30";

const SVG_H = 260;

type PendingAuthState = {
  mode: "signin" | "signup";
  email: string;
  password: string;
  name: string;
  resendStrategy: "otp" | "signup";
  verifyType: "email" | "signup";
  localCode?: string;
  legalConsent?: LegalConsentRecord;
};

type LegalConsentRecord = {
  email: string;
  agreedAt: string;
  termsVersion: string;
  privacyVersion: string;
};

const AUTH_EMAIL_KEY = "sage_auth_email";
const AUTH_PASSWORD_KEY = "sage_auth_password";
const AUTH_NAME_KEY = "sage_auth_name";
const AUTH_RATE_LIMIT_KEY = "sage_auth_rate_limit";
const LEGAL_CONSENT_KEY = "sage_legal_consent";
const AUTH_WINDOW_MS = 60_000;
const AUTH_LIMIT_PER_WINDOW = 5;

type RateLimitStore = Record<string, number[]>;

function formatRetryDelay(ms: number) {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  if (seconds < 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

async function readRateLimitStore() {
  const raw = await AsyncStorage.getItem(AUTH_RATE_LIMIT_KEY);
  if (!raw) return {} as RateLimitStore;
  try {
    const parsed = JSON.parse(raw) as RateLimitStore;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function consumeRateLimit(action: string, key: string, limit = AUTH_LIMIT_PER_WINDOW, windowMs = AUTH_WINDOW_MS) {
  const now = Date.now();
  const bucketKey = `${action}:${key}`;
  const store = await readRateLimitStore();
  const recent = (store[bucketKey] ?? []).filter((timestamp) => now - timestamp < windowMs);
  if (recent.length >= limit) {
    return {
      allowed: false,
      retryAfterMs: windowMs - (now - recent[0]),
    };
  }
  const nextStore: RateLimitStore = { ...store, [bucketKey]: [...recent, now] };
  await AsyncStorage.setItem(AUTH_RATE_LIMIT_KEY, JSON.stringify(nextStore));
  return { allowed: true, retryAfterMs: 0 };
}

async function peekRateLimit(action: string, key: string, limit = AUTH_LIMIT_PER_WINDOW, windowMs = AUTH_WINDOW_MS) {
  const now = Date.now();
  const bucketKey = `${action}:${key}`;
  const store = await readRateLimitStore();
  const recent = (store[bucketKey] ?? []).filter((timestamp) => now - timestamp < windowMs);
  return {
    allowed: recent.length < limit,
    attempts: recent.length,
    retryAfterMs: recent.length >= limit ? windowMs - (now - recent[0]) : 0,
  };
}

async function resetRateLimit(action: string, key: string) {
  const bucketKey = `${action}:${key}`;
  const store = await readRateLimitStore();
  if (!(bucketKey in store)) return;
  delete store[bucketKey];
  await AsyncStorage.setItem(AUTH_RATE_LIMIT_KEY, JSON.stringify(store));
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isRetryableAuthError(message: string) {
  const lower = message.toLowerCase();
  return (
    lower.includes("network") ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("fetch") ||
    lower.includes("temporarily unavailable")
  );
}

async function retryAuthOnce<T>(task: () => Promise<T>) {
  try {
    return await task();
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!isRetryableAuthError(message)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 500));
    return task();
  }
}

function mapAuthError(message: string, context: "signin" | "signup" | "verify" | "resend" | "reset") {
  const lower = message.toLowerCase();

  if (lower.includes("rate limit")) {
    return "Too many attempts. Please wait a few minutes before trying again.";
  }
  if (lower.includes("expired") || lower.includes("token has expired")) {
    return context === "verify"
      ? "That code has expired. Tap resend code to get a fresh one."
      : "That code is no longer valid. Please request a new one.";
  }
  if (lower.includes("invalid token") || lower.includes("invalid otp") || lower.includes("token is invalid")) {
    return "That code does not match the latest email. Please check it and try again.";
  }
  if (lower.includes("email not confirmed")) {
    return "Your email still needs to be confirmed. Use the latest code in your inbox.";
  }
  if (lower.includes("invalid login credentials")) {
    return "Incorrect email or password.";
  }
  if (lower.includes("failed to fetch") || lower.includes("network") || lower.includes("timed out") || lower.includes("timeout")) {
    if (context === "reset") {
      return "We could not send the reset email right now. Please try again in a moment.";
    }
    return "We could not reach Sage right now. Please try again in a moment.";
  }

  return message;
}

async function persistLegalConsent(record: LegalConsentRecord) {
  const raw = await AsyncStorage.getItem(LEGAL_CONSENT_KEY);
  let nextStore: Record<string, LegalConsentRecord> = {};
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, LegalConsentRecord>;
      if (parsed && typeof parsed === "object") nextStore = parsed;
    } catch {}
  }
  nextStore[record.email] = record;
  await AsyncStorage.setItem(LEGAL_CONSENT_KEY, JSON.stringify(nextStore));
}

async function setLocalAuthRecord(email: string, password: string, name: string) {
  await Promise.all([
    SecureStore.setItemAsync(AUTH_EMAIL_KEY, email),
    SecureStore.setItemAsync(AUTH_PASSWORD_KEY, password),
    SecureStore.setItemAsync(AUTH_NAME_KEY, name),
  ]);
}

async function getLocalAuthRecord() {
  const [email, password, name] = await Promise.all([
    SecureStore.getItemAsync(AUTH_EMAIL_KEY),
    SecureStore.getItemAsync(AUTH_PASSWORD_KEY),
    SecureStore.getItemAsync(AUTH_NAME_KEY),
  ]);
  return { email, password, name };
}

function KelpBlade({
  x,
  bladeH,
  phase,
  color,
}: {
  x: number;
  bladeH: number;
  phase: number;
  color: string;
}) {
  const bend = useSharedValue(0);

  useEffect(() => {
    const delay = phase * 600;
    const dur = 2800 + phase * 200;
    const timer = setTimeout(() => {
      bend.value = withRepeat(
        withSequence(
          withTiming(1, { duration: dur, easing: REasing.inOut(REasing.sin) }),
          withTiming(-1, { duration: dur, easing: REasing.inOut(REasing.sin) })
        ),
        -1,
        false
      );
    }, delay);
    return () => clearTimeout(timer);
  }, []);

  const animatedProps = useAnimatedProps(() => {
    const b = bend.value * 18;
    const root = SVG_H;
    const tip = SVG_H - bladeH;
    const d = `M ${x} ${root} C ${x + b} ${root - bladeH * 0.35}, ${x - b * 0.6} ${tip + bladeH * 0.3}, ${x + b * 0.4} ${tip}`;
    return { d };
  });

  return (
    <AnimatedPath
      animatedProps={animatedProps}
      stroke={color}
      strokeWidth={10}
      strokeLinecap="round"
      fill="none"
      opacity={0.6}
    />
  );
}

function KelpBackground() {
  const blades = [
    { x: 30,  bladeH: 160, phase: 0,   color: "#1a5040" },
    { x: 72,  bladeH: 210, phase: 0.6, color: "#0d4a32" },
    { x: 130, bladeH: 175, phase: 1.2, color: "#1a6050" },
    { x: 192, bladeH: 140, phase: 0.3, color: "#0a3d28" },
    { x: 255, bladeH: 195, phase: 1.8, color: "#0d4a32" },
    { x: 315, bladeH: 165, phase: 0.9, color: "#1a5040" },
    { x: 368, bladeH: 130, phase: 2.1, color: "#0a3d28" },
    { x: 418, bladeH: 180, phase: 1.5, color: "#0d4a32" },
  ];
  return (
    <View
      style={[StyleSheet.absoluteFillObject, { pointerEvents: "none" }]}
    >
      <Svg
        width="100%"
        height={SVG_H}
        style={{ position: "absolute", bottom: 0, left: 0, right: 0 }}
      >
        {blades.map((b, i) => (
          <KelpBlade key={i} x={b.x} bladeH={b.bladeH} phase={b.phase} color={b.color} />
        ))}
      </Svg>
    </View>
  );
}

function StepHeader({
  step,
  total,
  onBack,
}: {
  step: number;
  total: number;
  onBack?: () => void;
}) {
  return (
    <View style={s.stepHeader}>
      {onBack ? (
        <TouchableOpacity onPress={onBack} style={s.backBtn}>
          <Feather name="chevron-left" size={22} color={MUTED} />
        </TouchableOpacity>
      ) : (
        <View style={s.backBtn} />
      )}
      <View style={s.progressTrack}>
        {Array.from({ length: total }).map((_, i) => (
          <View
            key={i}
            style={[s.progressDot, i < step && s.progressDotActive]}
          />
        ))}
      </View>
      <View style={s.backBtn} />
    </View>
  );
}

function PrimaryBtn({
  label,
  onPress,
  disabled,
  loading,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      style={[s.primaryBtn, disabled && s.primaryBtnDisabled]}
    >
      {loading ? (
        <Text style={s.primaryBtnText}>…</Text>
      ) : (
        <Text style={s.primaryBtnText}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

function CheckRow({
  checked,
  onToggle,
  children,
}: {
  checked: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <TouchableOpacity onPress={onToggle} style={s.checkRow} activeOpacity={0.7}>
      <View style={[s.checkbox, checked && s.checkboxChecked]}>
        {checked && <Feather name="check" size={12} color={BG} />}
      </View>
      <View style={s.checkContent}>
        {typeof children === "string" ? <Text style={s.checkText}>{children}</Text> : children}
      </View>
    </TouchableOpacity>
  );
}



function Step1() {
  const store = useOnboardingStore();
  const insets = useSafeAreaInsets();
  const fade = useRef(new Animated.Value(0)).current;

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [agreedToLegal, setAgreedToLegal] = useState(false);

  // OTP step
  const [otpStep, setOtpStep] = useState(false);
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [otpDevHint, setOtpDevHint] = useState(""); // kept for UI compat
  const [otpError, setOtpError] = useState("");
  const [otpNotice, setOtpNotice] = useState("");
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpResending, setOtpResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const otpRefs = useRef<Array<TextInput | null>>([null, null, null, null, null, null]);
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingAuth = useRef<PendingAuthState | null>(null);

  // Forgot Password sub-screen
  const [screen, setScreen] = useState<"auth" | "forgotPassword">("auth");
  const [fpEmail, setFpEmail] = useState("");
  const [fpError, setFpError] = useState("");
  const [fpLoading, setFpLoading] = useState(false);
  const [fpSent, setFpSent] = useState(false);

  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 900, useNativeDriver: true }).start();
  }, []);

  useEffect(() => {
    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, []);

  function isValidEmail(e: string) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
  }

  function normalizeEmail(value: string) {
    return value.trim().toLowerCase();
  }

  function createLocalOtpCode() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  function buildLegalConsent(emailAddress: string): LegalConsentRecord {
    return {
      email: emailAddress,
      agreedAt: new Date().toISOString(),
      termsVersion: LEGAL_DOCUMENTS.terms.updatedAt,
      privacyVersion: LEGAL_DOCUMENTS.privacy.updatedAt,
    };
  }

  function openLegalDocument(slug: LegalDocumentSlug) {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.push(`/legal/${slug}` as never);
    } catch {
      Alert.alert("Could not open that page", "Please try again in a moment.");
    }
  }

  function startCooldown(seconds = 60) {
    setResendCooldown(seconds);
    if (cooldownRef.current) clearInterval(cooldownRef.current);
    cooldownRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) { clearInterval(cooldownRef.current!); return 0; }
        return prev - 1;
      });
    }, 1000);
  }

  // Route verification through Supabase so sign-in and sign-up share one email-code flow
  function openOtpStep(nextPending: PendingAuthState, devCode = "", notice?: string) {
    pendingAuth.current = devCode ? { ...nextPending, localCode: devCode } : nextPending;
    setOtpDigits(["", "", "", "", "", ""]);
    setOtpError("");
    setOtpDevHint(devCode);
    setOtpNotice(
      notice ??
        (nextPending.verifyType === "signup"
          ? `Use the latest 6-digit verification code for ${nextPending.email}.`
          : `Enter the fresh sign-in code sent to ${nextPending.email}.`)
    );
    setOtpStep(true);
    startCooldown();
    store.setAuthSent(true);
  }

  async function sendSupabaseOtp(emailAddress: string) {
    const { error } = await retryAuthOnce(() =>
      withTimeout(
        supabase.auth.signInWithOtp({
          email: emailAddress,
          options: { shouldCreateUser: false },
        }),
        15_000,
        "Sending the code is taking longer than usual. Please try again."
      )
    );
    if (error) throw new Error(error.message);
  }

  async function startOtpChallenge(nextPending: PendingAuthState) {
    if (!supabaseConfigured) {
      openOtpStep(nextPending, createLocalOtpCode());
      return;
    }

    if (nextPending.resendStrategy === "signup") {
      const { error } = await retryAuthOnce(() =>
        withTimeout(
          supabase.auth.resend({
            type: "signup",
            email: nextPending.email,
          }),
          15_000,
          "Sending the code is taking longer than usual. Please try again."
        )
      );
      if (error) throw new Error(error.message);
      openOtpStep(nextPending);
      return;
    }

    await sendSupabaseOtp(nextPending.email);
    openOtpStep(nextPending);
  }

  async function handleSubmit() {
    setError("");
    if (mode === "signup") {
      if (!name.trim()) { setError("Please enter your name."); return; }
      if (!isValidEmail(email)) { setError("Please enter a valid email address."); return; }
      if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
      if (!agreedToLegal) { setError("Please agree to the Terms of Service and Privacy Policy to continue."); return; }
      setLoading(true);
      try {
        const addr = normalizeEmail(email);
        const trimmedName = name.trim();
        const rateLimit = await consumeRateLimit("signup", addr);
        if (!rateLimit.allowed) {
          throw new Error(`Too many attempts. Please wait ${formatRetryDelay(rateLimit.retryAfterMs)} before trying again.`);
        }
        const legalConsent = buildLegalConsent(addr);
        if (supabaseConfigured) {
          const { data, error: signUpError } = await withTimeout(
            supabase.auth.signUp({
              email: addr,
              password,
              options: {
                data: {
                  name: trimmedName,
                  legalConsentAt: legalConsent.agreedAt,
                  legalTermsVersion: legalConsent.termsVersion,
                  legalPrivacyVersion: legalConsent.privacyVersion,
                },
              },
            }),
            20_000,
            "Creating your account is taking longer than usual. Please try again."
          );
          if (signUpError) {
            console.error("[Sage Auth] signUp error:", {
              message: signUpError.message,
              status: signUpError.status,
              name: signUpError.name,
            });
            throw new Error(signUpError.message);
          }
          if (!data.user) {
            throw new Error("We couldn't create your account. Please try again.");
          }
          if ((data.user.identities ?? []).length === 0) {
            throw new Error("An account with this email already exists. Please sign in instead.");
          }
          await supabase.auth.signOut().catch(() => {});
        } else {
          await setLocalAuthRecord(addr, password, trimmedName);
          await AsyncStorage.setItem("sage_profile", JSON.stringify({ name: trimmedName, photoUri: null }));
        }
        // Send OTP directly via Resend (through API server) — bypasses Supabase email
        const nextPending: PendingAuthState = {
          mode: "signup",
          email: addr,
          password,
          name: trimmedName,
          resendStrategy: "signup",
          verifyType: "signup",
          legalConsent,
        };

        openOtpStep(nextPending, "", `Enter the 6-digit code we emailed to ${addr}.`);
      } catch (e) {
        setError(mapAuthError((e as Error).message, "signup"));
      } finally {
        setLoading(false);
      }
    } else {
      if (!email.trim()) { setError("Please enter your email address."); return; }
      if (!password) { setError("Please enter your password."); return; }
      setLoading(true);
      try {
        const addr = normalizeEmail(email);
        const rateLimit = await peekRateLimit("signin", addr);
        if (!rateLimit.allowed) {
          throw new Error(`Too many attempts. Please wait ${formatRetryDelay(rateLimit.retryAfterMs)} before trying again.`);
        }
        if (supabaseConfigured) {
          const { error: signInError } = await withTimeout(
            supabase.auth.signInWithPassword({ email: addr, password }),
            15_000,
            "Signing you in is taking longer than usual. Please try again."
          );
          if (signInError) {
            if (signInError.message.toLowerCase().includes("email not confirmed")) {
              await resetRateLimit("signin", addr).catch(() => {});
              await startOtpChallenge({
                mode: "signin",
                email: addr,
                password,
                name: "",
                resendStrategy: "signup",
                verifyType: "signup",
              });
              return;
            }
            await consumeRateLimit("signin", addr);
            throw new Error("Incorrect email or password.");
          }
          await resetRateLimit("signin", addr).catch(() => {});
          await supabase.auth.signOut().catch(() => {});
          await startOtpChallenge({
            mode: "signin",
            email: addr,
            password,
            name: "",
            resendStrategy: "otp",
            verifyType: "email",
          });
        } else {
          const { email: storedEmail, password: storedPassword, name: storedName } = await getLocalAuthRecord();
          if (!storedEmail) { setError("No account found. Please create one first."); setMode("signup"); return; }
          if (addr !== storedEmail || password !== storedPassword) {
            await consumeRateLimit("signin", addr);
            setError("Incorrect email or password.");
            return;
          }
          await resetRateLimit("signin", addr).catch(() => {});
          await startOtpChallenge({
            mode: "signin",
            email: storedEmail,
            password,
            name: storedName ?? "",
            resendStrategy: "otp",
            verifyType: "email",
          });
        }
      } catch (e) {
        setError(mapAuthError((e as Error).message, "signin"));
      } finally {
        setLoading(false);
      }
    }
  }

  async function handleVerifyOtp() {
    const pending = pendingAuth.current;
    if (!pending) {
      setOtpError("Start again and request a new code.");
      return;
    }
    const entered = otpDigits.join("");
    if (entered.length < 6) { setOtpError("Please enter all 6 digits."); return; }
    setOtpVerifying(true);
    setOtpError("");
    let verifiedUserId = "";
    const rateLimit = await consumeRateLimit("verify", pending.email, 8, 5 * 60_000);
    if (!rateLimit.allowed) {
      setOtpVerifying(false);
      setOtpError(`Too many attempts. Please wait ${formatRetryDelay(rateLimit.retryAfterMs)} before trying again.`);
      return;
    }
    try {
      // Verify the code through Supabase, or locally in dev fallback mode
      if (!supabaseConfigured && entered !== pending.localCode) {
        setOtpError("Incorrect code. Please try again.");
        return;
      }
      if (supabaseConfigured) {
        // OTP confirmed — now create a real Supabase session with stored credentials
        const { data, error: verifyError } = await withTimeout(
          supabase.auth.verifyOtp({
            email: pending.email,
            token: entered,
            type: pending.verifyType,
          }),
          15_000,
          "Verifying your code is taking longer than usual. Please try again."
        );
        if (verifyError) {
          console.error("[Sage Auth] verifyOtp error:", verifyError.message);
          setOtpError(mapAuthError(verifyError.message, "verify"));
          return;
        }
        verifiedUserId = data.user?.id ?? "";
        store.setEmail(pending.email);
        store.setUserId(verifiedUserId || "user_" + Date.now());
      } else {
        verifiedUserId = `local:${pending.email}`;
        store.setEmail(pending.email);
        store.setUserId("user_" + Date.now());
      }
      if (pending.legalConsent) {
        await persistLegalConsent(pending.legalConsent).catch(() => {});
      }
      void syncOwnerUserSummary({
        source: pending.mode === "signup" ? "auth_signup" : "auth_signin",
        email: pending.email,
        userId: verifiedUserId,
        profileName: pending.name,
        legalConsent: pending.legalConsent,
      }).catch(() => {});
      pendingAuth.current = null;
      store.setAuthSent(false);
      store.nextStep();
    } catch (e) {
      setOtpError(mapAuthError((e as Error).message || "Could not verify code. Check your connection and try again.", "verify"));
    } finally {
      setOtpVerifying(false);
    }
  }

  async function handleResendOtp() {
    if (resendCooldown > 0 || otpResending) return;
    const pending = pendingAuth.current;
    if (!pending) {
      setOtpError("Start again and request a new code.");
      return;
    }
    setOtpDigits(["", "", "", "", "", ""]);
    setOtpError("");
    setOtpDevHint("");
    setOtpResending(true);
    try {
      const rateLimit = await consumeRateLimit("resend", `${pending.email}:${pending.verifyType}`);
      if (!rateLimit.allowed) {
        throw new Error(`Too many attempts. Please wait ${formatRetryDelay(rateLimit.retryAfterMs)} before trying again.`);
      }
      await startOtpChallenge({ ...pending, localCode: undefined });
    } catch (e) {
      setOtpError(mapAuthError((e as Error).message, "resend"));
    } finally {
      setOtpResending(false);
    }
  }

  async function handleForgotPassword() {
    if (!isValidEmail(fpEmail)) {
      setFpError("Please enter a valid email address.");
      return;
    }
    setFpLoading(true);
    setFpError("");
    try {
      if (!supabaseConfigured) {
        throw new Error("Password reset email is not configured yet.");
      }
      const addr = normalizeEmail(fpEmail);
      const rateLimit = await consumeRateLimit("reset", addr);
      if (!rateLimit.allowed) {
        throw new Error(`Too many attempts. Please wait ${formatRetryDelay(rateLimit.retryAfterMs)} before trying again.`);
      }
      const { error } = await withTimeout(
        supabase.auth.resetPasswordForEmail(addr),
        15_000,
        "Sending the reset email is taking longer than usual. Please try again."
      );
      if (error) throw new Error(error.message);
      setFpSent(true);
    } catch (e) {
      setFpError(mapAuthError((e as Error).message, "reset"));
    } finally {
      setFpLoading(false);
    }
  }

  function handleOtpDigit(index: number, value: string) {
    const digit = value.replace(/[^0-9]/g, "").slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    setOtpError("");
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  }

  function handleOtpBackspace(index: number) {
    if (otpDigits[index] === "" && index > 0) {
      const next = [...otpDigits];
      next[index - 1] = "";
      setOtpDigits(next);
      otpRefs.current[index - 1]?.focus();
    }
  }

  async function handleGuest() {
    if (supabaseConfigured) {
      try {
        const { data } = await supabase.auth.signInAnonymously();
        store.setUserId(data.user?.id ?? newGuestId());
      } catch {
        store.setUserId(newGuestId());
      }
    } else {
      store.setUserId(newGuestId());
    }
    store.nextStep();
  }

  const isSignUp = mode === "signup";

  // ── Forgot Password sub-screen ───────────────────────────────────────────
  if (screen === "forgotPassword") {
    return (
      <View style={{ flex: 1 }}>
        <KelpBackground />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <Animated.View style={[s.authScreen, { paddingTop: 4, paddingBottom: 8, opacity: fade }]}>
            {/* Back arrow */}
            <TouchableOpacity
              onPress={() => setScreen("auth")}
              style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4, alignSelf: "flex-start" }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Feather name="arrow-left" size={20} color={MUTED} />
            </TouchableOpacity>

            <View style={s.logoArea}>
              <LinearGradient colors={["#1aba8f40", "#14d4a420"]} style={s.logoCircle}>
                <Image source={require("@/assets/images/sage-logo.png")} style={{ width: 60, height: 60 }} resizeMode="contain" />
              </LinearGradient>
              <Text style={s.appName}>sage</Text>
              <Text style={s.appTagline}>Your wellness companion</Text>
            </View>

            <View style={s.authCardWrap}>
              <View style={s.authCard}>
                {fpSent ? (
                  /* ── Success state ── */
                  <>
                    <View style={{ alignItems: "center", gap: 10 }}>
                      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: "#0d3a2a", borderWidth: 1.5, borderColor: ACCENT, alignItems: "center", justifyContent: "center" }}>
                        <Feather name="check" size={28} color={ACCENT} />
                      </View>
                      <Text style={s.authCardTitle}>Check Your Email</Text>
                      <Text style={[s.authCardSub, { textAlign: "center" }]}>
                        A password reset link has been sent to{"\n"}
                        <Text style={{ fontFamily: "Inter_600SemiBold", color: TEXT }}>{fpEmail.trim().toLowerCase()}</Text>
                        {"\n"}Please check your inbox.
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setScreen("auth")} style={s.authToggleBtn}>
                      <Text style={s.authToggleTxt}>
                        <Text style={s.authToggleLink}>Back to Sign In</Text>
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  /* ── Request form ── */
                  <>
                    <Text style={s.authCardTitle}>Forgot Password?</Text>
                    <Text style={s.authCardSub}>
                      Enter your email address and we'll send you a reset link.
                    </Text>

                    <View style={s.authInputWrap}>
                      <Feather name="at-sign" size={16} color={MUTED} style={s.authInputIcon} />
                      <TextInput
                        style={s.authInput}
                        placeholder="Email address"
                        placeholderTextColor={MUTED}
                        value={fpEmail}
                        onChangeText={(t) => { setFpEmail(t); setFpError(""); }}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoFocus
                      />
                    </View>

                    {fpError ? <Text style={s.authError}>{fpError}</Text> : null}

                    <TouchableOpacity
                      style={[s.authSubmitBtn, fpLoading && s.primaryBtnDisabled]}
                      onPress={handleForgotPassword}
                      disabled={fpLoading}
                      activeOpacity={0.85}
                    >
                      <Text style={s.authSubmitTxt}>{fpLoading ? "Please wait…" : "SEND RESET LINK"}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity onPress={() => setScreen("auth")} style={s.authToggleBtn}>
                      <Text style={s.authToggleTxt}>
                        {"Remembered it? "}
                        <Text style={s.authToggleLink}>Sign In</Text>
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>

            <View style={s.authFooter} />
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    );
  }

  // ── OTP verification screen ──────────────────────────────────────────────
  if (otpStep) {
    const maskedEmail = email.trim().replace(/(.{2})(.*)(@.*)/, (_, a, b, c) => a + b.replace(/./g, "•") + c);
    return (
      <View style={{ flex: 1 }}>
        <KelpBackground />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <Animated.View style={[s.authScreen, { paddingTop: 4, paddingBottom: 8, opacity: fade }]}>
            <View style={s.authCardWrap}>
              <View style={s.logoArea}>
                <LinearGradient colors={["#1aba8f40", "#14d4a420"]} style={s.logoCircle}>
                  <Image source={require("@/assets/images/sage-logo.png")} style={{ width: 60, height: 60 }} resizeMode="contain" />
                </LinearGradient>
                <Text style={s.appName}>sage</Text>
                <Text style={s.appTagline}>Your wellness companion</Text>
              </View>
              <View style={s.authCard}>
                <View style={{ alignItems: "center", gap: 6 }}>
                  <Text style={[s.authCardTitle, { textAlign: "center" }]}>Check your email</Text>
                  <Text style={[s.authCardSub, { textAlign: "center" }]}>
                    {otpNotice || "We sent a 6-digit code to"}
                    {otpNotice ? "" : "\n"}
                    {!otpNotice ? <Text style={{ fontFamily: "Inter_600SemiBold" }}>{maskedEmail}</Text> : null}
                  </Text>
                </View>

                {/* 6 digit boxes */}
                <View style={s.otpRow}>
                  {otpDigits.map((digit, i) => (
                    <TextInput
                      key={i}
                      ref={(r) => { otpRefs.current[i] = r; }}
                      style={[
                        s.otpBox,
                        {
                          borderColor: digit ? "#1aba8f" : "#ffffff22",
                          color: "#fff",
                          backgroundColor: "#ffffff0d",
                        },
                      ]}
                      value={digit}
                      onChangeText={(v) => handleOtpDigit(i, v)}
                      onKeyPress={({ nativeEvent }) => {
                        if (nativeEvent.key === "Backspace") handleOtpBackspace(i);
                      }}
                      keyboardType="number-pad"
                      maxLength={1}
                      textAlign="center"
                      selectionColor="#1aba8f"
                      returnKeyType="done"
                      autoFocus={i === 0}
                    />
                  ))}
                </View>

                {/* Dev-mode hint: only shows when server has no email service */}
                {otpDevHint ? (
                  <View style={{ backgroundColor: "#1aba8f22", borderRadius: 10, padding: 10, alignItems: "center" }}>
                    <Text style={{ color: "#1aba8f", fontFamily: "Inter_500Medium", fontSize: 12 }}>
                      Dev mode — no email service configured
                    </Text>
                    <Text style={{ color: "#fff", fontFamily: "Inter_700Bold", fontSize: 20, letterSpacing: 8, marginTop: 2 }}>
                      {otpDevHint}
                    </Text>
                  </View>
                ) : null}

                {otpError ? <Text style={s.authError}>{otpError}</Text> : null}

                <TouchableOpacity
                  style={[s.authSubmitBtn, otpVerifying && s.primaryBtnDisabled]}
                  onPress={handleVerifyOtp}
                  disabled={otpVerifying}
                  activeOpacity={0.85}
                >
                  <Text style={s.authSubmitTxt}>{otpVerifying ? "Verifying..." : "Verify Code"}</Text>
                </TouchableOpacity>

                <View style={{ alignItems: "center", gap: 4 }}>
                  <Text style={[s.authToggleTxt, { textAlign: "center" }]}>Didn't receive it?</Text>
                  <TouchableOpacity
                    onPress={handleResendOtp}
                    disabled={resendCooldown > 0 || otpResending}
                    activeOpacity={0.7}
                  >
                    <Text style={[s.authToggleLink, (resendCooldown > 0 || otpResending) && { opacity: 0.4 }]}>
                      {otpResending ? "Sending..." : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            <View style={s.authFooter}>
              <TouchableOpacity onPress={() => { pendingAuth.current = null; store.setAuthSent(false); setOtpStep(false); setOtpDigits(["","","","","",""]); setOtpError(""); setOtpDevHint(""); setOtpNotice(""); }}>
                <Text style={[s.guestText, { fontSize: 13 }]}>← Back to sign in</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <KelpBackground />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Animated.View
          style={[
            s.authScreen,
            { paddingTop: 4, paddingBottom: 8, opacity: fade },
          ]}
        >
          {/* Logo + Card centred together in the available space */}
          <View style={s.authCardWrap}>
            <View style={s.logoArea}>
              <LinearGradient colors={["#1aba8f40", "#14d4a420"]} style={s.logoCircle}>
                <Image
                  source={require("@/assets/images/sage-logo.png")}
                  style={{ width: 60, height: 60 }}
                  resizeMode="contain"
                />
              </LinearGradient>
              <Text style={s.appName}>sage</Text>
              <Text style={s.appTagline}>Your wellness companion</Text>
            </View>
            <View style={s.authCard}>
              <Text style={s.authCardTitle}>
                {isSignUp ? "Create your account" : "Welcome back"}
              </Text>
              <Text style={s.authCardSub}>
                {isSignUp ? "Set up your private space." : "Sign in to your sanctuary."}
              </Text>

              {isSignUp && (
                <View style={s.authInputWrap}>
                  <Feather name="user" size={16} color={MUTED} style={s.authInputIcon} />
                  <TextInput
                    style={s.authInput}
                    placeholder="Your name"
                    placeholderTextColor={MUTED}
                    value={name}
                    onChangeText={(t) => { setName(t); setError(""); }}
                    autoCapitalize="words"
                    autoCorrect={false}
                  />
                </View>
              )}

              <View style={s.authInputWrap}>
                <Feather name="mail" size={16} color={MUTED} style={s.authInputIcon} />
                <TextInput
                  style={s.authInput}
                  placeholder="Email address"
                  placeholderTextColor={MUTED}
                  value={email}
                  onChangeText={(t) => { setEmail(t); setError(""); }}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <View style={s.authInputWrap}>
                <Feather name="lock" size={16} color={MUTED} style={s.authInputIcon} />
                <TextInput
                  style={[s.authInput, { flex: 1 }]}
                  placeholder={isSignUp ? "Password (min 6 chars)" : "Password"}
                  placeholderTextColor={MUTED}
                  value={password}
                  onChangeText={(t) => { setPassword(t); setError(""); }}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((v) => !v)}
                  style={s.authEye}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Feather name={showPassword ? "eye-off" : "eye"} size={16} color={MUTED} />
                </TouchableOpacity>
              </View>

              {isSignUp && (
                <View style={s.legalAgreementWrap}>
                  <TouchableOpacity
                    activeOpacity={0.82}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: agreedToLegal }}
                    style={[s.authLegalRow, agreedToLegal && s.authLegalRowSelected]}
                    onPress={() => {
                      setAgreedToLegal((value) => !value);
                      setError("");
                    }}
                  >
                    <View style={[s.checkbox, s.authLegalCheckbox, agreedToLegal && s.checkboxChecked]}>
                      {agreedToLegal && <Feather name="check" size={12} color={BG} />}
                    </View>
                    <View style={s.authLegalCopy}>
                      <Text style={s.authLegalText}>
                        I agree to the{" "}
                        <Text accessibilityRole="link" onPress={() => openLegalDocument("terms")} style={s.inlineLegalLink}>
                          Terms of Service
                        </Text>{" "}
                        and{" "}
                        <Text accessibilityRole="link" onPress={() => openLegalDocument("privacy")} style={s.inlineLegalLink}>
                          Privacy Policy
                        </Text>
                      </Text>
                    </View>
                  </TouchableOpacity>
                  {!agreedToLegal ? <Text style={s.legalAgreementHint}>Required before you can sign up.</Text> : null}
                </View>
              )}

              {!isSignUp && (
                <TouchableOpacity
                  onPress={() => { setScreen("forgotPassword"); setFpEmail(email); setFpError(""); setFpSent(false); }}
                  style={{ alignSelf: "flex-end", marginTop: -4 }}
                  hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
                >
                  <Text style={[s.authToggleLink, { fontSize: 12 }]}>Forgot Password?</Text>
                </TouchableOpacity>
              )}

              {error ? <Text style={s.authError}>{error}</Text> : null}

              <TouchableOpacity
                style={[s.authSubmitBtn, (loading || (isSignUp && !agreedToLegal)) && s.primaryBtnDisabled]}
                onPress={handleSubmit}
                disabled={loading || (isSignUp && !agreedToLegal)}
                activeOpacity={0.85}
              >
                <Text style={s.authSubmitTxt}>
                  {loading ? "Please wait..." : isSignUp ? "Sign Up" : "Sign In"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => { setMode(isSignUp ? "signin" : "signup"); setError(""); }}
                style={s.authToggleBtn}
              >
                <Text style={s.authToggleTxt}>
                  {isSignUp ? "Already have an account? " : "New to Sage? "}
                  <Text style={s.authToggleLink}>
                    {isSignUp ? "Sign In" : "Sign Up"}
                  </Text>
                </Text>
              </TouchableOpacity>
            </View>

            <View style={[s.authFooter, { marginTop: 12 }]}>
              <TouchableOpacity onPress={handleGuest} style={s.guestBtn}>
                <Text style={s.guestText}>Continue as Guest</Text>
              </TouchableOpacity>
              <View style={s.authFooterLegalWrap}>
                <Text style={s.legalText}>By continuing, you agree to our </Text>
                <TouchableOpacity
                  accessibilityRole="link"
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  onPress={() => openLegalDocument("terms")}
                >
                  <Text style={s.legalLink}>Terms of Service</Text>
                </TouchableOpacity>
                <Text style={s.legalText}> and </Text>
                <TouchableOpacity
                  accessibilityRole="link"
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  onPress={() => openLegalDocument("privacy")}
                >
                  <Text style={s.legalLink}>Privacy Policy</Text>
                </TouchableOpacity>
                <Text style={s.legalText}>.</Text>
              </View>
              <Text style={s.legalCaption}>Must be 18+ to use Sage.</Text>
            </View>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const VALUES = [
  { id: "overwhelm", emoji: "🌊", label: "Navigating overwhelm" },
  { id: "emotions", emoji: "🌱", label: "Processing emotions" },
  { id: "anchors", emoji: "⚓", label: "Building mental anchors" },
  { id: "calm", emoji: "🌙", label: "Finding calm" },
];

function Step2() {
  const store = useOnboardingStore();
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, []);

  return (
    <Animated.View style={[s.stepContent, { opacity: fade }]}>
      <Text style={s.stepTitle}>What brings you{"\n"}to the water today?</Text>
      <Text style={s.stepSubtitle}>Select all that resonate with you.</Text>

      <View style={s.valuesGrid}>
        {VALUES.map((v) => {
          const selected = store.selectedValues.includes(v.id);
          return (
            <TouchableOpacity
              key={v.id}
              style={[s.valueTile, selected && s.valueTileSelected]}
              onPress={() => {
                Haptics.selectionAsync();
                store.toggleValue(v.id);
              }}
              activeOpacity={0.8}
            >
              <Text style={s.valueEmoji}>{v.emoji}</Text>
              <Text style={[s.valueLabel, selected && s.valueLabelSelected]}>
                {v.label}
              </Text>
              {selected && (
                <View style={s.valueTileCheck}>
                  <Feather name="check" size={12} color={BG} />
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <PrimaryBtn
        label="Continue"
        onPress={store.nextStep}
        disabled={store.selectedValues.length === 0}
      />
    </Animated.View>
  );
}



const HABITS = [
  { id: "wake-up", label: "Wake up" },
  { id: "coffee", label: "Make coffee / tea" },
  { id: "commute", label: "Start my commute" },
] as const;

const DND_START_OPTIONS = [
  "18:00", "18:30", "19:00", "19:30", "20:00", "20:30",
  "21:00", "21:30", "22:00", "22:30", "23:00", "23:30",
];
const DND_END_OPTIONS = [
  "04:00", "04:30", "05:00", "05:30", "06:00", "06:30",
  "07:00", "07:30", "08:00", "08:30", "09:00", "09:30",
];

function Step3() {
  const store = useOnboardingStore();
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, []);

  return (
    <Animated.View style={[s.stepContent, { opacity: fade }]}>
      <Text style={s.stepTitle}>Anchor your practice</Text>
      <Text style={s.stepSubtitle}>
        Wellness is a daily practice. Link your check-in to an existing habit.
      </Text>

      <Text style={s.sectionLabel}>
        I'll do my morning check-in right after I…
      </Text>
      <View style={s.habitRow}>
        {HABITS.map((h) => (
          <TouchableOpacity
            key={h.id}
            style={[
              s.habitChip,
              store.habitAnchor === h.id && s.habitChipSelected,
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              store.setHabitAnchor(h.id);
            }}
            activeOpacity={0.8}
          >
            <Text
              style={[
                s.habitChipText,
                store.habitAnchor === h.id && s.habitChipTextSelected,
              ]}
            >
              {h.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={s.sectionLabel}>
        Pause notifications so you can rest…
      </Text>

      <View style={s.timeRow}>
        <View style={s.timeGroup}>
          <Text style={s.timeLabel}>From</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.timeScroll}
          >
            {DND_START_OPTIONS.map((t) => (
              <TouchableOpacity
                key={t}
                style={[
                  s.timeChip,
                  store.dndStart === t && s.timeChipSelected,
                ]}
                onPress={() => store.setDndStart(t)}
              >
                <Text
                  style={[
                    s.timeChipText,
                    store.dndStart === t && s.timeChipTextSelected,
                  ]}
                >
                  {t}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <View style={s.timeGroup}>
          <Text style={s.timeLabel}>Until</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.timeScroll}
          >
            {DND_END_OPTIONS.map((t) => (
              <TouchableOpacity
                key={t}
                style={[
                  s.timeChip,
                  store.dndEnd === t && s.timeChipSelected,
                ]}
                onPress={() => store.setDndEnd(t)}
              >
                <Text
                  style={[
                    s.timeChipText,
                    store.dndEnd === t && s.timeChipTextSelected,
                  ]}
                >
                  {t}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </View>

      <PrimaryBtn
        label="Continue"
        onPress={store.nextStep}
        disabled={!store.habitAnchor}
      />
    </Animated.View>
  );
}

const VOICES = [
  { id: "gentle", emoji: "🌿", label: "Gentle & Nurturing", desc: "Warm, compassionate guidance" },
  { id: "direct", emoji: "🧭", label: "Direct & Problem-Solving", desc: "Clear, action-oriented support" },
  { id: "philosophical", emoji: "🌌", label: "Philosophical", desc: "Reflective, exploratory depth" },
] as const;

function Step4() {
  const store = useOnboardingStore();
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, []);

  return (
    <Animated.View style={[s.stepContent, s.voiceStepContent, { opacity: fade }]}>
      <View style={s.voiceStepLayout}>
        <View style={s.voiceStepIntro}>
          <Text style={s.voiceStepTitle}>Meet Sage</Text>
          <Text style={s.voiceStepSubtitle}>
            Choose Sage&apos;s tone, memory setting, and confirm the support boundary.
          </Text>
        </View>

        <View style={s.voiceStepBody}>
          <View style={s.voiceListCompact}>
            {VOICES.map((v) => {
              const selected = store.sageVoice === v.id;
              return (
                <TouchableOpacity
                  key={v.id}
                  style={[s.voiceCard, s.voiceCardCompact, selected && s.voiceCardSelected]}
                  onPress={() => {
                    Haptics.selectionAsync();
                    store.setSageVoice(v.id);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={s.voiceEmojiCompact}>{v.emoji}</Text>
                  <View style={s.voiceCopy}>
                    <Text style={[s.voiceLabel, s.voiceLabelCompact, selected && s.voiceLabelSelected]}>
                      {v.label}
                    </Text>
                    <Text style={s.voiceDescCompact}>{v.desc}</Text>
                  </View>
                  {selected ? (
                    <View style={s.voiceCheck}>
                      <Feather name="check" size={12} color={BG} />
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={[s.memoryRow, s.memoryRowCompact]}>
            <View style={{ flex: 1 }}>
              <Text style={s.memoryLabel}>Encrypted Memory</Text>
              <Text style={s.memoryDescCompact}>
                Retain context across sessions using locally encrypted vectors.
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => store.setMemoryOptIn(!store.memoryOptIn)}
              style={[s.toggle, store.memoryOptIn && s.toggleOn]}
              activeOpacity={0.8}
            >
              <View
                style={[
                  s.toggleThumb,
                  store.memoryOptIn && s.toggleThumbOn,
                ]}
              />
            </TouchableOpacity>
          </View>

          <View style={s.clinicalCardCompact}>
            <View style={s.clinicalCardHeader}>
              <Feather name="alert-circle" size={16} color={MUTED} />
              <Text style={s.clinicalCardTitle}>Not medical or crisis care</Text>
            </View>
            <Text style={s.clinicalTextCompact}>
              Sage does not provide medical advice, diagnosis, treatment, therapy,
              or crisis support.
            </Text>
          </View>

          <CheckRow
            checked={store.agreedToClinicalDisclaimer}
            onToggle={() =>
              store.setAgreedToClinicalDisclaimer(
                !store.agreedToClinicalDisclaimer
              )
            }
          >
            <Text style={s.clinicalCheckText}>
              I understand Sage is not medical advice,{"\n"}
              treatment, therapy, or crisis support.
            </Text>
          </CheckRow>
        </View>

        <View style={s.voiceStepFooter}>
          <PrimaryBtn
            label="Continue"
            onPress={store.nextStep}
            disabled={!store.agreedToClinicalDisclaimer}
          />
        </View>
      </View>
    </Animated.View>
  );
}

type BreathPhase = "inhale" | "hold" | "exhale" | "done";

function Step5() {
  const store = useOnboardingStore();
  const { themeId, setThemeId } = useTheme();
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, []);

  return (
    <Animated.View style={[s.stepContent, { opacity: fade }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 18 }}>
        <View>
          <Text style={s.stepTitle}>Choose your sanctuary</Text>
          <Text style={[s.stepSubtitle, { marginTop: 6 }]}>
            Pick a colour palette that feels right for you. You can change it
            anytime in Settings.
          </Text>
        </View>

        <View style={s.valuesGrid}>
          {THEMES.map((t) => {
            const selected = themeId === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                style={[s.themeCard, selected && s.themeCardSelected]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setThemeId(t.id);
                }}
                activeOpacity={0.85}
              >
                <View style={[s.themeColorBar, { backgroundColor: t.tokens.primary }]}>
                  <Text style={s.themeCardEmoji}>{t.emoji}</Text>
                </View>
                <View style={[s.themeCardBottom, { backgroundColor: t.tokens.card }]}>
                  <Text style={[s.themeCardName, { color: t.tokens.text }]}
                    numberOfLines={1}
                  >
                    {t.name}
                  </Text>
                  {selected && (
                    <View style={[s.themeCheck, { backgroundColor: t.tokens.primary }]}>
                      <Feather name="check" size={11} color={t.tokens.background} />
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <PrimaryBtn label="Continue" onPress={store.nextStep} />
        <View style={{ height: 16 }} />
      </ScrollView>
    </Animated.View>
  );
}

function Step6({ onComplete }: { onComplete: () => void }) {
  const store = useOnboardingStore();
  const [phase, setPhase] = useState<BreathPhase>("inhale");
  const [countdown, setCountdown] = useState(4);
  const scale = useRef(new Animated.Value(0.38)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const audioRef = useRef<{ stop: () => void } | null>(null);

  const phaseLabel: Record<BreathPhase, string> = {
    inhale: "Inhale…",
    hold: "Hold…",
    exhale: "Exhale…",
    done: "Beautiful.",
  };

  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 1200, useNativeDriver: true }).start();
    audioRef.current = startOceanAudio();

    Animated.sequence([
      Animated.timing(scale, {
        toValue: 1,
        duration: 4000,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: 7000,
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 0.38,
        duration: 8000,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(async () => {
      setPhase("done");
      audioRef.current?.stop();
      await new Promise((r) => setTimeout(r, 1600));
      // Fade to black before handing off so there's no white flash
      await new Promise<void>((resolve) =>
        Animated.timing(fade, {
          toValue: 0,
          duration: 700,
          useNativeDriver: true,
        }).start(() => resolve())
      );
      await store.complete(onComplete);
    });

    Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 2000, useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0.5, duration: 2000, useNativeDriver: true }),
      ])
    ).start();

    setPhase("inhale");
    let t = countdown;
    const iv = setInterval(() => {
      t -= 1;
      setCountdown(t);
      if (t <= 0) clearInterval(iv);
    }, 1000);

    const t1 = setTimeout(() => {
      setPhase("hold");
      setCountdown(7); // stays at 7 — no countdown during hold
    }, 4000);

    const t2 = setTimeout(() => {
      setPhase("exhale");
      setCountdown(7);
      let t = 7;
      const iv3 = setInterval(() => {
        t -= 1;
        setCountdown(t);
        if (t <= 0) clearInterval(iv3);
      }, 1000);
    }, 11000);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      audioRef.current?.stop();
    };
  }, []);

  const circleOpacity = glow.interpolate({
    inputRange: [0.5, 1],
    outputRange: [0.65, 1],
  });

  return (
    <Animated.View style={[s.breathScreen, { opacity: fade }]}>
      <LinearGradient
        colors={["#061a14", "#0a2a1a", "#061a14"]}
        style={StyleSheet.absoluteFillObject}
      />

      {/* TOP — phase label only, same visual height as bottom */}
      <View style={s.breathLabelTop}>
        <Text style={s.breathPhase}>{phaseLabel[phase]}</Text>
        {phase === "done" && (
          <Text style={s.breathSub}>Your sanctuary is ready.</Text>
        )}
      </View>

      {/* MIDDLE — circle with countdown centered inside */}
      <View style={s.breathCenter}>
        <Animated.View
          style={[
            s.breathRingOuter,
            { opacity: circleOpacity, transform: [{ scale }] },
          ]}
        >
          <LinearGradient
            colors={["#1aba8f60", "#14d4a440", "#0a2a1a00"]}
            style={s.breathGlow}
          />
        </Animated.View>

        <Animated.View
          style={[s.breathCircle, { transform: [{ scale }] }]}
        >
          <LinearGradient
            colors={["#1aba8f", "#0d8a6a"]}
            style={s.breathCircleInner}
          />
        </Animated.View>

      </View>

      {/* BOTTOM — instruction text, same visual height as top */}
      <View style={s.breathInstructArea}>
        <Text style={s.breathInstruct}>
          {phase === "inhale" && "Breathe in through your nose"}
          {phase === "hold" && "Hold gently"}
          {phase === "exhale" && "Slowly release through your mouth"}
          {phase === "done" && "One breath. One beginning."}
        </Text>
      </View>
    </Animated.View>
  );
}

function startOceanAudio(): { stop: () => void } {
  if (typeof AudioContext === "undefined" && typeof (window as any).webkitAudioContext === "undefined") {
    return { stop: () => {} };
  }
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx() as AudioContext;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 3);
    master.connect(ctx.destination);

    function makeOsc(freq: number, type: OscillatorType, detune = 0) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = 0.3;
      o.connect(g);
      g.connect(master);
      o.start();
      return o;
    }

    const o1 = makeOsc(55, "sine");
    const o2 = makeOsc(55.4, "sine", 5);
    const o3 = makeOsc(110, "sine");

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 8;
    lfo.connect(lfoGain);
    lfoGain.connect(o1.frequency);
    lfo.start();

    return {
      stop: () => {
        master.gain.linearRampToValueAtTime(0, ctx.currentTime + 2.5);
        setTimeout(() => ctx.close(), 3000);
      },
    };
  } catch {
    return { stop: () => {} };
  }
}

const STEPS = 6;

export function OnboardingFlow({ onComplete }: Props) {
  const store = useOnboardingStore();
  const insets = useSafeAreaInsets();
  const slideAnim = useRef(new Animated.Value(0)).current;
  const prevStep = useRef(store.step);

  useEffect(() => {
    if (store.step !== prevStep.current) {
      const dir = store.step > prevStep.current ? 1 : -1;
      slideAnim.setValue(dir * 40);
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      prevStep.current = store.step;
    }
  }, [store.step]);

  const isBreath = store.step === 7;

  return (
    <View
      style={[
        s.root,
        {
          paddingTop: insets.top,
          paddingBottom: isBreath ? 0 : Math.max(insets.bottom, 8),
        },
      ]}
    >
      <LinearGradient
        colors={[BG, BG2, BG]}
        style={StyleSheet.absoluteFillObject}
        locations={[0, 0.5, 1]}
      />

        {store.step < 7 && (
          <StepHeader
            step={store.step}
            total={STEPS}
            onBack={store.step > 1 ? store.prevStep : undefined}
          />
        )}

        <Animated.View
          style={[
            { flex: 1 },
            {
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {store.step === 1 && <Step1 />}
          {store.step === 2 && <Step2 />}
          {store.step === 3 && <Step3 />}
          {store.step === 4 && <Step4 />}
          {store.step === 5 && <Step5 />}
          {store.step === 6 && <Step6 onComplete={onComplete} />}
        </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  stepHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  backBtn: { width: 40, height: 40, justifyContent: "center" },
  progressTrack: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  progressDot: {
    width: 28,
    height: 4,
    borderRadius: 2,
    backgroundColor: BORDER,
  },
  progressDotActive: { backgroundColor: ACCENT },

  stepScroll: { flexGrow: 1 },
  stepContent: {
    flex: 1,
    paddingHorizontal: 28,
    paddingTop: 24,
    paddingBottom: 32,
    gap: 18,
  },

  logoArea: { alignItems: "center", gap: 8, marginBottom: 12, marginTop: 16 },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  logoEmoji: { fontSize: 36 },
  appName: {
    fontSize: 26,
    fontFamily: "Inter_600SemiBold",
    color: ACCENT2,
    letterSpacing: 6,
    textTransform: "lowercase",
  },
  appTagline: { fontSize: 13, color: MUTED, fontFamily: "Inter_400Regular" },

  stepTitle: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    color: TEXT,
    lineHeight: 34,
  },
  stepSubtitle: {
    fontSize: 15,
    color: MUTED,
    fontFamily: "Inter_400Regular",
    lineHeight: 22,
    marginTop: -6,
  },

  inputGroup: { gap: 8 },
  input: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 15,
    fontSize: 16,
    color: TEXT,
    fontFamily: "Inter_400Regular",
  },

  primaryBtn: {
    backgroundColor: ACCENT,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  primaryBtnDisabled: { opacity: 0.38 },
  primaryBtnText: {
    color: BG,
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },

  authScreen: {
    flex: 1,
    flexDirection: "column",
    paddingHorizontal: 24,
  },
  authCardWrap: {
    flex: 1,
    justifyContent: "center",
    paddingVertical: 12,
  },
  authFooter: {
    alignItems: "center",
    gap: 6,
  },
  otpRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    marginVertical: 4,
  },
  otpBox: {
    width: 44,
    height: 54,
    borderRadius: 12,
    borderWidth: 1.5,
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
  },
  authCard: {
    width: "100%",
    backgroundColor: CARD,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 24,
    gap: 12,
    alignItems: "stretch",
  },
  authCardTitle: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: TEXT,
    textAlign: "center",
  },
  authCardSub: {
    fontSize: 13,
    color: MUTED,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  authInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BG2,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 10,
  },
  authInputIcon: { flexShrink: 0 },
  authInput: {
    flex: 1,
    fontSize: 15,
    color: TEXT,
    fontFamily: "Inter_400Regular",
    padding: 0,
  },
  authEye: { padding: 2 },
  authError: {
    fontSize: 12,
    color: "#e07070",
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  authSubmitBtn: {
    backgroundColor: ACCENT,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  authSubmitTxt: {
    color: BG,
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.3,
  },
  authToggleBtn: {
    alignItems: "center",
    paddingVertical: 2,
  },
  authToggleTxt: {
    fontSize: 13,
    color: MUTED,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  authToggleLink: {
    color: ACCENT,
    fontFamily: "Inter_600SemiBold",
    textDecorationLine: "underline",
  },
  guestBtn: {
    alignItems: "center",
    paddingVertical: 8,
  },
  guestText: {
    fontSize: 13,
    color: MUTED,
    fontFamily: "Inter_400Regular",
    textDecorationLine: "underline",
  },

  legalText: {
    fontSize: 11,
    color: MUTED,
    textAlign: "center",
    fontFamily: "Inter_400Regular",
    lineHeight: 16,
  },
  authFooterLegalWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    columnGap: 0,
    rowGap: 0,
    maxWidth: 320,
  },
  legalLink: { color: ACCENT, textDecorationLine: "underline" },
  legalCaption: {
    fontSize: 11,
    color: MUTED,
    textAlign: "center",
    fontFamily: "Inter_400Regular",
    lineHeight: 16,
    marginTop: 4,
  },

  sentCard: {
    alignItems: "center",
    gap: 14,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 20,
    padding: 28,
    marginTop: 8,
  },
  sentTitle: {
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    color: TEXT,
  },
  sentBody: {
    fontSize: 15,
    color: MUTED,
    textAlign: "center",
    lineHeight: 22,
    fontFamily: "Inter_400Regular",
  },

  checkRow: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
    paddingVertical: 2,
  },
  checkContent: {
    flex: 1,
    minWidth: 0,
    paddingTop: 1,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: BORDER,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
    flexShrink: 0,
  },
  checkboxChecked: { backgroundColor: ACCENT, borderColor: ACCENT },
  checkText: {
    flex: 1,
    fontSize: 13,
    color: MUTED,
    lineHeight: 19,
    fontFamily: "Inter_400Regular",
  },
  inlineLegalLink: {
    color: ACCENT2,
    textDecorationLine: "underline",
    fontFamily: "Inter_600SemiBold",
  },
  legalAgreementWrap: {
    gap: 7,
    marginTop: 4,
  },
  authLegalRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: BG2,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  authLegalRowSelected: {
    borderColor: ACCENT,
    backgroundColor: "#0d2b22",
  },
  authLegalCheckbox: {
    marginTop: 1,
  },
  authLegalCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 4,
  },
  authLegalText: {
    fontSize: 12.5,
    color: TEXT,
    lineHeight: 18,
    fontFamily: "Inter_400Regular",
  },
  legalAgreementHint: {
    color: MUTED,
    fontSize: 12,
    lineHeight: 18,
    fontFamily: "Inter_400Regular",
    paddingLeft: 48,
  },

  valuesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  valueTile: {
    width: "47%",
    backgroundColor: CARD,
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 16,
    padding: 18,
    gap: 8,
    position: "relative",
  },
  valueTileSelected: { borderColor: ACCENT, backgroundColor: "#0f2920" },
  valueEmoji: { fontSize: 28 },
  valueLabel: {
    fontSize: 14,
    color: MUTED,
    fontFamily: "Inter_500Medium",
    lineHeight: 19,
  },
  valueLabelSelected: { color: TEXT },
  valueTileCheck: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: ACCENT,
    alignItems: "center",
    justifyContent: "center",
  },

  pinDots: {
    flexDirection: "row",
    gap: 14,
    justifyContent: "center",
    marginVertical: 16,
  },
  pinDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: BORDER,
  },
  pinDotFilled: { backgroundColor: ACCENT, borderColor: ACCENT },
  pinError: {
    color: "#ef4444",
    textAlign: "center",
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  derivingText: {
    color: MUTED,
    textAlign: "center",
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    marginTop: 12,
  },

  numPad: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 8,
  },
  numKey: {
    width: "33.33%",
    height: 68,
    alignItems: "center",
    justifyContent: "center",
  },
  numKeyText: {
    fontSize: 26,
    color: TEXT,
    fontFamily: "Inter_400Regular",
  },

  pinSuccessIcon: {
    alignSelf: "center",
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#0d3a2a",
    borderWidth: 1.5,
    borderColor: ACCENT,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  bioChip: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    backgroundColor: "#0d3a2a",
    borderWidth: 1,
    borderColor: ACCENT,
    borderRadius: 20,
    alignSelf: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  bioChipText: {
    fontSize: 13,
    color: ACCENT,
    fontFamily: "Inter_500Medium",
  },

  sectionLabel: {
    fontSize: 14,
    color: MUTED,
    fontFamily: "Inter_500Medium",
    lineHeight: 20,
  },
  habitRow: { flexDirection: "column", gap: 10 },
  habitChip: {
    backgroundColor: CARD,
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  habitChipSelected: { borderColor: ACCENT, backgroundColor: "#0f2920" },
  habitChipText: {
    fontSize: 15,
    color: MUTED,
    fontFamily: "Inter_500Medium",
  },
  habitChipTextSelected: { color: TEXT },

  timeRow: { gap: 16 },
  timeGroup: { gap: 8 },
  timeLabel: { fontSize: 12, color: MUTED, fontFamily: "Inter_500Medium" },
  timeScroll: {},
  timeChip: {
    backgroundColor: CARD,
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginRight: 8,
  },
  timeChipSelected: { borderColor: ACCENT, backgroundColor: "#0f2920" },
  timeChipText: { fontSize: 14, color: MUTED, fontFamily: "Inter_400Regular" },
  timeChipTextSelected: { color: TEXT },

  voiceList: { gap: 13 },
  voiceListCompact: { gap: 9 },
  voiceStepContent: {
    paddingTop: 12,
    paddingBottom: 14,
  },
  voiceStepLayout: {
    flex: 1,
    gap: 12,
  },
  voiceStepIntro: {
    gap: 4,
  },
  voiceStepBody: {
    flex: 1,
    gap: 8,
  },
  voiceStepFooter: {
    marginTop: "auto",
  },
  voiceStepTitle: {
    fontSize: 23,
    lineHeight: 28,
    color: TEXT,
    fontFamily: "Inter_700Bold",
  },
  voiceStepSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    color: MUTED,
    fontFamily: "Inter_400Regular",
  },
  voiceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 16,
    padding: 18,
  },
  voiceCardCompact: {
    minHeight: 70,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    gap: 12,
  },
  voiceCardSelected: { borderColor: ACCENT, borderWidth: 1.5 },
  voiceEmoji: { fontSize: 24 },
  voiceEmojiCompact: { fontSize: 22 },
  voiceCopy: { flex: 1, minWidth: 0 },
  voiceLabel: {
    fontSize: 15,
    color: TEXT,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 2,
  },
  voiceLabelCompact: {
    fontSize: 14,
    marginBottom: 1,
  },
  voiceLabelSelected: { color: ACCENT2 },
  voiceDesc: {
    fontSize: 12,
    color: MUTED,
    fontFamily: "Inter_400Regular",
  },
  voiceDescCompact: {
    fontSize: 11.5,
    lineHeight: 15,
    color: MUTED,
    fontFamily: "Inter_400Regular",
  },
  voiceCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ACCENT,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  memoryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    paddingVertical: 18,
    paddingHorizontal: 16,
    marginTop: 0,
  },
  memoryRowCompact: {
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    gap: 12,
  },
  memoryLabel: {
    fontSize: 15,
    color: TEXT,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 2,
  },
  memoryDesc: { fontSize: 12, color: MUTED, fontFamily: "Inter_400Regular" },
  memoryDescCompact: {
    fontSize: 11.5,
    lineHeight: 15,
    color: MUTED,
    fontFamily: "Inter_400Regular",
  },
  toggle: {
    width: 48,
    height: 28,
    borderRadius: 14,
    backgroundColor: BORDER,
    padding: 3,
    justifyContent: "center",
    flexShrink: 0,
  },
  toggleOn: { backgroundColor: ACCENT },
  toggleThumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: MUTED,
  },
  toggleThumbOn: { backgroundColor: BG, alignSelf: "flex-end" },

  clinicalCard: {
    backgroundColor: "#0e1a14",
    borderWidth: 1,
    borderColor: "#1a3028",
    borderRadius: 14,
    padding: 16,
    alignItems: "flex-start",
    marginTop: 0,
  },
  clinicalText: {
    fontSize: 13,
    color: "#a07070",
    fontFamily: "Inter_400Regular",
    lineHeight: 19,
  },
  clinicalCardCompact: {
    backgroundColor: "#0e1a14",
    borderWidth: 1,
    borderColor: "#1a3028",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 6,
  },
  clinicalCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  clinicalCardTitle: {
    fontSize: 12.5,
    color: TEXT,
    fontFamily: "Inter_600SemiBold",
  },
  clinicalTextCompact: {
    fontSize: 11.5,
    color: "#a07070",
    fontFamily: "Inter_400Regular",
    lineHeight: 16,
  },
  clinicalCheckText: {
    flex: 1,
    fontSize: 11.5,
    color: MUTED,
    lineHeight: 17,
    fontFamily: "Inter_400Regular",
    paddingBottom: 1,
  },

  breathScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 28,
    paddingHorizontal: 24,
    paddingVertical: 48,
  },
  breathLabelTop: {
    height: 80,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    width: "100%",
  },
  breathCenter: {
    width: 280,
    height: 280,
    alignItems: "center",
    justifyContent: "center",
  },
  breathInstructArea: {
    height: 80,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    width: "100%",
  },
  breathRingOuter: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    overflow: "hidden",
  },
  breathGlow: {
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  breathCircle: {
    width: 180,
    height: 180,
    borderRadius: 90,
    overflow: "hidden",
  },
  breathCircleInner: {
    width: 180,
    height: 180,
    borderRadius: 90,
  },
  breathPhase: {
    fontSize: 28,
    fontFamily: "Inter_600SemiBold",
    color: TEXT,
  },
  breathCount: {
    fontSize: 52,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    textAlign: "center",
  },
  breathSub: {
    fontSize: 16,
    color: MUTED,
    fontFamily: "Inter_400Regular",
  },
  breathInstruct: {
    fontSize: 15,
    color: MUTED,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  themeCard: {
    width: "47%",
    flexDirection: "column",
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: BORDER,
    backgroundColor: CARD,
  },
  themeCardSelected: { borderColor: ACCENT },
  themeColorBar: {
    height: 64,
    alignItems: "center",
    justifyContent: "center",
  },
  themeCardEmoji: { fontSize: 26 },
  themeCardBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 9,
    backgroundColor: CARD,
  },
  themeCardName: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    flex: 1,
  },
  themeCheck: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
    flexShrink: 0,
  },
});
