import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Platform } from "react-native";

const LOCK_ENABLED_KEY = "sage_lock_enabled";
const LOCK_TYPE_KEY = "sage_lock_type"; // "pin" | "biometric"
const PIN_KEY = "sage_app_pin";

type LockType = "pin" | "biometric" | null;

interface AppLockContextType {
  lockEnabled: boolean;
  lockType: LockType;
  isUnlocked: boolean;
  pinLength: number;
  enablePinLock: (pin: string) => Promise<void>;
  enableBiometricLock: () => Promise<void>;
  disableLock: () => Promise<void>;
  unlock: (pin?: string) => Promise<boolean>;
  lock: () => void;
  verifyPin: (pin: string) => Promise<boolean>;
}

const AppLockContext = createContext<AppLockContextType | null>(null);

async function secureGet(key: string): Promise<string | null> {
  if (Platform.OS === "web") return AsyncStorage.getItem(key);
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function secureSet(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(key, value);
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {}
}

async function secureDelete(key: string): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.removeItem(key);
    return;
  }
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {}
}

export function AppLockProvider({ children }: { children: React.ReactNode }) {
  const [lockEnabled, setLockEnabled] = useState(false);
  const [lockType, setLockType] = useState<LockType>(null);
  const [isUnlocked, setIsUnlocked] = useState(true);
  const [pinLength, setPinLength] = useState(4);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const enabled = await AsyncStorage.getItem(LOCK_ENABLED_KEY);
        const type = (await AsyncStorage.getItem(LOCK_TYPE_KEY)) as LockType;
        if (enabled === "true" && type) {
          setLockEnabled(true);
          setLockType(type);
          if (type === "pin") {
            const storedPin = await secureGet(PIN_KEY);
            setPinLength(storedPin?.length === 6 ? 6 : 4);
          }
          setIsUnlocked(false);
        }
      } catch {}
      setLoading(false);
    }
    load();
  }, []);

  const enablePinLock = useCallback(async (pin: string) => {
    await secureSet(PIN_KEY, pin);
    await AsyncStorage.setItem(LOCK_ENABLED_KEY, "true");
    await AsyncStorage.setItem(LOCK_TYPE_KEY, "pin");
    setLockEnabled(true);
    setLockType("pin");
    setPinLength(pin.length === 6 ? 6 : 4);
  }, []);

  const enableBiometricLock = useCallback(async () => {
    await AsyncStorage.setItem(LOCK_ENABLED_KEY, "true");
    await AsyncStorage.setItem(LOCK_TYPE_KEY, "biometric");
    setLockEnabled(true);
    setLockType("biometric");
  }, []);

  const disableLock = useCallback(async () => {
    await AsyncStorage.setItem(LOCK_ENABLED_KEY, "false");
    await AsyncStorage.removeItem(LOCK_TYPE_KEY);
    await secureDelete(PIN_KEY);
    setLockEnabled(false);
    setLockType(null);
    setPinLength(4);
    setIsUnlocked(true);
  }, []);

  const verifyPin = useCallback(async (pin: string): Promise<boolean> => {
    const stored = await secureGet(PIN_KEY);
    return stored === pin;
  }, []);

  const unlock = useCallback(
    async (pin?: string): Promise<boolean> => {
      if (lockType === "pin") {
        if (!pin) return false;
        const ok = await verifyPin(pin);
        if (ok) setIsUnlocked(true);
        return ok;
      }
      if (lockType === "biometric") {
        if (Platform.OS === "web") {
          setIsUnlocked(true);
          return true;
        }
        try {
          const LocalAuth = await import("expo-local-authentication");
          const result = await LocalAuth.authenticateAsync({
            promptMessage: "Unlock Sage",
            fallbackLabel: "Use PIN",
            disableDeviceFallback: false,
          });
          if (result.success) {
            setIsUnlocked(true);
            return true;
          }
          return false;
        } catch {
          setIsUnlocked(true);
          return true;
        }
      }
      setIsUnlocked(true);
      return true;
    },
    [lockType, verifyPin]
  );

  const lock = useCallback(() => {
    if (lockEnabled) setIsUnlocked(false);
  }, [lockEnabled]);

  if (loading) return null;

  return (
    <AppLockContext.Provider
      value={{
        lockEnabled,
        lockType,
        isUnlocked,
        pinLength,
        enablePinLock,
        enableBiometricLock,
        disableLock,
        unlock,
        lock,
        verifyPin,
      }}
    >
      {children}
    </AppLockContext.Provider>
  );
}

export function useAppLock(): AppLockContextType {
  const ctx = useContext(AppLockContext);
  if (!ctx) throw new Error("useAppLock must be used within AppLockProvider");
  return ctx;
}
