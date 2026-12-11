import React, { useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Dimensions,
  TouchableWithoutFeedback,
  AccessibilityInfo,
} from 'react-native';
import { COLORS } from '../theme';
import { RpmLogo } from './RpmLogo';

interface Props {
  onFinish: () => void;
}

const PARTICLE_COUNT = 22;

/**
 * Animated RPM Particle Splash Screen (Customer App).
 * 1. Dark emerald (#173D35) backdrop
 * 2. Scattered emerald (#00C99A) & mint (#DDF8EC) particles converge to center
 * 3. Official RpmLogo reveals with subtle emerald glow & smooth settle
 * 4. Tagline "Connecting people with expertise" fades in
 * 5. Smoothly transitions into Login / Home (~2.4s, guaranteed failsafe exit)
 */
export function RpmSplashScreen({ onFinish }: Props) {
  const { width, height } = Dimensions.get('window');
  const finishedRef = useRef(false);

  const safeFinish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish();
  };

  // Deterministic radial scatter coordinates around viewport
  const particles = useMemo(() => {
    const spreadX = Math.min(width * 0.42, 175);
    const spreadY = Math.min(height * 0.34, 240);
    return Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const angle = (i / PARTICLE_COUNT) * Math.PI * 2 + (i % 3) * 0.22;
      const radiusFactor = 0.55 + ((i * 37) % 45) / 100;
      return {
        id: i,
        startX: Math.cos(angle) * spreadX * radiusFactor,
        startY: Math.sin(angle) * spreadY * radiusFactor,
        size: i % 3 === 0 ? 10 : i % 2 === 0 ? 7 : 5,
        color: i % 2 === 0 ? COLORS.brandPrimary : COLORS.mintLight,
      };
    });
  }, [width, height]);

  const converge = useRef(new Animated.Value(0)).current; // 0 = scattered, 1 = assembled at center
  const particleOpacity = useRef(new Animated.Value(0)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.78)).current;
  const glowScale = useRef(new Animated.Value(0.6)).current;
  const glowOpacity = useRef(new Animated.Value(0)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  const taglineY = useRef(new Animated.Value(12)).current;
  const containerOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Hard failsafe so splash can never get stuck
    const failsafe = setTimeout(safeFinish, 3100);

    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (reduced) {
          logoOpacity.setValue(1);
          logoScale.setValue(1);
          taglineOpacity.setValue(1);
          taglineY.setValue(0);
          setTimeout(() => {
            Animated.timing(containerOpacity, {
              toValue: 0,
              duration: 240,
              useNativeDriver: true,
            }).start(safeFinish);
          }, 700);
          return;
        }

        Animated.sequence([
          // Phase 1: Particles appear & converge smoothly to center (850ms)
          Animated.parallel([
            Animated.timing(particleOpacity, {
              toValue: 1,
              duration: 240,
              useNativeDriver: true,
            }),
            Animated.timing(converge, {
              toValue: 1,
              duration: 850,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
          // Phase 2: Particles dissolve as official RPM logo + subtle glow settle in
          Animated.parallel([
            Animated.timing(particleOpacity, {
              toValue: 0,
              duration: 280,
              useNativeDriver: true,
            }),
            Animated.timing(logoOpacity, {
              toValue: 1,
              duration: 420,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.spring(logoScale, {
              toValue: 1,
              friction: 7,
              tension: 60,
              useNativeDriver: true,
            }),
            Animated.timing(glowOpacity, {
              toValue: 1,
              duration: 460,
              useNativeDriver: true,
            }),
            Animated.timing(glowScale, {
              toValue: 1.12,
              duration: 600,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
          // Phase 3: Tagline reveal
          Animated.parallel([
            Animated.timing(taglineOpacity, {
              toValue: 1,
              duration: 380,
              useNativeDriver: true,
            }),
            Animated.timing(taglineY, {
              toValue: 0,
              duration: 380,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
          Animated.delay(420),
          // Phase 4: Smooth exit into app
          Animated.timing(containerOpacity, {
            toValue: 0,
            duration: 320,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ]).start(safeFinish);
      })
      .catch(safeFinish);

    return () => clearTimeout(failsafe);
  }, []);

  return (
    <TouchableWithoutFeedback onPress={safeFinish}>
      <Animated.View style={[styles.container, { opacity: containerOpacity }]}>
        {/* Subtle emerald radial glow behind logo */}
        <Animated.View
          style={[
            styles.glowHalo,
            {
              opacity: glowOpacity,
              transform: [{ scale: glowScale }],
            },
          ]}
        />

        {/* Converging emerald & mint particles */}
        <View style={styles.particleLayer} pointerEvents="none">
          {particles.map((p) => {
            const tx = converge.interpolate({ inputRange: [0, 1], outputRange: [p.startX, 0] });
            const ty = converge.interpolate({ inputRange: [0, 1], outputRange: [p.startY, 0] });
            const sc = converge.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0.6, 1.15, 0.3] });
            return (
              <Animated.View
                key={p.id}
                style={[
                  styles.particle,
                  {
                    width: p.size,
                    height: p.size,
                    borderRadius: p.size / 2,
                    backgroundColor: p.color,
                    opacity: particleOpacity,
                    transform: [{ translateX: tx }, { translateY: ty }, { scale: sc }],
                  },
                ]}
              />
            );
          })}
        </View>

        {/* Official RPM Logo Reveal */}
        <Animated.View
          style={{
            opacity: logoOpacity,
            transform: [{ scale: logoScale }],
            alignItems: 'center',
          }}
        >
          <RpmLogo variant="dark" size="lg" subtitle="" />
        </Animated.View>

        {/* Tagline */}
        <Animated.Text
          style={[
            styles.tagline,
            {
              opacity: taglineOpacity,
              transform: [{ translateY: taglineY }],
            },
          ]}
        >
          Connecting people with expertise
        </Animated.Text>
      </Animated.View>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    backgroundColor: COLORS.brandDark,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  glowHalo: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(0, 201, 154, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(221, 248, 236, 0.14)',
  },
  particleLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  particle: {
    position: 'absolute',
  },
  tagline: {
    marginTop: 18,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.mintLight,
    letterSpacing: 0.4,
    textAlign: 'center',
  },
});
