import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const ONBOARDED_VALUE = "true";

export type SageVoice = "gentle" | "direct" | "philosophical";
export type HabitAnchor = "wake-up" | "coffee" | "commute" | "";

export interface OnboardingState {
  step: number;

  email: string;
  userId: string;
  authSent: boolean;

  selectedValues: string[];

  pin: string;
  pinConfirm: string;
  pinPhase: "enter" | "confirm";
  masterKey: CryptoKey | null;
  biometricEnabled: boolean;
  agreedToCryptoWarning: boolean;
  isDerivingKey: boolean;

  habitAnchor: HabitAnchor;
  dndStart: string;
  dndEnd: string;

  sageVoice: SageVoice;
  memoryOptIn: boolean;
  agreedToClinicalDisclaimer: boolean;
  clinicalConsentTimestamp: string | null;

  nextStep: () => void;
  prevStep: () => void;
  setEmail: (v: string) => void;
  setUserId: (v: string) => void;
  setAuthSent: (v: boolean) => void;
  toggleValue: (v: string) => void;
  appendPin: (digit: string) => void;
  deletePin: () => void;
  setPinPhase: (phase: "enter" | "confirm") => void;
  clearPinConfirm: () => void;
  resetPin: () => void;
  setMasterKey: (key: CryptoKey | null) => void;
  setBiometricEnabled: (v: boolean) => void;
  setAgreedToCryptoWarning: (v: boolean) => void;
  setIsDerivingKey: (v: boolean) => void;
  setHabitAnchor: (v: HabitAnchor) => void;
  setDndStart: (v: string) => void;
  setDndEnd: (v: string) => void;
  setSageVoice: (v: SageVoice) => void;
  setMemoryOptIn: (v: boolean) => void;
  setAgreedToClinicalDisclaimer: (v: boolean) => void;
  complete: (onComplete: () => void) => Promise<void>;
  resetAll: () => void;
}

const initialState = {
  step: 1,
  email: "",
  userId: "",
  authSent: false,
  selectedValues: [] as string[],
  pin: "",
  pinConfirm: "",
  pinPhase: "enter" as const,
  masterKey: null as CryptoKey | null,
  biometricEnabled: false,
  agreedToCryptoWarning: false,
  isDerivingKey: false,
  habitAnchor: "" as HabitAnchor,
  dndStart: "22:00",
  dndEnd: "07:00",
  sageVoice: "gentle" as SageVoice,
  memoryOptIn: false,
  agreedToClinicalDisclaimer: false,
  clinicalConsentTimestamp: null as string | null,
};

export const useOnboardingStore = create<OnboardingState>((set, get) => ({
  ...initialState,

  nextStep: () => set((s) => ({ step: s.step + 1 })),
  prevStep: () => set((s) => ({ step: Math.max(1, s.step - 1) })),

  setEmail: (v) => set({ email: v }),
  setUserId: (v) => set({ userId: v }),
  setAuthSent: (v) => set({ authSent: v }),

  toggleValue: (v) =>
    set((s) => ({
      selectedValues: s.selectedValues.includes(v)
        ? s.selectedValues.filter((x) => x !== v)
        : [...s.selectedValues, v],
    })),

  appendPin: (digit) =>
    set((s) => {
      if (s.pinPhase === "enter" && s.pin.length < 4) {
        return { pin: s.pin + digit };
      }
      if (s.pinPhase === "confirm" && s.pinConfirm.length < 4) {
        return { pinConfirm: s.pinConfirm + digit };
      }
      return {};
    }),

  deletePin: () =>
    set((s) => {
      if (s.pinPhase === "enter") return { pin: s.pin.slice(0, -1) };
      return { pinConfirm: s.pinConfirm.slice(0, -1) };
    }),

  setPinPhase: (phase) => set({ pinPhase: phase }),
  clearPinConfirm: () => set({ pinConfirm: "" }),
  resetPin: () => set({ pin: "", pinConfirm: "", pinPhase: "enter" }),
  setMasterKey: (key) => set({ masterKey: key }),
  setBiometricEnabled: (v) => set({ biometricEnabled: v }),
  setAgreedToCryptoWarning: (v) => set({ agreedToCryptoWarning: v }),
  setIsDerivingKey: (v) => set({ isDerivingKey: v }),

  setHabitAnchor: (v) => set({ habitAnchor: v }),
  setDndStart: (v) => set({ dndStart: v }),
  setDndEnd: (v) => set({ dndEnd: v }),

  setSageVoice: (v) => set({ sageVoice: v }),
  setMemoryOptIn: (v) => set({ memoryOptIn: v }),
  setAgreedToClinicalDisclaimer: (v) => {
    const ts = v ? new Date().toISOString() : null;
    set({ agreedToClinicalDisclaimer: v, clinicalConsentTimestamp: ts });
  },

  complete: async (onComplete) => {
    const s = get();
    const prefs = {
      email: s.email,
      values: s.selectedValues,
      biometricEnabled: s.biometricEnabled,
      habitAnchor: s.habitAnchor,
      dndStart: s.dndStart,
      dndEnd: s.dndEnd,
      sageVoice: s.sageVoice,
      memoryOptIn: s.memoryOptIn,
      clinicalConsentTimestamp: s.clinicalConsentTimestamp,
    };
    await AsyncStorage.multiSet([
      ["sage_onboarded", ONBOARDED_VALUE],
      ["sage_onboarding_prefs", JSON.stringify(prefs)],
    ]);
    onComplete();
  },
  resetAll: () => set({ ...initialState }),
}));

export async function deriveMasterKey(
  pin: string,
  salt: string
): Promise<CryptoKey | null> {
  try {
    const encoder = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      encoder.encode(pin),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    return await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: encoder.encode(salt || "sage-default-salt"),
        iterations: 200_000,
        hash: "SHA-256",
      },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  } catch {
    return null;
  }
}
