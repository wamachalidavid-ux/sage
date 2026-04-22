import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { refreshRemindersIfNeeded } from "@/services/NotificationService";

export interface MoodEntry {
  id: string;
  mood: number;
  note: string;
  createdAt: string;
}

export interface JournalEntry {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  type?: "text" | "audio";
  audioPath?: string;
  durationSeconds?: number;
  isLocal?: boolean;
}

export interface ChallengeEntry {
  id: string;
  thought: string;
  reframe: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "sage";
  content: string;
  createdAt: string;
}

export interface SleepEntry {
  id: string;
  bedtime: string;
  hoursSlept: string;
  refreshed: number;
  thoughts: string;
  intention: string;
  createdAt: string;
}

export interface UserProfile {
  name: string;
  photoUri: string | null;
}

interface SageContextType {
  moodEntries: MoodEntry[];
  journalEntries: JournalEntry[];
  challengeEntries: ChallengeEntry[];
  chatMessages: ChatMessage[];
  sleepEntries: SleepEntry[];
  userProfile: UserProfile;
  addMoodEntry: (mood: number, note: string) => void;
  addJournalEntry: (title: string, body: string) => void;
  addAudioJournalEntry: (params: { title: string; audioPath: string; durationSeconds: number; isLocal?: boolean }) => void;
  deleteJournalEntry: (id: string) => void;
  addChallengeEntry: (thought: string, reframe: string) => void;
  addChatMessage: (role: "user" | "sage", content: string) => void;
  addSleepEntry: (entry: Omit<SleepEntry, "id" | "createdAt">) => void;
  setUserName: (name: string) => void;
  setUserPhoto: (uri: string | null) => void;
  avgMood: number;
  dayStreak: number;
  totalEntries: number;
}

const SageContext = createContext<SageContextType | null>(null);

const KEYS = {
  mood: "sage_mood_entries",
  journal: "sage_journal_entries",
  challenges: "sage_challenge_entries",
  chat: "sage_chat_messages",
  sleep: "sage_sleep_entries",
  profile: "sage_user_profile",
};

function generateId(): string {
  return Date.now().toString() + Math.random().toString(36).substr(2, 9);
}

