import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { fetch } from "expo/fetch";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChatConversation, ChatMessage, useSage } from "@/context/SageContext";
import { useColors } from "@/hooks/useColors";
import { getAuthenticatedFunctionHeaders, supabaseConfigured, supabaseUrl } from "@/lib/supabase";

const OPENING_MESSAGE = "Hi, I'm Sage - your reflection companion. How are you feeling right now? You can tell me anything.";

const SUGGESTIONS = [
  "I'm feeling anxious today",
  "I need some motivation",
  "Help me reframe a negative thought",
  "I'm struggling to sleep",
  "I feel overwhelmed",
  "I want to practice gratitude",
];

function sanitize(value: string): string {
  return value
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/on\w+\s*=/gi, "")
    .replace(/<iframe/gi, "")
    .replace(/data:text\/html/gi, "")
    .replace(/\s{4,}/g, "   ")
    .trim()
    .slice(0, 1000);
}

function withAlpha(color: string, alpha: number) {
  if (!color.startsWith("#")) return color;
  let value = color.slice(1);
  if (value.length === 3) {
    value = value.split("").map((part) => part + part).join("");
  }
  const int = Number.parseInt(value, 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function apiUrl(path: string): string {
  const explicit = process.env.EXPO_PUBLIC_API_BASE?.trim().replace(/\/+$/, "");
  const domain = process.env.EXPO_PUBLIC_DOMAIN?.trim();
  const base = explicit || (domain ? `https://${domain}` : "");
  if (!base) return "";

  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (base.endsWith("/api") && cleanPath.startsWith("/api/")) {
    return `${base}${cleanPath.slice(4)}`;
  }
  return `${base}${cleanPath}`;
}

async function requestSageReply(
  messages: { role: "user" | "assistant"; content: string }[],
  signal: AbortSignal
): Promise<string> {
  if (supabaseConfigured) {
    const headers = await getAuthenticatedFunctionHeaders();
    const response = await fetch(`${supabaseUrl}/functions/v1/sage-chat`, {
      method: "POST",
      headers,
      body: JSON.stringify({ messages }),
      signal,
    });

    const data = (await response.json().catch(() => ({}))) as { reply?: string; error?: string };
    if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
    const reply = typeof data.reply === "string" ? data.reply.trim() : "";
    if (reply) return reply;
    throw new Error("Sage returned an empty response.");
  }

  const url = apiUrl("/api/chat");
  if (!url) return "";

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
    signal,
  });

  const data = (await response.json().catch(() => ({}))) as { reply?: string; error?: string };
  if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
  if (data.error) throw new Error(data.error);
  return data.reply?.trim() || "";
}

function conversationPreview(conversation: ChatConversation): string {
  const latestUser = [...conversation.messages].reverse().find((message) => message.role === "user");
  const latestMessage = latestUser ?? conversation.messages[conversation.messages.length - 1];
  if (!latestMessage?.content) return "New chat";
  const clean = latestMessage.content.replace(/\s+/g, " ").trim();
  return clean.length > 48 ? `${clean.slice(0, 48).trim()}...` : clean;
}

function conversationDateLabel(value: string): string {
  const date = new Date(value);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  return sameDay
    ? date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const TypingDots = memo(function TypingDots({ color }: { color: string }) {
  const dots = [
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
    useRef(new Animated.Value(0)).current,
  ];

  useEffect(() => {
    const loops = dots.map((anim, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 200),
          Animated.timing(anim, { toValue: -5, duration: 280, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0, duration: 280, useNativeDriver: true }),
          Animated.delay(500),
        ])
      )
    );
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [dots]);

  return (
    <View style={typingStyles.row}>
      {dots.map((anim, index) => (
        <Animated.View
          key={index}
          style={[typingStyles.dot, { backgroundColor: color, transform: [{ translateY: anim }] }]}
        />
      ))}
    </View>
  );
});

