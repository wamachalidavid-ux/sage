const OWNER_EMAIL = "wamachaliproduction@gmail.com";
const FEEDBACK_SHEET_NAME = "Feedback";
const USER_SYNC_SHEET_NAME = "User Summary";
const HEADERS = [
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
];

function ensureSheet_(sheetName) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) sheet = spreadsheet.insertSheet(sheetName);

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function toCell_(value) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.join(" | ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function buildRow_(payload) {
  const user = payload.user || {};
  const baseRecord = {
    submitted_at: payload.submittedAt || new Date().toISOString(),
    event_type: user.event_type || payload.kind || "user-sync",
    source: user.source || payload.feedback?.source || "app",
    owner_email: payload.destinationEmail || OWNER_EMAIL,
    user_id: user.user_id || "",
    user_email: user.user_email || "",
    profile_name: user.profile_name || "",
    auth_provider: user.auth_provider || "",
    terms_version: user.terms_version || "",
    privacy_version: user.privacy_version || "",
    consent_timestamp: user.consent_timestamp || "",
    clinical_disclaimer_timestamp: user.clinical_disclaimer_timestamp || "",
    theme_id: user.theme_id || "",
    sage_voice: user.sage_voice || "",
    memory_opt_in: user.memory_opt_in || "",
    biometric_enabled: user.biometric_enabled || "",
    values_selected: user.values_selected || "",
    habit_anchor: user.habit_anchor || "",
    dnd_window: user.dnd_window || "",
    mood_entries_count: user.mood_entries_count || 0,
    journal_entries_count: user.journal_entries_count || 0,
    audio_journal_entries_count: user.audio_journal_entries_count || 0,
    challenge_entries_count: user.challenge_entries_count || 0,
    sleep_entries_count: user.sleep_entries_count || 0,
    chat_conversations_count: user.chat_conversations_count || 0,
    chat_messages_count: user.chat_messages_count || 0,
    avg_mood: user.avg_mood || 0,
    day_streak: user.day_streak || 0,
    total_entries: user.total_entries || 0,
    last_activity_at: user.last_activity_at || "",
    platform: user.platform || "",
    app_version: user.app_version || "",
    feedback_message: payload.kind === "feedback" ? (payload.feedback?.message || "") : "",
  };

  return HEADERS.map((header) => toCell_(baseRecord[header]));
}

function sendOwnerEmail_(payload) {
  if (payload.kind !== "feedback") return false;

  const user = payload.user || {};
  const subject = `Sage feedback from ${user.user_email || "a Sage user"}`;
  const body = [
    "Sage feedback",
    "",
    `Message: ${payload.feedback?.message || ""}`,
    "",
    `User email: ${user.user_email || "Unknown"}`,
    `User ID: ${user.user_id || "Unknown"}`,
    `Profile name: ${user.profile_name || "Unknown"}`,
    `Source: ${user.source || payload.feedback?.source || "settings_feedback"}`,
    `Theme: ${user.theme_id || "Default"}`,
    `Voice: ${user.sage_voice || "Not set"}`,
    `Memory opt-in: ${user.memory_opt_in || "FALSE"}`,
    `Mood entries: ${user.mood_entries_count || 0}`,
    `Journal entries: ${user.journal_entries_count || 0}`,
    `Audio journals: ${user.audio_journal_entries_count || 0}`,
    `Challenges: ${user.challenge_entries_count || 0}`,
    `Sleep entries: ${user.sleep_entries_count || 0}`,
    `Chat conversations: ${user.chat_conversations_count || 0}`,
    `Chat messages: ${user.chat_messages_count || 0}`,
    `Average mood: ${user.avg_mood || 0}`,
    `Day streak: ${user.day_streak || 0}`,
    `Total entries: ${user.total_entries || 0}`,
  ].join("\n");

  MailApp.sendEmail({
    to: OWNER_EMAIL,
    subject,
    body,
  });
  return true;
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || "{}");
    const kind = payload.kind === "feedback" ? "feedback" : "user-sync";
    const sheetName = kind === "feedback" ? FEEDBACK_SHEET_NAME : USER_SYNC_SHEET_NAME;
    const sheet = ensureSheet_(sheetName);
    sheet.appendRow(buildRow_(payload));

    const emailed = sendOwnerEmail_(payload);

    return ContentService.createTextOutput(
      JSON.stringify({
        ok: true,
        sheetSynced: true,
        emailed,
      })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(
      JSON.stringify({
        ok: false,
        error: String(error),
      })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
