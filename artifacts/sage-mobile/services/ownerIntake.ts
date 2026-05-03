import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { fetch } from "expo/fetch";
import * as SecureStore from "expo-secure-store";
import { Linking, Platform } from "react-native";
import { getAuthenticatedFunctionHeaders, supabase, supabaseConfigured, supabaseUrl } from "@/lib/supabase";

export const OWNER_EMAIL = "wamachaliproduction@gmail.com";
export const OWNER_SHEET_HEADERS = [
  "submitted_at",
  "event_type",
  "source",
  "owner_email",
  "user_id",
  "user_email",
  "profile_name",
  "auth_provider",
  "terms_version",
  "privacy_version",
  "consent_timestamp",
  "clinical_disclaimer_timestamp",
  "theme_id",
  "sage_voice",
  "memory_opt_in",
  "biometric_enabled",
  "values_selected",
  "habit_anchor",
  "dnd_window",
  "mood_entries_count",
  "journal_entries_count",
  "audio_journal_entries_count",
  "challenge_entries_count",
  "sleep_entries_count",
  "chat_conversations_count",
  "chat_messages_count",
  "avg_mood",
  "day_streak",
  "total_entries",
  "last_activity_at",
  "platform",
  "app_version",
  "feedback_message",
] as const;

const LEGAL_CONSENT_KEY = "sage_legal_consent";
const AUTH_EMAIL_KEY = "sage_auth_email";
const AUTH_NAME_KEY = "sage_auth_name";
const REQUEST_TIMEOUT_MS = 12_000;

type LegalConsentRecord = {
  email: string;
  agreedAt: string;
  termsVersion: string;
  privacyVersion: string;
};

type CountSnapshot = {
  moodEntries: number;
  journalEntries: number;
  audioJournalEntries: number;
  challengeEntries: number;
  sleepEntries: number;
  chatConversations: number;
  chatMessages: number;
};

type MetricSnapshot = {
  avgMood: number;
  dayStreak: number;
  totalEntries: number;
};

export type OwnerSummarySource =
  | "auth_signin"
  | "auth_signup"
  | "settings_feedback";

export type OwnerSummaryInput = {
  source: OwnerSummarySource;
  email?: string;
  userId?: string;
  profileName?: string;
  themeId?: string;
  lastActivityAt?: string | null;
  counts?: Partial<CountSnapshot>;
  metrics?: Partial<MetricSnapshot>;
  legalConsent?: Partial<LegalConsentRecord>;
};

export type OwnerSummaryRecord = Record<(typeof OWNER_SHEET_HEADERS)[number], string | number>;

type IntakeKind = "feedback" | "user-sync";

function normalizeString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeList(value: unknown) {
  return Array.isArray(value)
    ? value
        .map((entry) => normalizeString(entry))
        .filter(Boolean)
        .join(" | ")
    : "";
}

function yesNo(value: unknown) {
  if (value === undefined || value === null || value === "") return "";
  return value ? "TRUE" : "FALSE";
}

function numberOrBlank(value: number | undefined) {
  return typeof value === "number" ? value : "";
}

function appVersion() {
  return (
    Constants.expoConfig?.version ??
    Constants.nativeAppVersion ??
    Constants.expoConfig?.ios?.buildNumber ??
    (Constants.expoConfig?.android?.versionCode
      ? String(Constants.expoConfig.android.versionCode)
      : "") ??
    "1.0.0"
  );
}

