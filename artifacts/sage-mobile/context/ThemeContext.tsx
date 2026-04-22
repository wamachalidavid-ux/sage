import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useContext, useEffect, useState } from "react";
import { THEMES, Theme, DEFAULT_THEME_ID, radius } from "@/constants/themes";

interface ThemeContextType {
  theme: Theme;
  themeId: string;
  setThemeId: (id: string) => void;
  colors: Theme["tokens"] & { radius: number };
}

const ThemeContext = createContext<ThemeContextType | null>(null);

const THEME_KEY = "sage_theme_id";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeId, setThemeIdState] = useState(DEFAULT_THEME_ID);

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY).then((id) => {
      if (id && THEMES.find((t) => t.id === id)) setThemeIdState(id);
    });
  }, []);

  function setThemeId(id: string) {
    setThemeIdState(id);
    AsyncStorage.setItem(THEME_KEY, id);
  }

  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];
  const colors = { ...theme.tokens, radius };

  return (
    <ThemeContext.Provider value={{ theme, themeId, setThemeId, colors }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextType {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
