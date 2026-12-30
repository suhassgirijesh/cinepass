export const COLORS = {
  bg: "#080809",
  bgElevated: "#0B0B0D",
  surface: "#111114",
  surfaceAlt: "#18181B",
  border: "rgba(255,255,255,0.10)",
  borderStrong: "rgba(255,255,255,0.18)",
  primary: "#DC1C24",
  primaryBright: "#EF232C",
  primaryNeon: "#FF1736",
  primarySoft: "#FF5368",
  text: "#FFFFFF",
  textSecondary: "#D4D4D8",
  textMuted: "#A1A1AA",
  textDim: "#71717A",
  emerald: "#34D399",
  emeraldBg: "rgba(16,185,129,0.14)",
  emeraldBorder: "rgba(16,185,129,0.35)",
  amber: "#FBBF24",
  amberBg: "rgba(245,158,11,0.14)",
  amberBorder: "rgba(245,158,11,0.35)",
  roseBg: "rgba(220,28,36,0.16)",
  roseBorder: "rgba(220,28,36,0.45)",
} as const;

export const SUPPORT_CONTACTS = [
  {
    name: "Suhas S Girjesh",
    phone: "+917483419489",
    displayPhone: "+91 74834 19489",
  },
  {
    name: "Prajwal K R",
    phone: "+919590861058",
    displayPhone: "+91 95908 61058",
  },
] as const;

export const SUPPORT_EMAIL = "sgfilms0707@gmail.com";
export const WEB_ORIGIN = (process.env.EXPO_PUBLIC_WEB_URL || "https://cinepass.shop").replace(/\/$/, "");
export const TOTAL_AUDITORIUM_SEATS = 86;
