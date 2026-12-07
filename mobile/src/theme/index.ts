/**
 * PostScript's design tokens for the app, taken from the web's `.ps-site`
 * palette (panel/src/app/site.css) and fonts (panel/src/lib/fonts.ts).
 * One light theme only, as on the web.
 */
import { Platform } from "react-native";

export const colors = {
  /** Outer burgundy frame. */
  wine: "#6D1E2E",
  /** Dark panel. */
  night: "#360B13",
  /** Dark strip. */
  strip: "#400714",
  /** Frame ink. */
  frameInk: "#420A14",
  /** Magazine paper (screen background). */
  paper: "#DED2C7",
  /** Inner page. */
  page: "#D3C5B9",
  /** Cards and surfaces. */
  surface: "#E6DCD2",
  /** Body text. */
  ink: "#2B0A11",
  /** Thin rules. */
  rule: "#7B3444",
  /** Dividers on light surfaces. */
  line: "#B9A19B",
  /** Secondary text. */
  muted: "#75625E",
  /** Primary action. */
  accent: "#4A0D18",
  onAccent: "#F5F3EC",
  danger: "#8E1B1B",
  success: "#2F5D3A",
  warning: "#7A5300",
  overlay: "rgba(43, 10, 17, 0.55)",
} as const;

/** Font family names registered in the root layout. */
export const fonts = {
  body: "SourceSerif4_400Regular",
  bodyItalic: "SourceSerif4_400Regular_Italic",
  bodySemi: "SourceSerif4_600SemiBold",
  bodyBold: "SourceSerif4_700Bold",
  display: "BodoniModa_600SemiBold",
  displayBold: "BodoniModa_700Bold",
  italic: "CormorantGaramond_400Regular_Italic",
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 4, md: 8, lg: 14, pill: 999 } as const;

/** Minimum touch target, per the requirement of 44–48 dp. */
export const hitSize = 48;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, color: colors.ink },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, color: colors.ink },
  heading: { fontFamily: fonts.bodySemi, fontSize: 18, lineHeight: 24, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  caps: {
    fontFamily: fonts.display,
    fontSize: 12,
    letterSpacing: 1.6,
    textTransform: "uppercase" as const,
    color: colors.rule,
  },
  italic: { fontFamily: fonts.italic, fontSize: 18, lineHeight: 24, color: colors.muted },
} as const;

export const shadow = Platform.select({
  ios: { shadowColor: colors.night, shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  default: { elevation: 2 },
});
