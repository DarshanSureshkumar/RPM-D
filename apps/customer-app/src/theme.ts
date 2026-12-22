/**
 * RPM Customer App — Central Design System Tokens
 * Bold, flat, high-contrast & playful (no gradients or heavy shadows).
 */
export const COLORS = {
  // Core Palette Tokens
  primary: '#1180FF',
  accent: '#FFF500',
  black: '#000000',
  white: '#FFFFFF',
  surface: '#F5F5F5',
  muted: '#C9C9C9',
  destructive: '#E5484D',
  scrim: 'rgba(0, 0, 0, 0.6)',

  // Semantic Aliases
  textPrimary: '#000000',
  textSecondary: '#4A4A4A',
  textMuted: '#767676',
  border: '#E5E5E5',
  surfaceBg: '#000000',

  // Backward-compatible aliases (mapped to the new flat high-contrast palette)
  brandDark: '#000000',
  brandPrimary: '#1180FF',
  brandSecondary: '#1180FF',
  brandAccent: '#FFF500',
  mintLight: '#FFF500',
  mintBg: '#000000',
  mintBorder: '#E5E5E5',
  surfaceElevated: '#F5F5F5',
  amberBg: '#FFF500',
  amberText: '#000000',
  redBg: '#FDECEC',
  redText: '#E5484D',
  blueBg: '#E8F2FF',
  blueText: '#1180FF',
};

export const FONTS = {
  regular: 'Urbanist_400Regular',
  medium: 'Urbanist_500Medium',
  semibold: 'Urbanist_600SemiBold',
  bold: 'Urbanist_700Bold',
  extrabold: 'Urbanist_800ExtraBold',
};

export const RADIUS = {
  sm: 12,
  md: 16,
  listItem: 16,
  input: 16,
  lg: 24,
  card: 24,
  dialog: 24,
  xl: 24,
  pill: 999,
};

export const SPACING = {
  xs: 4,
  blockGap: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
};

export const ICON_SPEC = {
  strokeWidth: 2,
  inline: 16,
  list: 20,
  nav: 24,
  action: 24,
  headerCircle: 40,
  dialogCircle: 56,
  minTouchTarget: 48,
};

// Flat design: no heavy drop shadows
export const SHADOW = {
  card: {},
  floating: {},
  glow: {},
};
