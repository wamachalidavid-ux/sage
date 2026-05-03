export interface ThemeTokens {
  text: string;
  tint: string;
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive: string;
  destructiveForeground: string;
  border: string;
  input: string;
}

export interface Theme {
  id: string;
  name: string;
  emoji: string;
  tokens: ThemeTokens;
}

const base = {
  destructive: "#ef4444",
  destructiveForeground: "#ffffff",
};

export const THEMES: Theme[] = [
  {
    id: "forest",
    name: "Forest Night",
    emoji: "🌿",
    tokens: {
      ...base,
      text: "#e2f5ef",
      tint: "#1aba8f",
      background: "#061a14",
      foreground: "#e2f5ef",
      card: "#0f2920",
      cardForeground: "#e2f5ef",
      primary: "#1aba8f",
      primaryForeground: "#061a14",
      secondary: "#132d26",
      secondaryForeground: "#e2f5ef",
      muted: "#132d26",
      mutedForeground: "#5a9080",
      accent: "#14d4a4",
      accentForeground: "#061a14",
      border: "#1a3d30",
      input: "#1a3d30",
    },
  },
  {
    id: "ocean",
    name: "Ocean Depths",
    emoji: "🌊",
    tokens: {
      ...base,
      text: "#e0f0ff",
      tint: "#38bdf8",
      background: "#020d18",
      foreground: "#e0f0ff",
      card: "#0a1e30",
      cardForeground: "#e0f0ff",
      primary: "#38bdf8",
      primaryForeground: "#020d18",
      secondary: "#0f2840",
      secondaryForeground: "#e0f0ff",
      muted: "#0f2840",
      mutedForeground: "#4a8aaa",
      accent: "#7dd3fc",
      accentForeground: "#020d18",
      border: "#153352",
      input: "#153352",
    },
  },
  {
    id: "lavender",
    name: "Lavender Dusk",
    emoji: "💜",
    tokens: {
      ...base,
      text: "#ede9fe",
      tint: "#a78bfa",
      background: "#0d0816",
      foreground: "#ede9fe",
      card: "#1a1028",
      cardForeground: "#ede9fe",
      primary: "#a78bfa",
      primaryForeground: "#0d0816",
      secondary: "#211535",
      secondaryForeground: "#ede9fe",
      muted: "#211535",
      mutedForeground: "#7c5fa8",
      accent: "#c4b5fd",
      accentForeground: "#0d0816",
      border: "#2d1b4a",
      input: "#2d1b4a",
    },
  },
  {
    id: "ember",
    name: "Warm Ember",
    emoji: "🔥",
    tokens: {
      ...base,
      text: "#fef3c7",
      tint: "#f59e0b",
      background: "#150800",
      foreground: "#fef3c7",
      card: "#261200",
      cardForeground: "#fef3c7",
      primary: "#f59e0b",
      primaryForeground: "#150800",
      secondary: "#311800",
      secondaryForeground: "#fef3c7",
      muted: "#311800",
      mutedForeground: "#92693a",
      accent: "#fbbf24",
      accentForeground: "#150800",
      border: "#422200",
      input: "#422200",
    },
  },
  {
    id: "rose",
    name: "Rose Quartz",
    emoji: "🌸",
    tokens: {
      ...base,
      text: "#ffe4e6",
      tint: "#fb7185",
      background: "#160610",
      foreground: "#ffe4e6",
      card: "#280d1c",
      cardForeground: "#ffe4e6",
      primary: "#fb7185",
      primaryForeground: "#160610",
      secondary: "#331225",
      secondaryForeground: "#ffe4e6",
      muted: "#331225",
      mutedForeground: "#9a4f6a",
      accent: "#fda4af",
      accentForeground: "#160610",
      border: "#441830",
      input: "#441830",
    },
  },
  {
    id: "midnight",
    name: "Midnight",
    emoji: "🌙",
    tokens: {
      ...base,
      text: "#e0e7ff",
      tint: "#818cf8",
      background: "#000000",
      foreground: "#e0e7ff",
      card: "#0f0f1a",
      cardForeground: "#e0e7ff",
      primary: "#818cf8",
      primaryForeground: "#000000",
      secondary: "#161625",
      secondaryForeground: "#e0e7ff",
      muted: "#161625",
      mutedForeground: "#5558a0",
      accent: "#a5b4fc",
      accentForeground: "#000000",
      border: "#1e1e35",
      input: "#1e1e35",
    },
  },
  {
    id: "midnight-obsidian",
    name: "Midnight Obsidian",
    emoji: "🖤",
    tokens: {
      ...base,
      text: "#FFFFFF",
      tint: "#D4AF37",
      background: "#0A0A0A",
      foreground: "#FFFFFF",
      card: "#1A1A1A",
      cardForeground: "#FFFFFF",
      primary: "#D4AF37",
      primaryForeground: "#0A0A0A",
      secondary: "#141414",
      secondaryForeground: "#FFFFFF",
      muted: "#141414",
      mutedForeground: "#B3B3B3",
      accent: "#D4AF37",
      accentForeground: "#0A0A0A",
      border: "#2A2A2A",
      input: "#2A2A2A",
    },
  },
  {
    id: "sage-light",
    name: "Sage Light",
    emoji: "☀️",
    tokens: {
      ...base,
      text: "#0a1f1a",
      tint: "#1aba8f",
      background: "#f0faf7",
      foreground: "#0a1f1a",
      card: "#ffffff",
      cardForeground: "#0a1f1a",
      primary: "#1aba8f",
      primaryForeground: "#ffffff",
      secondary: "#d1f0e8",
      secondaryForeground: "#0a1f1a",
      muted: "#e8f5f0",
      mutedForeground: "#4a8070",
      accent: "#0d9a75",
      accentForeground: "#ffffff",
      border: "#c4e8dc",
      input: "#c4e8dc",
    },
  },
];

export const DEFAULT_THEME_ID = "forest";
export const radius = 12;
