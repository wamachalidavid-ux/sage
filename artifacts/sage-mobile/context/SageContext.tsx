import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { refreshRemindersIfNeeded } from "@/services/NotificationService";
import {
  clearPrivateStorage,
  copyIntoPrivateMedia,
  deletePrivateFile,
  isPrivateAppUri,
  readPrivateJsonOrNull,
  writePrivateJson,
} from "@/utils/privateStorage";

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

export interface ChatConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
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
  chatConversations: ChatConversation[];
  activeChatId: string | null;
  sleepEntries: SleepEntry[];
  userProfile: UserProfile;
  addMoodEntry: (mood: number, note: string) => void;
  addJournalEntry: (title: string, body: string) => void;
  addAudioJournalEntry: (params: { title: string; audioPath: string; durationSeconds: number; isLocal?: boolean }) => void;
  deleteJournalEntry: (id: string) => void;
  addChallengeEntry: (thought: string, reframe: string) => void;
  addChatMessage: (role: "user" | "sage", content: string, conversationId?: string) => void;
  startNewChat: () => void;
  openChatConversation: (id: string) => void;
  addSleepEntry: (entry: Omit<SleepEntry, "id" | "createdAt">) => void;
  setUserName: (name: string) => void;
  setUserPhoto: (uri: string | null) => void;
  clearAllLocalData: () => Promise<void>;
  avgMood: number;
  dayStreak: number;
  totalEntries: number;
}

const SageContext = createContext<SageContextType | null>(null);

const KEYS = {
  mood: "sage_mood_entries",
  journal: "sage_journal_entries",
  challenges: "sage_challenge_entries",
  chatLegacy: "sage_chat_messages",
  chatConversations: "sage_chat_conversations",
  chatActive: "sage_chat_active",
  sleep: "sage_sleep_entries",
  profile: "sage_user_profile",
};

const FILES = {
  mood: "mood-entries.json",
  journal: "journal-entries.json",
  challenges: "challenge-entries.json",
  chat: "chat-state.json",
  sleep: "sleep-entries.json",
  profile: "profile.json",
};

function generateId(): string {
  return Date.now().toString() + Math.random().toString(36).substr(2, 9);
}

function trimChatTitle(value: string): string {
  const clean = value.trim().replace(/\s+/g, " ");
  if (!clean) return "New chat";
  return clean.length > 34 ? `${clean.slice(0, 34).trim()}...` : clean;
}

function deriveChatTitle(messages: ChatMessage[]): string {
  const firstUserMessage = messages.find((message) => message.role === "user");
  return firstUserMessage ? trimChatTitle(firstUserMessage.content) : "New chat";
}

function createChatConversation(messages: ChatMessage[] = []): ChatConversation {
  const now = new Date().toISOString();
  return {
    id: generateId(),
    title: deriveChatTitle(messages),
    createdAt: messages[0]?.createdAt ?? now,
    updatedAt: messages[messages.length - 1]?.createdAt ?? now,
    messages,
  };
}

