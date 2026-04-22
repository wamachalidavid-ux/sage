import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

export const REMINDERS_KEY = "sage_hourly_reminders";
const CHANNEL_ID = "sage-mindful";

const QUOTES: string[] = [
  "Hey {name}, pause for one breath. Right now, you are enough.",
  "The present moment is already complete, {name}. Nothing is missing.",
  "Kindness toward yourself is not weakness — it is the foundation.",
  "{name}, notice what your body is holding right now. You can soften.",
  "Every hour is a fresh beginning. This one is yours, {name}.",
  "You don't need to figure everything out today. One step is enough.",
  "Check in: how are you really feeling right now, {name}?",
  "Peace is available in this exact moment — even just for a breath.",
  "{name}, your thoughts are visitors. You don't have to follow them.",
  "Rest is not a reward. It is part of living well.",
  "Take three slow breaths, {name}. Let your shoulders drop.",
  "Growth happens quietly, in moments like this one.",
  "You are not behind. You are exactly where you need to be, {name}.",
  "Soften your grip on what you can't control. It never served you.",
  "This moment is the only one you can actually live in, {name}.",
  "Small acts of care for yourself are never small.",
  "{name}, what would feel gentle and kind to do right now?",
  "Your nervous system needs moments of stillness. Give it one.",
  "Being present is the simplest and hardest practice there is.",
  "Whatever you're carrying, {name}, it's okay to set it down briefly.",
  "Notice one beautiful thing around you. Your mind will thank you.",
  "You are not your most anxious thought, {name}.",
  "Drink some water. Take a stretch. You matter enough for that.",
  "Difficult moments pass. You've made it through every one so far.",
  "{name}, be as patient with yourself as you'd be with someone you love.",
  "Your best today is not your best forever — and that is wonderful.",
  "What you feel is valid. How you respond is where your power lives.",
  "A mindful pause right now changes the next hour, {name}.",
  "The body holds wisdom. Listen to it when you can.",
  "Even on hard days, something small is worth appreciating, {name}.",
];

function personalizeQuote(quote: string, name?: string | null): string {
  const n = name?.trim();
  if (!n) {
    return quote
      .replace(/Hey \{name\}, /g, "")
      .replace(/, \{name\}/g, "")
      .replace(/\{name\}, /g, "")
      .replace(/ \{name\}/g, "")
      .replace(/\{name\}/g, "you");
  }
  return quote.replace(/\{name\}/g, n);
}

function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === "granted";
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: "Mindful Reminders",
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 200, 100, 200],
    lightColor: "#1aba8f",
  });
}

export async function scheduleHourlyReminders(userName?: string | null): Promise<void> {
  if (Platform.OS === "web") return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  await ensureChannel();

  const shuffled = shuffleArray(QUOTES);
  const now = new Date();
  const firstHour = new Date(now);
  firstHour.setMinutes(0, 0, 0);
  firstHour.setHours(firstHour.getHours() + 1);

  for (let i = 0; i < 48; i++) {
    const date = new Date(firstHour.getTime() + i * 60 * 60 * 1000);
    const body = personalizeQuote(shuffled[i % shuffled.length], userName);

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "🌿 Sage",
        body,
        sound: true,
        ...(Platform.OS === "android" && { channelId: CHANNEL_ID }),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
      },
    });
  }
}

export async function cancelHourlyReminders(): Promise<void> {
  if (Platform.OS === "web") return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export async function refreshRemindersIfNeeded(userName?: string | null): Promise<void> {
  if (Platform.OS === "web") return;
  const enabled = await AsyncStorage.getItem(REMINDERS_KEY);
  if (enabled !== "1") return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  if (scheduled.length < 12) {
    await scheduleHourlyReminders(userName);
  }
}
