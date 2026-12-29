/**
 * RPM Customer App — Central Design System Tokens
 * Clean editorial white, vibrant electric lime (#C5F839), deep forest (#0D3324), and jet-black charcoal (#111815).
 */
export const COLORS = {
  // Core Palette Tokens
  primary: '#111815', // Jet-black pill CTAs
  accent: '#C5F839', // Signature electric lime accent
  black: '#111815',
  white: '#FFFFFF',
  surface: '#F4F5F3',
  muted: '#9CA3AF',
  destructive: '#DC2626',
  scrim: 'rgba(17, 24, 21, 0.55)',

  // Semantic Aliases
  textPrimary: '#111815',
  textSecondary: '#6B7280',
  textMuted: '#9CA3AF',
  border: '#ECEEEB',
  surfaceBg: '#F6FAF2',

  // Brand aliases (unified with Expertise App)
  brandDark: '#111815',
  brandForest: '#0D3324',
  brandPrimary: '#C5F839',
  brandSecondary: '#2E6F40',
  brandAccent: '#B5EE26',
  mintLight: '#F5FCE6',
  mintBg: '#F6FAF2',
  mintBorder: '#E3F2C1',
  surfaceElevated: '#FFFFFF',
  amberBg: '#FEF9C3',
  amberText: '#A16207',
  redBg: '#FEF2F2',
  redText: '#DC2626',
  blueBg: '#EFF6FF',
  blueText: '#1D4ED8',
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
  lg: 22,
  card: 22,
  dialog: 24,
  xl: 26,
  pill: 999,
};

export const SPACING = {
  xs: 4,
  blockGap: 8,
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

export const SHADOW = {
  card: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.045,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  floating: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  glow: {
    shadowColor: '#111815',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
};
