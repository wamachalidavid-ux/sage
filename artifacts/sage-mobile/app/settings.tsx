import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import * as SecureStore from "expo-secure-store";
import { router } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  REMINDERS_KEY,
  requestNotificationPermissions,
  scheduleHourlyReminders,
  cancelHourlyReminders,
} from "@/services/NotificationService";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/context/ThemeContext";
import { useSage } from "@/context/SageContext";
import { useAppLock } from "@/context/AppLockContext";
import { useColors } from "@/hooks/useColors";
import { THEMES } from "@/constants/themes";
import { copyIntoPrivateMedia } from "@/utils/privateStorage";
import { LEGAL_DOCUMENT_LIST, LegalDocumentSlug } from "@/constants/legalDocuments";
import { OWNER_EMAIL, submitFeedbackToOwner } from "@/services/ownerIntake";
import { deleteCurrentAccount } from "@/services/accountDeletion";
import { setOnboardedStatus } from "@/utils/onboardingStatus";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { supabase } from "@/lib/supabase";

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { themeId, setThemeId } = useTheme();
  const {
    userProfile,
    setUserName,
    setUserPhoto,
    clearAllLocalData,
    avgMood,
    dayStreak,
    totalEntries,
  } = useSage();
  const { lockEnabled, lockType, enablePinLock, enableBiometricLock, disableLock } = useAppLock();

  const topPad = Platform.OS === "web" ? 16 : insets.top + 16;
  const bottomPad = Platform.OS === "web" ? 40 : insets.bottom + 24;

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(userProfile.name);
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [remindersLoading, setRemindersLoading] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(REMINDERS_KEY).then((v) => setRemindersEnabled(v === "1"));
  }, []);

  async function handleToggleReminders(val: boolean) {
    if (Platform.OS === "web") {
      Alert.alert("Not supported", "Notifications require a native device.");
      return;
    }
    setRemindersLoading(true);
    try {
      if (val) {
        const granted = await requestNotificationPermissions();
        if (!granted) {
          Alert.alert(
            "Permission needed",
            "Please enable notifications for Sage in your device Settings to receive mindful reminders."
          );
          return;
        }
        await scheduleHourlyReminders(userProfile.name);
        await AsyncStorage.setItem(REMINDERS_KEY, "1");
        setRemindersEnabled(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        await cancelHourlyReminders();
        await AsyncStorage.setItem(REMINDERS_KEY, "0");
        setRemindersEnabled(false);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } finally {
      setRemindersLoading(false);
    }
  }
  const [feedback, setFeedback] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [feedbackSending, setFeedbackSending] = useState(false);
  const [feedbackFocused, setFeedbackFocused] = useState(false);
  const [accountDeleting, setAccountDeleting] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  // PIN setup state
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinStep, setPinStep] = useState<"enter" | "confirm">("enter");
  const [pinError, setPinError] = useState("");

  async function pickPhoto() {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Permission needed", "Please allow access to your photo library in Settings.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: "images",
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]) {
        const privatePhotoUri = await copyIntoPrivateMedia(result.assets[0].uri, "profile_photo", "jpg");
        setUserPhoto(privatePhotoUri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch {
      Alert.alert("Error", "Could not open photo library.");
    }
  }

  function saveName() {
    setUserName(nameInput.trim());
    setEditingName(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  async function submitFeedback() {
    const message = feedback.trim();
    if (!message || feedbackSending) return;

    setFeedbackSending(true);
    try {
      const result = await submitFeedbackToOwner(message, {
        source: "settings_feedback",
        profileName: userProfile.name,
        themeId,
      });

      setFeedback("");
      setFeedbackSent(true);
      setTimeout(() => setFeedbackSent(false), 3000);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      if (result.delivery === "mail-client") {
        Alert.alert(
          "Email draft ready",
          `We opened your email app with the feedback addressed to ${OWNER_EMAIL}. Send it there to finish delivery.`
        );
      }
    } catch {
      Alert.alert(
        "Could not send feedback",
        `We could not hand off your message right now. Please try again in a moment or email ${OWNER_EMAIL} directly.`
      );
    } finally {
      setFeedbackSending(false);
    }
  }

  function startPinSetup() {
    setNewPin("");
    setConfirmPin("");
    setPinStep("enter");
    setPinError("");
    setShowPinSetup(true);
  }

  async function handleSavePin() {
    if (pinStep === "enter") {
      if (newPin.length !== 4) {
        setPinError("PIN must be exactly 4 digits.");
        return;
      }
      setPinStep("confirm");
      setPinError("");
    } else {
      if (confirmPin.length !== 4) {
        setPinError("Please enter the same 4-digit PIN again.");
        return;
      }
      if (confirmPin !== newPin) {
        setPinError("PINs don't match. Try again.");
        setConfirmPin("");
        return;
      }
      await enablePinLock(newPin);
      setShowPinSetup(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }

  async function handleEnableBiometric() {
    if (Platform.OS === "web") {
      Alert.alert("Not supported", "Biometric authentication requires a native device.");
      return;
    }
    try {
      const LocalAuth = await import("expo-local-authentication");
      const supported = await LocalAuth.isEnrolledAsync();
      if (!supported) {
        Alert.alert("Not set up", "No biometric credentials are enrolled on this device. Set up Face ID or fingerprint in your device settings first.");
        return;
      }
      await enableBiometricLock();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      Alert.alert("Unavailable", "Biometric authentication is not available on this device.");
    }
  }

  async function handleDisableLock() {
    await disableLock();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  function focusFeedbackField() {
    setFeedbackFocused(true);
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 140);
  }

  function openLegalDoc(slug: LegalDocumentSlug) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(`/legal/${slug}` as never);
  }

  async function runDeleteLocalData() {
    await clearAllLocalData();
    await Promise.all([
      SecureStore.deleteItemAsync("sage_auth_email").catch(() => {}),
      SecureStore.deleteItemAsync("sage_auth_password").catch(() => {}),
      SecureStore.deleteItemAsync("sage_auth_name").catch(() => {}),
      AsyncStorage.removeItem("sage_profile").catch(() => {}),
      AsyncStorage.removeItem("sage_onboarding_prefs").catch(() => {}),
    ]);
    setNameInput("");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert("Local data deleted", "Your private journals, check-ins, sleep logs, chat history, and profile media were removed from this device.");
  }

  async function runDeleteAccount() {
    setAccountDeleting(true);
    try {
      await deleteCurrentAccount();
      await Promise.all([
        supabase.auth.signOut().catch(() => {}),
        cancelHourlyReminders().catch(() => {}),
      ]);
      await clearAllLocalData();
      await Promise.all([
        SecureStore.deleteItemAsync("sage_auth_email").catch(() => {}),
        SecureStore.deleteItemAsync("sage_auth_password").catch(() => {}),
        SecureStore.deleteItemAsync("sage_auth_name").catch(() => {}),
        AsyncStorage.removeItem("sage_profile").catch(() => {}),
        AsyncStorage.removeItem("sage_onboarding_prefs").catch(() => {}),
        AsyncStorage.removeItem("sage_legal_consent").catch(() => {}),
        AsyncStorage.removeItem("sage_auth_rate_limit").catch(() => {}),
        AsyncStorage.removeItem(REMINDERS_KEY).catch(() => {}),
      ]);
      await disableLock().catch(() => {});
      useOnboardingStore.getState().resetAll();
      await setOnboardedStatus(false);
      router.replace("/");
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : "We could not delete your account right now. Please try again shortly.";
      Alert.alert("Could not delete account", message);
    } finally {
      setAccountDeleting(false);
    }
  }

  function handleDeleteLocalData() {
    const message =
      "This removes local journals, check-ins, sleep entries, private media, chat history, and profile details stored on this device. Your account itself will not be deleted.";

    if (Platform.OS === "web") {
      if (window.confirm(message)) {
        runDeleteLocalData().catch(() => {
          Alert.alert("Could not delete data", "Please try again.");
        });
      }
      return;
    }

    Alert.alert("Delete local data", message, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          runDeleteLocalData().catch(() => {
            Alert.alert("Could not delete data", "Please try again.");
          });
        },
      },
    ]);
  }

  function handleDeleteAccount() {
    const message =
      "This permanently deletes your Sage account and clears local journals, check-ins, chats, sleep logs, reminders, and private media from this device.";

    if (Platform.OS === "web") {
      if (window.confirm(message)) {
        void runDeleteAccount();
      }
      return;
    }

    Alert.alert("Delete account", message, [
      { text: "Cancel", style: "cancel" },
      {
        text: accountDeleting ? "Deleting..." : "Delete account",
        style: "destructive",
        onPress: () => {
          void runDeleteAccount();
        },
      },
    ]);
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad, borderBottomColor: colors.border }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          <Feather name="x" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
          Settings
        </Text>
        <View style={{ width: 22 }} />
      </View>

      <KeyboardAvoidingView
        style={styles.contentWrap}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? topPad + 12 : 18}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: feedbackFocused ? bottomPad + 260 : bottomPad },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        >

        {/* ── Account ─────────────────────────────── */}
        <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
          ACCOUNT
        </Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable onPress={pickPhoto} style={styles.avatarWrap}>
            {userProfile.photoUri ? (
              <Image source={{ uri: userProfile.photoUri }} style={styles.avatarPhoto} />
            ) : (
              <View style={[styles.avatarCircle, { backgroundColor: colors.primary }]}>
                <Feather name="user" size={28} color="#fff" />
              </View>
            )}
            <View style={[styles.avatarEditBadge, { backgroundColor: colors.primary }]}>
              <Feather name="camera" size={11} color="#fff" />
            </View>
          </Pressable>

          {editingName ? (
            <View style={styles.nameEdit}>
              <TextInput
                style={[styles.nameInput, { color: colors.foreground, borderColor: colors.border, fontFamily: "Inter_400Regular" }]}
                value={nameInput}
                onChangeText={setNameInput}
                placeholder="Your name"
                placeholderTextColor={colors.mutedForeground}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={saveName}
              />
              <Pressable onPress={saveName} style={[styles.saveNameBtn, { backgroundColor: colors.primary }]}>
                <Text style={[styles.saveNameTxt, { fontFamily: "Inter_600SemiBold" }]}>Save</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={() => setEditingName(true)} style={styles.nameRow}>
              <View>
                <Text style={[styles.userName, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                  {userProfile.name || "Set your name"}
                </Text>
                <Text style={[styles.userSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                  Tap to edit
                </Text>
              </View>
              <Feather name="edit-2" size={16} color={colors.mutedForeground} />
            </Pressable>
          )}

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <View style={styles.profileStats}>
            {[
              { label: "Streak", value: `${dayStreak}d` },
              { label: "Entries", value: String(totalEntries) },
              { label: "Avg Mood", value: avgMood > 0 ? avgMood.toFixed(1) : "—" },
            ].map((s) => (
              <View key={s.label} style={styles.profileStat}>
                <Text style={[styles.profileStatVal, { color: colors.primary, fontFamily: "Inter_700Bold" }]}>{s.value}</Text>
                <Text style={[styles.profileStatLbl, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>{s.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ── Theme ─────────────────────────────────── */}
        <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
          THEME
        </Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.themeHint, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Choose a colour palette that feels right for you.
          </Text>
          <View style={styles.themeGrid}>
            {THEMES.map((t) => {
              const active = themeId === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => {
                    setThemeId(t.id);
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  }}
                  style={({ pressed }) => [
                    styles.themeChip,
                    {
                      backgroundColor: t.tokens.card,
                      borderColor: active ? t.tokens.primary : t.tokens.border,
                      borderWidth: active ? 2 : 1,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  {/* Color preview bar at top */}
                  <View style={[styles.themeColorBar, { backgroundColor: t.tokens.primary }]}>
                    <Text style={styles.themeEmoji}>{t.emoji}</Text>
                  </View>
                  {/* Name row */}
                  <View style={styles.themeChipBottom}>
                    <Text
                      style={[styles.themeChipName, { color: t.tokens.foreground, fontFamily: "Inter_600SemiBold" }]}
                      numberOfLines={1}
                    >
                      {t.name}
                    </Text>
                    {active && (
                      <View style={[styles.themeCheck, { backgroundColor: t.tokens.primary }]}>
                        <Feather name="check" size={9} color="#fff" />
                      </View>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* ── Insights ──────────────────────────────── */}
        <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
          INSIGHTS
        </Text>
        <Pressable
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.push("/insights"); }}
          style={({ pressed }) => [
            styles.card,
            styles.insightsBtn,
            { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <View style={[styles.insightsBadge, { backgroundColor: colors.primary + "18" }]}>
            <Feather name="bar-chart-2" size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.insightsBtnTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
              View Full Insights
            </Text>
            <Text style={[styles.insightsBtnSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
              Mood trends, journal summaries, activity logs and more
            </Text>
          </View>
          <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
        </Pressable>

        {/* ── App Lock ──────────────────────────────── */}
        <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
          APP LOCK
        </Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.lockHint, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Protect your Sage data with a PIN or biometric authentication. The lock screen will appear every time the app is opened.
          </Text>

          {lockEnabled ? (
            <View style={styles.lockActiveWrap}>
              <View style={[styles.lockActiveBadge, { backgroundColor: colors.primary + "18" }]}>
                <Feather name="shield" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.lockActiveTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                  App Lock Active
                </Text>
                <Text style={[styles.lockActiveSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                  {lockType === "pin" ? "Secured with a PIN" : "Secured with biometrics"}
                </Text>
              </View>
              <Pressable
                onPress={handleDisableLock}
                style={({ pressed }) => [
                  styles.lockDisableBtn,
                  { borderColor: colors.destructive, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Text style={[styles.lockDisableTxt, { color: colors.destructive, fontFamily: "Inter_500Medium" }]}>
                  Disable
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.lockOptionsWrap}>
              <Pressable
                onPress={startPinSetup}
                style={({ pressed }) => [
                  styles.lockOption,
                  { backgroundColor: colors.muted, borderColor: colors.border, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <View style={[styles.lockOptionIcon, { backgroundColor: colors.primary + "22" }]}>
                  <Feather name="lock" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.lockOptionTitle, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>
                    Set a PIN
                  </Text>
                  <Text style={[styles.lockOptionSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                    4-digit passcode
                  </Text>
                </View>
                <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
              </Pressable>

              <Pressable
                onPress={handleEnableBiometric}
                style={({ pressed }) => [
                  styles.lockOption,
                  { backgroundColor: colors.muted, borderColor: colors.border, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <View style={[styles.lockOptionIcon, { backgroundColor: colors.primary + "22" }]}>
                  <Feather name="user-check" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.lockOptionTitle, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>
                    Use Biometrics
                  </Text>
                  <Text style={[styles.lockOptionSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                    Face ID or fingerprint
                  </Text>
                </View>
                <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
              </Pressable>
            </View>
          )}

          {/* PIN setup form */}
          {showPinSetup && (
            <View style={[styles.pinSetupWrap, { backgroundColor: colors.muted, borderColor: colors.border }]}>
              <Text style={[styles.pinSetupTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                {pinStep === "enter" ? "Create a PIN" : "Confirm your PIN"}
              </Text>
              <Text style={[styles.pinSetupSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                {pinStep === "enter" ? "Enter 4 digits" : "Enter the same 4 digits again"}
              </Text>
              <TextInput
                style={[styles.pinInput, { backgroundColor: colors.card, borderColor: pinError ? colors.destructive : colors.border, color: colors.foreground, fontFamily: "Inter_500Medium" }]}
                value={pinStep === "enter" ? newPin : confirmPin}
                onChangeText={(v) => {
                  const clean = v.replace(/[^0-9]/g, "").slice(0, 4);
                  if (pinStep === "enter") setNewPin(clean);
                  else setConfirmPin(clean);
                  setPinError("");
                }}
                keyboardType="number-pad"
                secureTextEntry
                placeholder="••••"
                placeholderTextColor={colors.mutedForeground}
                maxLength={4}
                autoFocus
              />
              {pinError ? (
                <Text style={[styles.pinError, { color: colors.destructive, fontFamily: "Inter_400Regular" }]}>
                  {pinError}
                </Text>
              ) : null}
              <View style={styles.pinBtns}>
                <Pressable
                  onPress={() => { setShowPinSetup(false); setPinError(""); }}
                  style={[styles.pinCancelBtn, { borderColor: colors.border }]}
                >
                  <Text style={[styles.pinCancelTxt, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleSavePin}
                  style={[styles.pinSaveBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={[styles.pinSaveTxt, { fontFamily: "Inter_600SemiBold" }]}>
                    {pinStep === "enter" ? "Next" : "Save PIN"}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        {/* ── Reminders ─────────────────────────────── */}
        <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
          REMINDERS
        </Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.reminderRow}>
            <View style={[styles.reminderIcon, { backgroundColor: colors.primary + "18" }]}>
              <Feather name="bell" size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.reminderTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                Hourly Mindful Reminders
              </Text>
              <Text style={[styles.reminderSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                A personalised quote on your lock screen every hour
              </Text>
            </View>
            <Switch
              value={remindersEnabled}
              onValueChange={handleToggleReminders}
              disabled={remindersLoading}
              trackColor={{ false: colors.muted, true: colors.primary + "80" }}
              thumbColor={remindersEnabled ? colors.primary : colors.mutedForeground}
              ios_backgroundColor={colors.muted}
            />
          </View>
          {remindersEnabled && (
            <View style={[styles.reminderActive, { borderTopColor: colors.border }]}>
              <Feather name="check-circle" size={13} color={colors.primary} />
              <Text style={[styles.reminderActiveTxt, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                {userProfile.name
                  ? `Quotes personalised for ${userProfile.name} · next arrives at the top of the hour`
                  : "Quotes scheduled · next arrives at the top of the hour"}
              </Text>
            </View>
          )}
        </View>

        {/* ── Feedback ──────────────────────────────── */}
        <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
          PRIVACY & LEGAL
        </Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.legalHint, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Review how Sage handles private storage, limited AI processing, optional support sharing, and account use.
          </Text>
          {LEGAL_DOCUMENT_LIST.map((doc, index) => (
            <Pressable
              key={doc.slug}
              onPress={() => openLegalDoc(doc.slug)}
              style={({ pressed }) => [
                styles.legalRow,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                { opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <View style={[styles.legalIcon, { backgroundColor: colors.primary + "18" }]}>
                <Feather name="file-text" size={16} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.legalTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
                  {doc.title}
                </Text>
              </View>
              <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
            </Pressable>
          ))}
        </View>

        <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
          DATA CONTROL
        </Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.deleteHint, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Permanently remove your Sage account and clear app data when you no longer want to use the service.
          </Text>
          <Pressable
            onPress={handleDeleteAccount}
            style={({ pressed }) => [
              styles.deleteRow,
              {
                backgroundColor: colors.destructive + "18",
                borderColor: colors.destructive,
                opacity: pressed || accountDeleting ? 0.8 : 1,
              },
            ]}
            disabled={accountDeleting}
          >
            <View style={[styles.deleteIcon, { backgroundColor: colors.destructive + "24" }]}>
              <Feather name="user-x" size={16} color={colors.destructive} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.deleteTitle, { color: colors.destructive, fontFamily: "Inter_600SemiBold" }]}>
                {accountDeleting ? "Deleting account..." : "Delete Account"}
              </Text>
              <Text style={[styles.deleteSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                Remove your Sage account and related stored records
              </Text>
            </View>
          </Pressable>
          <Text style={[styles.deleteHint, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Remove private records stored on this device without deleting your account.
          </Text>
          <Pressable
            onPress={handleDeleteLocalData}
            style={({ pressed }) => [
              styles.deleteRow,
              { backgroundColor: colors.destructive + "12", borderColor: colors.destructive, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <View style={[styles.deleteIcon, { backgroundColor: colors.destructive + "20" }]}>
              <Feather name="trash-2" size={16} color={colors.destructive} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.deleteTitle, { color: colors.destructive, fontFamily: "Inter_600SemiBold" }]}>
                Delete Local Data
              </Text>
              <Text style={[styles.deleteSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                Journals, check-ins, chat history, sleep logs, and private media
              </Text>
            </View>
          </Pressable>
        </View>

        <Text style={[styles.groupTitle, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
          FEEDBACK
        </Text>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.feedbackHint, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Share any thoughts, suggestions or issues. Your message, app version, and basic account details are sent to {OWNER_EMAIL}.
          </Text>
          <TextInput
            style={[styles.feedbackInput, { backgroundColor: colors.muted, borderColor: colors.border, color: colors.foreground, fontFamily: "Inter_400Regular" }]}
            placeholder="What's on your mind?"
            placeholderTextColor={colors.mutedForeground}
            value={feedback}
            onChangeText={setFeedback}
            onFocus={focusFeedbackField}
            onBlur={() => setFeedbackFocused(false)}
            multiline
            textAlignVertical="top"
            returnKeyType="default"
            blurOnSubmit={false}
          />
          <Pressable
            onPress={submitFeedback}
            style={({ pressed }) => [
              styles.feedbackBtn,
              {
                backgroundColor: feedback.trim() && !feedbackSending ? colors.primary : colors.muted,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
            disabled={!feedback.trim() || feedbackSending}
          >
            <Feather
              name={feedbackSent ? "check" : feedbackSending ? "clock" : "send"}
              size={15}
              color={feedback.trim() && !feedbackSending ? "#fff" : colors.mutedForeground}
            />
            <Text
              style={[
                styles.feedbackBtnTxt,
                {
                  color: feedback.trim() && !feedbackSending ? "#fff" : colors.mutedForeground,
                  fontFamily: "Inter_600SemiBold",
                },
              ]}
            >
              {feedbackSent ? "Thank you!" : feedbackSending ? "Sending..." : "Send Feedback"}
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.versionTxt, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          Sage · v1.0.0
        </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  contentWrap: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 17 },
  scroll: { paddingHorizontal: 20, gap: 12, paddingTop: 20 },
  groupTitle: { fontSize: 11, letterSpacing: 1, marginTop: 8 },
  card: { borderRadius: 16, borderWidth: 1, padding: 18, gap: 14 },
  avatarWrap: {
    alignSelf: "center",
    position: "relative",
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarPhoto: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  avatarEditBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  userName: { fontSize: 17 },
  userSub: { fontSize: 12, marginTop: 2 },
  nameEdit: { flexDirection: "row", gap: 10, alignItems: "center" },
  nameInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 15,
  },
  saveNameBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  saveNameTxt: { fontSize: 14, color: "#fff" },
  divider: { height: 1 },
  profileStats: { flexDirection: "row", justifyContent: "space-around" },
  profileStat: { alignItems: "center", gap: 4 },
  profileStatVal: { fontSize: 22 },
  profileStatLbl: { fontSize: 11 },
  themeHint: { fontSize: 13, lineHeight: 18 },
  themeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "center",
  },
  themeChip: {
    width: "47%",
    flexDirection: "column",
    borderRadius: 18,
    overflow: "hidden",
  },
  themeColorBar: {
    height: 68,
    alignItems: "center",
    justifyContent: "center",
  },
  themeEmoji: { fontSize: 26 },
  themeChipBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  themeChipName: { fontSize: 12, flex: 1 },
  themeCheck: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 6,
  },
  // ── Insights button ─────────────────────────────
  insightsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 16,
  },
  insightsBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  insightsBtnTitle: { fontSize: 15 },
  insightsBtnSub: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  // ── App lock ─────────────────────────────────────
  lockHint: { fontSize: 13, lineHeight: 19 },
  lockActiveWrap: { flexDirection: "row", alignItems: "center", gap: 12 },
  lockActiveBadge: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  lockActiveTitle: { fontSize: 14 },
  lockActiveSub: { fontSize: 12, marginTop: 2 },
  lockDisableBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  lockDisableTxt: { fontSize: 13 },
  lockOptionsWrap: { gap: 10 },
  lockOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  lockOptionIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  lockOptionTitle: { fontSize: 14 },
  lockOptionSub: { fontSize: 11, marginTop: 2 },
  pinSetupWrap: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  pinSetupTitle: { fontSize: 15, textAlign: "center" },
  pinSetupSub: { fontSize: 12, textAlign: "center" },
  pinInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 22,
    letterSpacing: 10,
    textAlign: "center",
  },
  pinError: { fontSize: 12, textAlign: "center" },
  pinBtns: { flexDirection: "row", gap: 10 },
  pinCancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, alignItems: "center" },
  pinCancelTxt: { fontSize: 14 },
  pinSaveBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: "center" },
  pinSaveTxt: { fontSize: 14, color: "#fff" },
  // ── Reminders ─────────────────────────────────────
  reminderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  reminderIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  reminderTitle: { fontSize: 14 },
  reminderSub: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  reminderActive: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    paddingTop: 10,
    marginTop: 2,
    borderTopWidth: 1,
  },
  reminderActiveTxt: { fontSize: 12, flex: 1, lineHeight: 16 },
  legalHint: { fontSize: 13, lineHeight: 18 },
  legalRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
  },
  legalIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  legalTitle: { fontSize: 14 },
  legalSub: { fontSize: 12, marginTop: 2 },
  deleteHint: { fontSize: 13, lineHeight: 18 },
  deleteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  deleteIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteTitle: { fontSize: 14 },
  deleteSub: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  // ── Feedback ─────────────────────────────────────
  feedbackHint: { fontSize: 13, lineHeight: 18 },
  feedbackInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    minHeight: 100,
  },
  feedbackBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
  },
  feedbackBtnTxt: { fontSize: 14 },
  versionTxt: { fontSize: 11, textAlign: "center", marginTop: 8 },
});