function normalizeChatConversations(value: unknown): ChatConversation[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((conversation) => {
      const messages = Array.isArray(conversation?.messages)
        ? conversation.messages
            .map((message: any) => {
              const role = message?.role === "sage" ? "sage" : message?.role === "user" ? "user" : null;
              const content = typeof message?.content === "string" ? message.content : "";
              const createdAt = typeof message?.createdAt === "string" ? message.createdAt : new Date().toISOString();
              return role && content ? { id: message?.id || generateId(), role, content, createdAt } : null;
            })
            .filter(Boolean) as ChatMessage[]
        : [];

      const updatedAt =
        typeof conversation?.updatedAt === "string"
          ? conversation.updatedAt
          : messages[messages.length - 1]?.createdAt ?? new Date().toISOString();
      const createdAt =
        typeof conversation?.createdAt === "string"
          ? conversation.createdAt
          : messages[0]?.createdAt ?? updatedAt;

      return {
        id: typeof conversation?.id === "string" ? conversation.id : generateId(),
        title:
          typeof conversation?.title === "string" && conversation.title.trim()
            ? trimChatTitle(conversation.title)
            : deriveChatTitle(messages),
        createdAt,
        updatedAt,
        messages,
      } satisfies ChatConversation;
    })
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

type ChatStore = {
  conversations: ChatConversation[];
  activeChatId: string | null;
};

async function migrateLegacyJson<T>(fileName: string, legacyKey: string): Promise<T | null> {
  const existing = await readPrivateJsonOrNull<T>(fileName);
  if (existing !== null) return existing;

  const legacy = await AsyncStorage.getItem(legacyKey);
  if (!legacy) return null;

  const parsed = JSON.parse(legacy) as T;
  await writePrivateJson(fileName, parsed);
  await AsyncStorage.removeItem(legacyKey).catch(() => {});
  return parsed;
}

function persistPrivateJson(fileName: string, value: unknown, label: string) {
  writePrivateJson(fileName, value).catch((e) => {
    if (__DEV__) console.warn(`[SageContext] Failed to save ${label}:`, e);
  });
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
  const [chatConversations, setChatConversations] = useState<ChatConversation[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [sleepEntries, setSleepEntries] = useState<SleepEntry[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile>({ name: "", photoUri: null });

  const persistChats = useCallback((conversations: ChatConversation[], nextActiveChatId: string | null) => {
    persistPrivateJson(
      FILES.chat,
      { conversations, activeChatId: nextActiveChatId } satisfies ChatStore,
      "chats"
    );
  }, []);

  useEffect(() => {
    async function load() {
      try {
        const [
          storedMood,
          storedJournal,
          storedChallenges,
          storedSleep,
          storedProfile,
          storedChatState,
        ] = await Promise.all([
          migrateLegacyJson<MoodEntry[]>(FILES.mood, KEYS.mood),
          migrateLegacyJson<JournalEntry[]>(FILES.journal, KEYS.journal),
          migrateLegacyJson<ChallengeEntry[]>(FILES.challenges, KEYS.challenges),
          migrateLegacyJson<SleepEntry[]>(FILES.sleep, KEYS.sleep),
          migrateLegacyJson<UserProfile>(FILES.profile, KEYS.profile),
          readPrivateJsonOrNull<ChatStore>(FILES.chat),
        ]);

        if (storedMood) setMoodEntries(storedMood);
        if (storedJournal) setJournalEntries(storedJournal);
        if (storedChallenges) setChallengeEntries(storedChallenges);
        if (storedSleep) setSleepEntries(storedSleep);

        if (storedChatState?.conversations?.length) {
          const parsedStoredChats = normalizeChatConversations(storedChatState.conversations);
          const nextActiveChatId =
            storedChatState.activeChatId && parsedStoredChats.some((conversation) => conversation.id === storedChatState.activeChatId)
              ? storedChatState.activeChatId
              : parsedStoredChats[0]?.id ?? null;
          setChatConversations(parsedStoredChats);
          setActiveChatId(nextActiveChatId);
        } else {
          const [legacyChat, storedChats, storedActiveChat] = await Promise.all([
            AsyncStorage.getItem(KEYS.chatLegacy),
            AsyncStorage.getItem(KEYS.chatConversations),
            AsyncStorage.getItem(KEYS.chatActive),
          ]);
          const parsedStoredChats = storedChats ? normalizeChatConversations(JSON.parse(storedChats)) : [];
          if (parsedStoredChats.length > 0) {
            const nextActiveChatId =
              storedActiveChat && parsedStoredChats.some((conversation) => conversation.id === storedActiveChat)
                ? storedActiveChat
                : parsedStoredChats[0].id;
            setChatConversations(parsedStoredChats);
            setActiveChatId(nextActiveChatId);
            await writePrivateJson(FILES.chat, {
              conversations: parsedStoredChats,
              activeChatId: nextActiveChatId,
            } satisfies ChatStore);
          } else {
          const legacyMessages = legacyChat ? (JSON.parse(legacyChat) as ChatMessage[]) : [];
          const migratedConversation = createChatConversation(
            Array.isArray(legacyMessages)
              ? legacyMessages.filter((message) => message?.content && message?.role)
              : []
          );
          setChatConversations([migratedConversation]);
          setActiveChatId(migratedConversation.id);
          persistChats([migratedConversation], migratedConversation.id);
          }
          await Promise.all([
            AsyncStorage.removeItem(KEYS.chatLegacy).catch(() => {}),
            AsyncStorage.removeItem(KEYS.chatConversations).catch(() => {}),
            AsyncStorage.removeItem(KEYS.chatActive).catch(() => {}),
          ]);
        }

        if (storedProfile) {
          let profile = storedProfile;
          if (profile.photoUri && !isPrivateAppUri(profile.photoUri) && !profile.photoUri.startsWith("http")) {
            try {
              const privatePhoto = await copyIntoPrivateMedia(profile.photoUri, "profile_photo", "jpg");
              profile = { ...profile, photoUri: privatePhoto };
              await writePrivateJson(FILES.profile, profile);
            } catch {}
          }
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
  }, [persistChats]);

  const addMoodEntry = useCallback((mood: number, note: string) => {
    const entry: MoodEntry = { id: generateId(), mood, note, createdAt: new Date().toISOString() };
    setMoodEntries((prev) => {
      const next = [entry, ...prev];
      persistPrivateJson(FILES.mood, next, "mood");
      return next;
    });
  }, []);

  const addJournalEntry = useCallback((title: string, body: string) => {
    const entry: JournalEntry = { id: generateId(), title, body, createdAt: new Date().toISOString(), type: "text" };
    setJournalEntries((prev) => {
      const next = [entry, ...prev];
      persistPrivateJson(FILES.journal, next, "journal");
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
      persistPrivateJson(FILES.journal, next, "audio journal");
      return next;
    });
  }, []);

  const deleteJournalEntry = useCallback((id: string) => {
    setJournalEntries((prev) => {
      const target = prev.find((entry) => entry.id === id);
      if (target?.audioPath) {
        deletePrivateFile(target.audioPath).catch((e) => {
          if (__DEV__) console.warn("[SageContext] Failed to delete audio file:", e);
        });
      }
      const next = prev.filter((e) => e.id !== id);
      persistPrivateJson(FILES.journal, next, "journal");
      return next;
    });
  }, []);

  const addChallengeEntry = useCallback((thought: string, reframe: string) => {
    const entry: ChallengeEntry = { id: generateId(), thought, reframe, createdAt: new Date().toISOString() };
    setChallengeEntries((prev) => {
      const next = [entry, ...prev];
      persistPrivateJson(FILES.challenges, next, "challenge");
      return next;
    });
  }, []);

  const addChatMessage = useCallback(
    (role: "user" | "sage", content: string, conversationId?: string) => {
      const msg: ChatMessage = { id: generateId(), role, content, createdAt: new Date().toISOString() };
      let nextActiveChatId: string | null = null;

      setChatConversations((prev) => {
        const targetConversationId = conversationId ?? activeChatId ?? prev[0]?.id ?? null;
        const baseConversation =
          prev.find((conversation) => conversation.id === targetConversationId) ?? createChatConversation();
        const updatedMessages = [...baseConversation.messages, msg];
        const updatedConversation: ChatConversation = {
          ...baseConversation,
          title: deriveChatTitle(updatedMessages),
          updatedAt: msg.createdAt,
          messages: updatedMessages,
        };
        const nextConversations = [
          updatedConversation,
          ...prev.filter((conversation) => conversation.id !== updatedConversation.id),
        ];
        nextActiveChatId = updatedConversation.id;
        persistChats(nextConversations, updatedConversation.id);
        return nextConversations;
      });

      setActiveChatId((current) => nextActiveChatId ?? current ?? conversationId ?? activeChatId ?? null);
    },
    [activeChatId, persistChats]
  );

  const openChatConversation = useCallback(
    (id: string) => {
      setChatConversations((prev) => {
        if (!prev.some((conversation) => conversation.id === id)) return prev;
        persistChats(prev, id);
        return prev;
      });
      setActiveChatId(id);
    },
    [persistChats]
  );

  const startNewChat = useCallback(() => {
    const currentConversation =
      chatConversations.find((conversation) => conversation.id === activeChatId) ?? chatConversations[0] ?? null;

    if (currentConversation && !currentConversation.messages.some((message) => message.role === "user")) {
      setActiveChatId(currentConversation.id);
      persistChats(chatConversations, currentConversation.id);
      return;
    }

    const newConversation = createChatConversation();
    const nextConversations = [newConversation, ...chatConversations];
    setChatConversations(nextConversations);
    setActiveChatId(newConversation.id);
    persistChats(nextConversations, newConversation.id);
  }, [activeChatId, chatConversations, persistChats]);

  const addSleepEntry = useCallback((entry: Omit<SleepEntry, "id" | "createdAt">) => {
    const full: SleepEntry = { ...entry, id: generateId(), createdAt: new Date().toISOString() };
    setSleepEntries((prev) => {
      const next = [full, ...prev];
      persistPrivateJson(FILES.sleep, next, "sleep");
      return next;
    });
  }, []);

  const setUserName = useCallback((name: string) => {
    setUserProfile((prev) => {
      const next = { ...prev, name };
      persistPrivateJson(FILES.profile, next, "profile");
      return next;
    });
  }, []);

  const setUserPhoto = useCallback((uri: string | null) => {
    setUserProfile((prev) => {
      if (prev.photoUri && prev.photoUri !== uri) {
        deletePrivateFile(prev.photoUri).catch((e) => {
          if (__DEV__) console.warn("[SageContext] Failed to delete old photo:", e);
        });
      }
      const next = { ...prev, photoUri: uri };
      persistPrivateJson(FILES.profile, next, "photo");
      return next;
    });
  }, []);

  const clearAllLocalData = useCallback(async () => {
    const freshConversation = createChatConversation();
    await clearPrivateStorage();
    await Promise.all([
      AsyncStorage.removeItem(KEYS.mood).catch(() => {}),
      AsyncStorage.removeItem(KEYS.journal).catch(() => {}),
      AsyncStorage.removeItem(KEYS.challenges).catch(() => {}),
      AsyncStorage.removeItem(KEYS.chatLegacy).catch(() => {}),
      AsyncStorage.removeItem(KEYS.chatConversations).catch(() => {}),
      AsyncStorage.removeItem(KEYS.chatActive).catch(() => {}),
      AsyncStorage.removeItem(KEYS.sleep).catch(() => {}),
      AsyncStorage.removeItem(KEYS.profile).catch(() => {}),
    ]);

    setMoodEntries([]);
    setJournalEntries([]);
    setChallengeEntries([]);
    setSleepEntries([]);
    setUserProfile({ name: "", photoUri: null });
    setChatConversations([freshConversation]);
    setActiveChatId(freshConversation.id);
    persistChats([freshConversation], freshConversation.id);
    refreshRemindersIfNeeded(null).catch(() => {});
  }, [persistChats]);

  const avgMood =
    moodEntries.length > 0
      ? Math.round((moodEntries.reduce((s, e) => s + e.mood, 0) / moodEntries.length) * 10) / 10
      : 0;

  const activeConversation =
    chatConversations.find((conversation) => conversation.id === activeChatId) ?? chatConversations[0] ?? null;
  const chatMessages = activeConversation?.messages ?? [];
  const dayStreak = calcStreak(moodEntries);
  const totalEntries = moodEntries.length + journalEntries.length + challengeEntries.length;

  return (
    <SageContext.Provider
      value={{
        moodEntries,
        journalEntries,
        challengeEntries,
        chatMessages,
        chatConversations,
        activeChatId: activeConversation?.id ?? activeChatId,
        sleepEntries,
        userProfile,
        addMoodEntry,
        addJournalEntry,
        addAudioJournalEntry,
        deleteJournalEntry,
        addChallengeEntry,
        addChatMessage,
        startNewChat,
        openChatConversation,
        addSleepEntry,
        setUserName,
        setUserPhoto,
        clearAllLocalData,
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
