import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

/**
 * Subtle, GPU-accelerated animated translucent ambient backdrop
 * matching the shared electric-lime & soft botanical editorial theme.
 */
export function AmbientBackdrop() {
  const driftA = useRef(new Animated.Value(0)).current;
  const driftB = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loopA = Animated.loop(
      Animated.sequence([
        Animated.timing(driftA, {
          toValue: 1,
          duration: 7500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(driftA, {
          toValue: 0,
          duration: 7500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const loopB = Animated.loop(
      Animated.sequence([
        Animated.timing(driftB, {
          toValue: 1,
          duration: 9500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(driftB, {
          toValue: 0,
          duration: 9500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const loopPulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 5500,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 5500,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );

    loopA.start();
    loopB.start();
    loopPulse.start();
    return () => {
      loopA.stop();
      loopB.stop();
      loopPulse.stop();
    };
  }, [driftA, driftB, pulse]);

  const orb1Transform = [
    { translateX: driftA.interpolate({ inputRange: [0, 1], outputRange: [-18, 22] }) },
    { translateY: driftA.interpolate({ inputRange: [0, 1], outputRange: [0, 28] }) },
    { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.08] }) },
  ];

  const orb2Transform = [
    { translateX: driftB.interpolate({ inputRange: [0, 1], outputRange: [16, -24] }) },
    { translateY: driftB.interpolate({ inputRange: [0, 1], outputRange: [24, -18] }) },
    { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1.05, 0.94] }) },
  ];

  const orb3Transform = [
    { translateX: driftA.interpolate({ inputRange: [0, 1], outputRange: [18, -16] }) },
    { translateY: driftB.interpolate({ inputRange: [0, 1], outputRange: [-14, 20] }) },
  ];

  const orbOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] });

  return (
    <View style={styles.container} pointerEvents="none">
      <Animated.View style={[styles.orbTopRight, { opacity: orbOpacity, transform: orb1Transform }]} />
      <Animated.View style={[styles.orbMidLeft, { opacity: orbOpacity, transform: orb2Transform }]} />
      <Animated.View style={[styles.orbBottomRight, { opacity: orbOpacity, transform: orb3Transform }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#F6FAF2',
    overflow: 'hidden',
  },
  orbTopRight: {
    position: 'absolute',
    top: -70,
    right: -60,
    width: 270,
    height: 270,
    borderRadius: 135,
    backgroundColor: 'rgba(197, 248, 57, 0.28)',
  },
  orbMidLeft: {
    position: 'absolute',
    top: '36%',
    left: -90,
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: 'rgba(134, 239, 172, 0.22)',
  },
  orbBottomRight: {
    position: 'absolute',
    bottom: -60,
    right: -50,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(190, 242, 100, 0.25)',
  },
});
