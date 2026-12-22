import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, FONTS } from '../theme';

interface RpmLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Unified RPM Brand Logo for React Native (Customer App).
 * Matches the Admin Panel & Expertise App geometric emerald/dark-green emblem + RPM wordmark.
 */
export function RpmLogo({
  variant = 'light',
  compact = false,
  subtitle = 'SERVICES MARKETPLACE',
  size = 'md',
}: RpmLogoProps) {
  const box = size === 'sm' ? 32 : size === 'lg' ? 52 : 40;
  const radius = Math.round(box * 0.32);
  const isDarkBg = variant === 'dark';

  return (
    <View style={styles.row}>
      <View
        style={[
          styles.symbol,
          {
            width: box,
            height: box,
            borderRadius: radius,
            backgroundColor: isDarkBg ? COLORS.accent : COLORS.black,
          },
        ]}
      >
        <View
          style={[
            styles.innerRing,
            {
              width: Math.round(box * 0.56),
              height: Math.round(box * 0.56),
              borderRadius: Math.round(box * 0.28),
              borderColor: isDarkBg ? COLORS.black : COLORS.accent,
            },
          ]}
        >
          <View
            style={[
              styles.centerDot,
              {
                backgroundColor: isDarkBg ? COLORS.primary : COLORS.white,
              },
            ]}
          />
        </View>
      </View>

      {!compact && (
        <View>
          <Text
            style={[
              styles.wordmark,
              {
                fontSize: size === 'sm' ? 16 : size === 'lg' ? 24 : 18,
                color: isDarkBg ? COLORS.white : COLORS.black,
              },
            ]}
          >
            RPM
          </Text>
          {subtitle ? (
            <Text
              style={[
                styles.subtitle,
                { color: isDarkBg ? COLORS.accent : COLORS.primary },
              ]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  symbol: { alignItems: 'center', justifyContent: 'center' },
  innerRing: { borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  centerDot: { width: 7, height: 7, borderRadius: 4 },
  wordmark: { fontFamily: FONTS.extrabold, fontWeight: '900', letterSpacing: 0.6 },
  subtitle: { fontFamily: FONTS.bold, fontSize: 9, letterSpacing: 1.1, marginTop: -1 },
});