async function withTimeout<T>(task: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      task,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function resolveIdentity(input: OwnerSummaryInput) {
  let email = normalizeString(input.email);
  let userId = normalizeString(input.userId);
  let profileName = normalizeString(input.profileName);
  let authProvider = "local";

  if (supabaseConfigured) {
    try {
      const { data } = await supabase.auth.getUser();
      const user = data.user;
      if (user) {
        email = email || normalizeString(user.email);
        userId = userId || normalizeString(user.id);
        profileName =
          profileName ||
          normalizeString(user.user_metadata?.name) ||
          normalizeString(user.user_metadata?.full_name);
        authProvider = normalizeString(user.app_metadata?.provider) || "email";
      }
    } catch {}
  }

  const [storedEmail, storedName] = await Promise.all([
    SecureStore.getItemAsync(AUTH_EMAIL_KEY).catch(() => null),
    SecureStore.getItemAsync(AUTH_NAME_KEY).catch(() => null),
  ]);

  email = email || normalizeString(storedEmail);
  profileName = profileName || normalizeString(storedName);
  userId = userId || (email ? `local:${email}` : "");

  return {
    email,
    userId,
    profileName,
    authProvider,
  };
}

async function readLegalConsent(email: string): Promise<LegalConsentRecord | null> {
  if (!email) return null;
  try {
    const raw = await AsyncStorage.getItem(LEGAL_CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, LegalConsentRecord>;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed[email] ?? null;
  } catch {
    return null;
  }
}

export async function buildOwnerSummaryRecord(input: OwnerSummaryInput): Promise<OwnerSummaryRecord> {
  const identity = await resolveIdentity(input);
  const legalConsent =
    input.legalConsent?.agreedAt || input.legalConsent?.termsVersion || input.legalConsent?.privacyVersion
      ? {
          email: identity.email,
          agreedAt: normalizeString(input.legalConsent?.agreedAt),
          termsVersion: normalizeString(input.legalConsent?.termsVersion),
          privacyVersion: normalizeString(input.legalConsent?.privacyVersion),
        }
      : await readLegalConsent(identity.email);

  return {
    submitted_at: new Date().toISOString(),
    event_type: "user-sync",
    source: input.source,
    owner_email: OWNER_EMAIL,
    user_id: identity.userId,
    user_email: identity.email,
    profile_name: identity.profileName,
    auth_provider: identity.authProvider,
    terms_version: legalConsent?.termsVersion ?? "",
    privacy_version: legalConsent?.privacyVersion ?? "",
    consent_timestamp: legalConsent?.agreedAt ?? "",
    clinical_disclaimer_timestamp: "",
    theme_id: normalizeString(input.themeId),
    sage_voice: "",
    memory_opt_in: yesNo(undefined),
    biometric_enabled: yesNo(undefined),
    values_selected: normalizeList(undefined),
    habit_anchor: "",
    dnd_window: "",
    mood_entries_count: numberOrBlank(input.counts?.moodEntries),
    journal_entries_count: numberOrBlank(input.counts?.journalEntries),
    audio_journal_entries_count: numberOrBlank(input.counts?.audioJournalEntries),
    challenge_entries_count: numberOrBlank(input.counts?.challengeEntries),
    sleep_entries_count: numberOrBlank(input.counts?.sleepEntries),
    chat_conversations_count: numberOrBlank(input.counts?.chatConversations),
    chat_messages_count: numberOrBlank(input.counts?.chatMessages),
    avg_mood: numberOrBlank(input.metrics?.avgMood),
    day_streak: numberOrBlank(input.metrics?.dayStreak),
    total_entries: numberOrBlank(input.metrics?.totalEntries),
    last_activity_at: normalizeString(input.lastActivityAt),
    platform: Platform.OS,
    app_version: appVersion(),
    feedback_message: "",
  };
}

async function readJsonSafe(response: Response): Promise<any> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function postToOwnerIntake(kind: IntakeKind, record: OwnerSummaryRecord, feedbackMessage?: string) {
  if (!supabaseConfigured) {
    throw new Error("Supabase is not configured.");
  }

  const response = await withTimeout(
    Promise.resolve(getAuthenticatedFunctionHeaders()).then((headers) =>
    fetch(`${supabaseUrl}/functions/v1/feedback-intake`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        kind,
        destinationEmail: OWNER_EMAIL,
        feedback: feedbackMessage
          ? {
              message: feedbackMessage.trim(),
              source: record.source,
            }
          : undefined,
        user: record,
      }),
    })),
    REQUEST_TIMEOUT_MS,
    "The owner inbox is taking longer than expected."
  );

  const data = await readJsonSafe(response);
  if (!response.ok) {
    throw new Error(data?.error ?? `HTTP ${response.status}`);
  }
  return data as { ok?: boolean; emailed?: boolean; sheetSynced?: boolean };
}

function buildFeedbackMailBody(message: string, record: OwnerSummaryRecord) {
  const summaryLines = [
    `User email: ${record.user_email || "Unknown"}`,
    `User ID: ${record.user_id || "Unknown"}`,
    `Profile name: ${record.profile_name || "Unknown"}`,
    `Source: ${record.source}`,
    `Theme: ${record.theme_id || "Default"}`,
    `Consent timestamp: ${record.consent_timestamp || "Not stored"}`,
    `Terms version: ${record.terms_version || "Not stored"}`,
    `Privacy version: ${record.privacy_version || "Not stored"}`,
    `Platform: ${record.platform}`,
    `App version: ${record.app_version}`,
  ];

  return [
    "Sage feedback",
    "",
    "Message:",
    message.trim(),
    "",
    "User summary:",
    ...summaryLines,
  ].join("\n");
}

async function openOwnerEmailDraft(message: string, record: OwnerSummaryRecord) {
  const subject = encodeURIComponent(`Sage feedback from ${record.user_email || "a Sage user"}`);
  const body = encodeURIComponent(buildFeedbackMailBody(message, record));
  const mailtoUrl = `mailto:${OWNER_EMAIL}?subject=${subject}&body=${body}`;
  const gmailWebUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(OWNER_EMAIL)}&su=${subject}&body=${body}`;

  try {
    await Linking.openURL(mailtoUrl);
    return;
  } catch {}

  try {
    await Linking.openURL(gmailWebUrl);
    return;
  } catch {}

  if (Platform.OS === "web") {
    throw new Error("Could not open an email draft in your browser right now.");
  }

  throw new Error("No email app is available on this device right now.");
}

export async function submitFeedbackToOwner(message: string, input: OwnerSummaryInput) {
  const record = await buildOwnerSummaryRecord(input);
  record.event_type = "feedback";
  record.feedback_message = message.trim();

  try {
    const result = await postToOwnerIntake("feedback", record, message);
    return {
      delivery: "backend" as const,
      emailed: !!result?.emailed,
      sheetSynced: !!result?.sheetSynced,
      record,
    };
  } catch {
    await openOwnerEmailDraft(message, record);
    return {
      delivery: "mail-client" as const,
      emailed: true,
      sheetSynced: false,
      record,
    };
  }
}

export async function syncOwnerUserSummary(input: OwnerSummaryInput) {
  const record = await buildOwnerSummaryRecord(input);
  try {
    const result = await postToOwnerIntake("user-sync", record);
    return {
      ok: true,
      sheetSynced: !!result?.sheetSynced,
      record,
    };
  } catch {
    return {
      ok: false,
      sheetSynced: false,
      record,
    };
  }
}
