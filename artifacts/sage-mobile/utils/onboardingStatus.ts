import AsyncStorage from "@react-native-async-storage/async-storage";
import { ONBOARDED_VALUE } from "@/store/useOnboardingStore";

const ONBOARDED_KEY = "sage_onboarded";
const listeners = new Set<(value: boolean) => void>();

export async function readOnboardedStatus() {
  const value = await AsyncStorage.getItem(ONBOARDED_KEY);
  return value === ONBOARDED_VALUE;
}

export async function setOnboardedStatus(nextValue: boolean) {
  if (nextValue) {
    await AsyncStorage.setItem(ONBOARDED_KEY, ONBOARDED_VALUE);
  } else {
    await AsyncStorage.removeItem(ONBOARDED_KEY);
  }
  listeners.forEach((listener) => listener(nextValue));
}

export function subscribeOnboardedStatus(listener: (value: boolean) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