const typingStyles = StyleSheet.create({
  row: { flexDirection: "row", gap: 5, alignItems: "center", paddingVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});

const Bubble = memo(function Bubble({
  msg,
  accent,
  surface,
  border,
  textColor,
}: {
  msg: ChatMessage;
  accent: string;
  surface: string;
  border: string;
  textColor: string;
}) {
  const isUser = msg.role === "user";
  return (
    <View style={[bubbleStyles.row, isUser ? bubbleStyles.userRow : bubbleStyles.sageRow]}>
      {!isUser && (
        <View style={[bubbleStyles.avatarWrap, { backgroundColor: withAlpha(accent, 0.18), borderColor: withAlpha(accent, 0.35) }]}>
          <Image source={require("@/assets/images/sage-logo.png")} style={bubbleStyles.avatarImg} resizeMode="contain" />
        </View>
      )}
      <View
        style={[
          bubbleStyles.bubble,
          isUser
            ? {
                backgroundColor: withAlpha(accent, 0.2),
                borderColor: withAlpha(accent, 0.4),
                borderBottomRightRadius: 4,
              }
            : {
                backgroundColor: surface,
                borderColor: border,
                borderBottomLeftRadius: 4,
              },
        ]}
      >
        <Text style={[bubbleStyles.text, { color: textColor }]}>{msg.content}</Text>
      </View>
    </View>
  );
});

const bubbleStyles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  userRow: { justifyContent: "flex-end" },
  sageRow: { justifyContent: "flex-start" },
  avatarWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  avatarImg: { width: 18, height: 18 },
  bubble: {
    maxWidth: "78%",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 18,
    borderWidth: 1,
  },
  text: {
    fontSize: 14,
    lineHeight: 23,
    fontFamily: "Inter_400Regular",
  },
});

