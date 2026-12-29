/**
 * RPM DScheduling shared design tokens (Expertise App).
 * Clean editorial white, vibrant electric lime (#C5F839), and jet-black charcoal (#111815).
 */
export const COLORS = {
  // Brand
  brandDark: '#111815', // Primary dark ink & pill CTAs
  brandForest: '#0D3324', // Deep forest green for active filter pills
  brandPrimary: '#C5F839', // Signature electric lime accent
  brandSecondary: '#2E6F40', // Readable botanical green for links/meta accents
  brandAccent: '#B5EE26',
  mintLight: '#F5FCE6', // Soft lime-tinted cards & stat strips
  mintBg: '#F8F9F7', // Whisper-light editorial canvas
  mintBorder: '#E3F2C1', // Delicate lime hairline border

  // Surfaces & text
  white: '#FFFFFF',
  surfaceBg: '#F8F9F7',
  surfaceElevated: '#FFFFFF',
  textPrimary: '#111815',
  textSecondary: '#6B7280',
  textMuted: '#9CA3AF',
  border: '#ECEEEB',

  // Status
  amberBg: '#FEF9C3',
  amberText: '#A16207',
  redBg: '#FEF2F2',
  redText: '#DC2626',
  blueBg: '#EFF6FF',
  blueText: '#1D4ED8',
};

export const RADIUS = { sm: 10, md: 16, lg: 20, xl: 26, pill: 999 };

export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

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
