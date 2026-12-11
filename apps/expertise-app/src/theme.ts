/**
 * RPM DScheduling shared design tokens (Expertise App).
 * Emerald / mint design language shared with the Customer App and Admin Panel.
 */
export const COLORS = {
  // Brand
  brandDark: '#173D35', // Secondary – dark green (hero cards, headings)
  brandPrimary: '#00C99A', // Primary – emerald (buttons, active states)
  brandSecondary: '#0A8F6F', // Deeper emerald for readable text/links on white
  brandAccent: '#00B48A',
  mintLight: '#DDF8EC',
  mintBg: '#F5FAF7',
  mintBorder: '#BFEFDB',

  // Surfaces & text
  white: '#FFFFFF',
  surfaceBg: '#F4F9F6',
  surfaceElevated: '#FAFDFA',
  textPrimary: '#12211D',
  textSecondary: '#4E615B',
  textMuted: '#7F918B',
  border: '#E2EEE8',

  // Status
  amberBg: '#FFF3E0',
  amberText: '#B45309',
  redBg: '#FFE8EC',
  redText: '#D23A4E',
  blueBg: '#E6F2FF',
  blueText: '#1D64C2',
};

export const RADIUS = { sm: 10, md: 15, lg: 20, xl: 26, pill: 999 };

export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

export const SHADOW = {
  card: {
    shadowColor: '#173D35',
    shadowOpacity: 0.075,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  floating: {
    shadowColor: '#173D35',
    shadowOpacity: 0.16,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  glow: {
    shadowColor: '#00C99A',
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
};