function calcStreak(entries: MoodEntry[]): number {
  if (!entries.length) return 0;
  const sorted = [...entries].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let streak = 0;
  let checkDate = new Date(today);
  for (let i = 0; i < 365; i++) {
    const hasEntry = sorted.some((e) => {
      const d = new Date(e.createdAt);
      d.setHours(0, 0, 0, 0);
      return d.getTime() === checkDate.getTime();
    });
    if (hasEntry) {
      streak++;
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function SageProvider({ children }: { children: React.ReactNode }) {
  const [moodEntries, setMoodEntries] = useState<MoodEntry[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [challengeEntries, setChallengeEntries] = useState<ChallengeEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [sleepEntries, setSleepEntries] = useState<SleepEntry[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile>({ name: "", photoUri: null });

  useEffect(() => {
    async function load() {
      try {
        const [m, j, c, ch, s, p] = await Promise.all([
          AsyncStorage.getItem(KEYS.mood),
          AsyncStorage.getItem(KEYS.journal),
          AsyncStorage.getItem(KEYS.challenges),
          AsyncStorage.getItem(KEYS.chat),
          AsyncStorage.getItem(KEYS.sleep),
          AsyncStorage.getItem(KEYS.profile),
        ]);
        if (m) setMoodEntries(JSON.parse(m));
        if (j) setJournalEntries(JSON.parse(j));
        if (c) setChallengeEntries(JSON.parse(c));
        if (ch) setChatMessages(JSON.parse(ch));
        if (s) setSleepEntries(JSON.parse(s));
        if (p) {
          const profile = JSON.parse(p);
          setUserProfile(profile);
          refreshRemindersIfNeeded(profile.name).catch(() => {});
        } else {
          refreshRemindersIfNeeded(null).catch(() => {});
        }
      } catch (e) {
        if (__DEV__) console.warn("[SageContext] Failed to load data:", e);
      }
    }
    load();
  }, []);

  const addMoodEntry = useCallback((mood: number, note: string) => {
    const entry: MoodEntry = { id: generateId(), mood, note, createdAt: new Date().toISOString() };
    setMoodEntries((prev) => {
      const next = [entry, ...prev];
      AsyncStorage.setItem(KEYS.mood, JSON.stringify(next)).catch((e) => {
        if (__DEV__) console.warn("[SageContext] Failed to save mood:", e);
      });
      return next;
    });
  }, []);

  const addJournalEntry = useCallback((title: string, body: string) => {
    const entry: JournalEntry = { id: generateId(), title, body, createdAt: new Date().toISOString(), type: "text" };
    setJournalEntries((prev) => {
      const next = [entry, ...prev];
      AsyncStorage.setItem(KEYS.journal, JSON.stringify(next)).catch((e) => {
        if (__DEV__) console.warn("[SageContext] Failed to save journal:", e);
      });
      return next;
    });
  }, []);

  const addAudioJournalEntry = useCallback((params: { title: string; audioPath: string; durationSeconds: number; isLocal?: boolean }) => {
    const entry: JournalEntry = {
      id: generateId(),
      title: params.title || "Audio Journal",
      body: "",
      createdAt: new Date().toISOString(),
      type: "audio",
      audioPath: params.audioPath,
      durationSeconds: params.durationSeconds,
      isLocal: params.isLocal,
    };
    setJournalEntries((prev) => {
      const next = [entry, ...prev];
      AsyncStorage.setItem(KEYS.journal, JSON.stringify(next)).catch((e) => {
        if (__DEV__) console.warn("[SageContext] Failed to save audio journal:", e);
      });
      return next;
    });
  }, []);

  const deleteJournalEntry = useCallback((id: string) => {
    setJournalEntries((prev) => {
      const next = prev.filter((e) => e.id !== id);
      AsyncStorage.setItem(KEYS.journal, JSON.stringify(next)).catch((e) => {
        if (__DEV__) console.warn("[SageContext] Failed to delete journal entry:", e);
      });
      return next;
    });
  }, []);

  const addChallengeEntry = useCallback((thought: string, reframe: string) => {
    const entry: ChallengeEntry = { id: generateId(), thought, reframe, createdAt: new Date().toISOString() };
    setChallengeEntries((prev) => {
      const next = [entry, ...prev];
      AsyncStorage.setItem(KEYS.challenges, JSON.stringify(next)).catch((e) => {
        if (__DEV__) console.warn("[SageContext] Failed to save challenge:", e);
      });
      return next;
    });
  }, []);

  const addChatMessage = useCallback((role: "user" | "sage", content: string) => {
    const msg: ChatMessage = { id: generateId(), role, content, createdAt: new Date().toISOString() };
    setChatMessages((prev) => {
      const next = [...prev, msg];
      AsyncStorage.setItem(KEYS.chat, JSON.stringify(next)).catch((e) => {
        if (__DEV__) console.warn("[SageContext] Failed to save chat:", e);
      });
      return next;
    });
  }, []);

  const addSleepEntry = useCallback((entry: Omit<SleepEntry, "id" | "createdAt">) => {
    const full: SleepEntry = { ...entry, id: generateId(), createdAt: new Date().toISOString() };
    setSleepEntries((prev) => {
      const next = [full, ...prev];
      AsyncStorage.setItem(KEYS.sleep, JSON.stringify(next)).catch((e) => {
        if (__DEV__) console.warn("[SageContext] Failed to save sleep:", e);
      });
      return next;
    });
  }, []);

  const setUserName = useCallback((name: string) => {
    setUserProfile((prev) => {
      const next = { ...prev, name };
      AsyncStorage.setItem(KEYS.profile, JSON.stringify(next)).catch((e) => {
        if (__DEV__) console.warn("[SageContext] Failed to save profile:", e);
      });
      return next;
    });
  }, []);

  const setUserPhoto = useCallback((uri: string | null) => {
    setUserProfile((prev) => {
      const next = { ...prev, photoUri: uri };
      AsyncStorage.setItem(KEYS.profile, JSON.stringify(next)).catch((e) => {
        if (__DEV__) console.warn("[SageContext] Failed to save photo:", e);
      });
      return next;
    });
  }, []);

  const avgMood =
    moodEntries.length > 0
      ? Math.round((moodEntries.reduce((s, e) => s + e.mood, 0) / moodEntries.length) * 10) / 10
      : 0;

  const dayStreak = calcStreak(moodEntries);
  const totalEntries = moodEntries.length + journalEntries.length + challengeEntries.length;

  return (
    <SageContext.Provider
      value={{
        moodEntries,
        journalEntries,
        challengeEntries,
        chatMessages,
        sleepEntries,
        userProfile,
        addMoodEntry,
        addJournalEntry,
        addAudioJournalEntry,
        deleteJournalEntry,
        addChallengeEntry,
        addChatMessage,
        addSleepEntry,
        setUserName,
        setUserPhoto,
        avgMood,
        dayStreak,
        totalEntries,
      }}
    >
      {children}
    </SageContext.Provider>
  );
}

export function useSage(): SageContextType {
  const ctx = useContext(SageContext);
  if (!ctx) throw new Error("useSage must be used within SageProvider");
  return ctx;
}
