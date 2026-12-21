/**
 * Sidebarr — design tokens.
 *
 * A single source of truth for color, type, spacing, radius and elevation.
 * Every screen and component reads from here so the app feels like one system
 * in both light and dark mode.
 */

import { Platform } from 'react-native';

/**
 * Brand palette. Sidebarr's identity is a confident indigo/iris paired with a
 * warm coral accent — professional, but warmer and more human than the usual
 * corporate blue.
 */
const brand = {
  iris50: '#EEF0FF',
  iris100: '#E0E3FF',
  iris200: '#C4CAFF',
  iris300: '#A0A8FF',
  iris400: '#7C82FF',
  iris500: '#5B5BD6', // primary
  iris600: '#4B47C0',
  iris700: '#3B37A0',
  coral400: '#FF8A7A',
  coral500: '#FF6B5C', // accent
  coral600: '#E8503F',
  mint500: '#2FBF9B',
  amber500: '#F5A524',
  sky500: '#3D9AE8',
} as const;

export const Colors = {
  light: {
    text: '#14151A',
    textSecondary: '#5B606B',
    textTertiary: '#8B909B',
    background: '#FBFBFD',
    surface: '#FFFFFF',
    surfaceElevated: '#FFFFFF',
    surfaceSunken: '#F2F3F7',
    border: '#E7E8EE',
    borderStrong: '#D5D7E0',

    primary: brand.iris500,
    primaryStrong: brand.iris600,
    primarySoft: brand.iris50,
    onPrimary: '#FFFFFF',

    accent: brand.coral500,
    accentSoft: '#FFECE8',
    danger: '#D92D20',
    dangerSoft: '#FEE9E7',

    success: brand.mint500,
    successSoft: '#DEF5EE',
    warning: brand.amber500,
    /** Events on the map — coral, so they don't collide with amber "Requested". */
    event: brand.coral500,
    eventSoft: '#FFECE8',
    attending: brand.sky500,
    attendingSoft: '#E4F2FC',

    tabActive: brand.iris500,
    tabInactive: '#9AA0AC',
    gradientStart: brand.iris500,
    gradientEnd: '#7C5BE0',
  },
  dark: {
    text: '#F5F6FA',
    textSecondary: '#A8ADBA',
    textTertiary: '#6E7482',
    background: '#0B0C10',
    surface: '#15171E',
    surfaceElevated: '#1C1F28',
    surfaceSunken: '#101218',
    border: '#242833',
    borderStrong: '#31363F',

    primary: brand.iris400,
    primaryStrong: brand.iris300,
    primarySoft: '#1C1E38',
    onPrimary: '#0B0C10',

    accent: brand.coral400,
    accentSoft: '#3A211D',
    danger: '#FF6961',
    dangerSoft: '#3B1A19',

    success: brand.mint500,
    successSoft: '#12281F',
    warning: brand.amber500,
    event: brand.coral400,
    eventSoft: '#3A211D',
    attending: brand.sky500,
    attendingSoft: '#152433',

    tabActive: brand.iris300,
    tabInactive: '#6E7482',
    gradientStart: brand.iris500,
    gradientEnd: '#8A5BE0',
  },
} as const;

/** Widened so light and dark (which have different literal values) share a type. */
export type ThemeColors = { [K in keyof (typeof Colors)['light']]: string };
export type ThemeColor = keyof ThemeColors;

export const Brand = brand;

/** Absolute-fill helper (RN's StyleSheet.absoluteFillObject typing is unreliable here). */
export const Fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** 4pt spacing scale. */
export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const FontFamily = Platform.select({
  ios: { sans: 'system-ui', rounded: 'ui-rounded', mono: 'ui-monospace' },
  default: { sans: 'normal', rounded: 'normal', mono: 'monospace' },
  web: {
    sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    rounded: '"SF Pro Rounded", system-ui, sans-serif',
    mono: 'ui-monospace, monospace',
  },
})!;

/** Type ramp. lineHeight is absolute (px), sized for comfortable reading. */
export const Type = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '800' },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '800' },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  title3: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  headline: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400' },
  callout: { fontSize: 15, lineHeight: 21, fontWeight: '500' },
  subhead: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
} as const;

export type TypeVariant = keyof typeof Type;

export const MaxContentWidth = 640;