const ConversationRow = memo(function ConversationRow({
  conversation,
  active,
  onPress,
  accent,
  textColor,
  mutedText,
  surface,
  border,
}: {
  conversation: ChatConversation;
  active: boolean;
  onPress: () => void;
  accent: string;
  textColor: string;
  mutedText: string;
  surface: string;
  border: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        historyStyles.item,
        {
          borderColor: active ? withAlpha(accent, 0.4) : border,
          backgroundColor: active ? withAlpha(accent, 0.12) : surface,
        },
        { opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <View style={historyStyles.itemTop}>
        <Text numberOfLines={1} style={[historyStyles.itemTitle, { color: textColor }]}>
          {conversation.title}
        </Text>
        <Text style={[historyStyles.itemTime, { color: mutedText }]}>{conversationDateLabel(conversation.updatedAt)}</Text>
      </View>
      <Text numberOfLines={2} style={[historyStyles.itemPreview, { color: mutedText }]}>
        {conversationPreview(conversation)}
      </Text>
    </Pressable>
  );
});

const historyStyles = StyleSheet.create({
  item: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 6,
  },
  itemTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  itemTitle: {
    flex: 1,
    color: "#fff",
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  itemTime: {
    color: "rgba(255,255,255,0.35)",
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  itemPreview: {
    color: "rgba(255,255,255,0.55)",
    fontSize: 12,
    lineHeight: 18,
    fontFamily: "Inter_400Regular",
  },
});

const ChatInputBar = memo(function ChatInputBar({
  onSend,
  loading,
  bottomPad,
  accent,
  foreground,
  mutedText,
  card,
  border,
}: {
  onSend: (text: string) => void;
  loading: boolean;
  bottomPad: number;
  accent: string;
  foreground: string;
  mutedText: string;
  card: string;
  border: string;
}) {
  const [value, setValue] = useState("");
  const inputRef = useRef<TextInput>(null);

  const send = useCallback(() => {
    const clean = sanitize(value);
    if (!clean || loading) return;
    onSend(clean);
    setValue("");
  }, [value, loading, onSend]);

  const canSend = !!value.trim() && !loading;

  return (
    <View style={[inputStyles.bar, { paddingBottom: bottomPad + 12, borderTopColor: border, backgroundColor: withAlpha(card, 0.96) }]}>
      <TextInput
        ref={inputRef}
        style={[inputStyles.input, { backgroundColor: withAlpha(card, 0.6), borderColor: border, color: foreground }]}
        value={value}
        onChangeText={setValue}
        placeholder="Share what's on your mind..."
        placeholderTextColor={mutedText}
        multiline
        maxLength={1000}
        returnKeyType="default"
      />
      <Pressable
        onPress={send}
        disabled={!canSend}
        style={({ pressed }) => [
          inputStyles.btn,
          {
            backgroundColor: canSend ? accent : withAlpha(border, 0.6),
            opacity: pressed ? 0.75 : 1,
            shadowColor: canSend ? accent : "transparent",
            shadowOpacity: canSend ? 0.35 : 0,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: 6 },
            elevation: canSend ? 8 : 0,
          },
        ]}
      >
        <Feather name="arrow-up" size={18} color={canSend ? "#0a0a0a" : mutedText} />
      </Pressable>
    </View>
  );
});

const inputStyles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    maxHeight: 110,
    lineHeight: 21,
  },
  btn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default function SageScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    chatMessages,
    chatConversations,
    activeChatId,
    addChatMessage,
    startNewChat,
    openChatConversation,
  } = useSage();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showSuggest, setShowSuggest] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const flatRef = useRef<FlatList<ChatMessage>>(null);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "ios" ? insets.bottom : 24;
  const activeConversation = useMemo(
    () => chatConversations.find((conversation) => conversation.id === activeChatId) ?? null,
    [activeChatId, chatConversations]
  );

  useEffect(() => {
    if (activeChatId && chatMessages.length === 0) {
      addChatMessage("sage", OPENING_MESSAGE, activeChatId);
    }
  }, [activeChatId, chatMessages.length, addChatMessage]);

  useEffect(() => {
    setShowSuggest(chatMessages.length <= 1);
    setError("");
  }, [activeChatId, chatMessages.length]);

  const scrollDown = useCallback(() => {
    setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 80);
  }, []);

  const send = useCallback(
    async (text: string) => {
      if (!activeChatId || loading) return;
      const conversationId = activeConversation?.id ?? activeChatId;
      const clean = sanitize(text);
      if (!clean) return;
      setError("");
      setShowSuggest(false);
      addChatMessage("user", clean, conversationId);
      setLoading(true);
      scrollDown();

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25_000);

      try {
        const existingMessages = activeConversation?.messages ?? chatMessages;
        const history = [...existingMessages, { id: "", role: "user" as const, content: clean, createdAt: new Date().toISOString() }]
          .map((message) => ({
            role: message.role === "sage" ? ("assistant" as const) : ("user" as const),
            content: message.content,
          }));

        const reply = await requestSageReply(history, controller.signal);
        if (!reply) throw new Error("Sage did not return a response.");
        addChatMessage("sage", reply, conversationId);
      } catch (e) {
        const message = e instanceof Error ? e.message : "";
        const isAborted = message === "Aborted" || message.includes("aborted") || message.includes("AbortError");
        const isNetwork = message.includes("Network") || message.includes("Failed to fetch") || message.includes("fetch");
        const isBusy = message.includes("429") || message.toLowerCase().includes("high traffic") || message.toLowerCase().includes("rate limit");
        setError(
          isBusy
            ? "We're experiencing high traffic. Please try again shortly."
            : isAborted
            ? "Taking a bit longer than usual. Please try again."
            : isNetwork
            ? "Can't reach Sage right now. Check your connection and try again."
            : message || "Something interrupted the conversation. Please try again."
        );
      } finally {
        clearTimeout(timer);
        setLoading(false);
        scrollDown();
      }
    },
    [activeChatId, activeConversation, chatMessages, addChatMessage, loading, scrollDown]
  );

  const handleNewChat = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    startNewChat();
    setShowSuggest(true);
    setError("");
    setHistoryOpen(false);
  }, [startNewChat]);

  const handleSelectConversation = useCallback(
    (conversationId: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      openChatConversation(conversationId);
      setHistoryOpen(false);
    },
    [openChatConversation]
  );

  const orbAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(orbAnim, { toValue: 1, duration: 2000, useNativeDriver: true }),
        Animated.timing(orbAnim, { toValue: 0, duration: 2000, useNativeDriver: true }),
      ])
    ).start();
  }, [orbAnim]);
  const orbOpacity = orbAnim.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.38] });
  const gradientColors = useMemo(
    () => [colors.background, withAlpha(colors.card, 0.96), withAlpha(colors.muted, 0.92)] as const,
    [colors.background, colors.card, colors.muted]
  );

  return (
    <LinearGradient colors={gradientColors} locations={[0, 0.55, 1]} style={styles.root}>
      <Animated.View style={[styles.orb, { opacity: orbOpacity, backgroundColor: colors.primary }]} pointerEvents="none" />

      <Modal
        visible={historyOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHistoryOpen(false)}
      >
        <Pressable style={styles.historyBackdrop} onPress={() => setHistoryOpen(false)}>
          <Pressable
            style={[
              styles.historySheet,
              { backgroundColor: withAlpha(colors.card, 0.98), borderColor: colors.border },
            ]}
            onPress={() => undefined}
          >
            <View style={styles.historyHeader}>
              <Text style={[styles.historyTitle, { color: colors.foreground }]}>Chats</Text>
              <Pressable
                onPress={handleNewChat}
                disabled={loading}
                style={({ pressed }) => [{ opacity: pressed || loading ? 0.75 : 1 }]}
              >
                <Text style={[styles.historyNew, { color: colors.primary }]}>New chat</Text>
              </Pressable>
            </View>
            <FlatList
              data={chatConversations}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.historyList}
              renderItem={({ item }) => (
                <ConversationRow
                  conversation={item}
                  active={item.id === activeConversation?.id}
                  onPress={() => handleSelectConversation(item.id)}
                  accent={colors.primary}
                  textColor={colors.foreground}
                  mutedText={colors.mutedForeground}
                  surface={withAlpha(colors.card, 0.64)}
                  border={colors.border}
                />
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View
          style={[
            styles.header,
            {
              paddingTop: topPad + 12,
              borderBottomColor: colors.border,
              backgroundColor: withAlpha(colors.background, 0.86),
            },
          ]}
        >
          <View style={styles.headerLeft}>
            <View
              style={[
                styles.avatarLg,
                {
                  borderColor: withAlpha(colors.primary, 0.45),
                  backgroundColor: withAlpha(colors.primary, 0.16),
                },
              ]}
            >
              <Image source={require("@/assets/images/sage-logo.png")} style={styles.avatarLgImg} resizeMode="contain" />
            </View>
            <View style={styles.headerMeta}>
              <Text style={[styles.headerName, { color: colors.foreground }]}>Sage</Text>
              <View style={styles.headerStatusRow}>
                <View style={[styles.statusDot, { backgroundColor: colors.primary }]} />
                <Text numberOfLines={1} style={[styles.headerSub, { color: colors.mutedForeground }]}>
                  {activeConversation?.title ?? "New chat"}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setHistoryOpen(true);
              }}
              disabled={loading}
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: withAlpha(colors.card, 0.64),
                  borderColor: colors.border,
                },
                { opacity: pressed || loading ? 0.75 : 1 },
              ]}
            >
              <Feather name="clock" size={15} color={colors.mutedForeground} />
            </Pressable>
            <Pressable
              onPress={handleNewChat}
              disabled={loading}
              style={({ pressed }) => [
                styles.newChatBtn,
                {
                  backgroundColor: withAlpha(colors.card, 0.64),
                  borderColor: colors.border,
                  shadowColor: colors.primary,
                  shadowOpacity: 0.18,
                  shadowRadius: 10,
                  shadowOffset: { width: 0, height: 4 },
                  elevation: 3,
                },
                { opacity: pressed || loading ? 0.75 : 1 },
              ]}
            >
              <Text style={[styles.newChatText, { color: colors.mutedForeground }]}>New chat</Text>
            </Pressable>
          </View>
        </View>

        <FlatList
          ref={flatRef}
          key={activeConversation?.id ?? "empty-chat"}
          data={chatMessages}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <Bubble
              msg={item}
              accent={colors.primary}
              surface={withAlpha(colors.card, 0.72)}
              border={colors.border}
              textColor={colors.foreground}
            />
          )}
          contentContainerStyle={styles.messages}
          onContentSizeChange={scrollDown}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={
            <>
              {loading && (
                <View style={styles.typingRow}>
                  <View
                    style={[
                      bubbleStyles.avatarWrap,
                      {
                        backgroundColor: withAlpha(colors.primary, 0.18),
                        borderColor: withAlpha(colors.primary, 0.35),
                      },
                    ]}
                  >
                    <Image source={require("@/assets/images/sage-logo.png")} style={bubbleStyles.avatarImg} resizeMode="contain" />
                  </View>
                  <View style={[styles.typingBubble, { backgroundColor: withAlpha(colors.card, 0.72), borderColor: colors.border }]}>
                    <TypingDots color={withAlpha(colors.foreground, 0.46)} />
                  </View>
                </View>
              )}

              {!!error && (
                <View style={[styles.errorBox, { backgroundColor: withAlpha(colors.destructive, 0.14), borderColor: withAlpha(colors.destructive, 0.35) }]}>
                  <Text style={[styles.errorText, { color: "#E07B7B" }]}>{error}</Text>
                  <Pressable onPress={() => setError("")}>
                    <Text style={[styles.errorDismiss, { color: "#E07B7B" }]}>Dismiss</Text>
                  </Pressable>
                </View>
              )}

              {showSuggest && chatMessages.length <= 1 && !loading && (
                <View style={styles.suggestWrap}>
                  <Text style={[styles.suggestLabel, { color: withAlpha(colors.mutedForeground, 0.85) }]}>Or start with a topic</Text>
                  <View style={styles.chips}>
                    {SUGGESTIONS.map((suggestion) => (
                      <Pressable
                        key={suggestion}
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          send(suggestion);
                        }}
                        style={({ pressed }) => [
                          styles.chip,
                          {
                            opacity: pressed ? 0.7 : 1,
                            backgroundColor: withAlpha(colors.primary, 0.14),
                            borderColor: withAlpha(colors.primary, 0.32),
                          },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: colors.foreground }]}>{suggestion}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </>
          }
        />

        <ChatInputBar
          key={activeConversation?.id ?? "chat-input"}
          onSend={send}
          loading={loading}
          bottomPad={bottomPad}
          accent={colors.primary}
          foreground={colors.foreground}
          mutedText={withAlpha(colors.mutedForeground, 0.9)}
          card={colors.card}
          border={colors.border}
        />
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  orb: {
    position: "absolute",
    top: -80,
    right: -60,
    width: 260,
    height: 260,
    borderRadius: 130,
    pointerEvents: "none",
  } as never,
  historyBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-start",
    paddingTop: Platform.OS === "web" ? 80 : 92,
    paddingHorizontal: 16,
  },
  historySheet: {
    maxHeight: "72%",
    borderRadius: 22,
    backgroundColor: "rgba(10,10,18,0.97)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 8,
  },
  historyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    paddingBottom: 12,
  },
  historyTitle: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  historyNew: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  historyList: {
    gap: 10,
    paddingBottom: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.07)",
    backgroundColor: "rgba(8,8,16,0.85)",
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  headerMeta: { flex: 1 },
  avatarLg: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(99,210,170,0.18)",
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarLgImg: { width: 28, height: 28 },
  headerName: { fontSize: 17, color: "#fff", fontFamily: "Inter_600SemiBold" },
  headerStatusRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  headerSub: {
    flex: 1,
    fontSize: 11,
    color: "rgba(255,255,255,0.4)",
    fontFamily: "Inter_400Regular",
  },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  newChatBtn: {
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    borderRadius: 40,
    paddingVertical: 6,
    paddingHorizontal: 13,
  },
  newChatText: { fontSize: 11, color: "rgba(255,255,255,0.4)", fontFamily: "Inter_400Regular" },
  messages: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, gap: 13 },
  typingRow: { flexDirection: "row", gap: 8, alignItems: "flex-end" },
  typingBubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomLeftRadius: 4,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.09)",
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(224,123,123,0.12)",
    borderWidth: 1,
    borderColor: "rgba(224,123,123,0.3)",
    borderRadius: 12,
    padding: 12,
    marginTop: 4,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: "#E07B7B",
    fontFamily: "Inter_400Regular",
  },
  errorDismiss: {
    fontSize: 12,
    color: "#E07B7B",
    fontFamily: "Inter_400Regular",
    textDecorationLine: "underline",
    marginLeft: 8,
  },
  suggestWrap: { marginTop: 12, alignItems: "center", gap: 10 },
  suggestLabel: {
    fontSize: 10,
    letterSpacing: 2,
    color: "rgba(255,255,255,0.3)",
    fontFamily: "Inter_500Medium",
    textTransform: "uppercase",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" },
  chip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 40,
  },
  chipText: {
    fontSize: 12,
    color: "rgba(255,255,255,0.65)",
    fontFamily: "Inter_400Regular",
  },
});
