import React, { useRef, useState } from 'react';
import { View, Text, Animated, PanResponder, StyleSheet, LayoutChangeEvent } from 'react-native';
import { ArrowRight, Check } from 'lucide-react-native';

interface SlideToAcceptProps {
  label?: string;
  onAccept: () => void;
  disabled?: boolean;
}

const TRACK_HEIGHT = 54;
const PADDING = 5;
const THUMB_SIZE = TRACK_HEIGHT - PADDING * 2; // 44

export function SlideToAccept({
  label = 'Slide to accept',
  onAccept,
  disabled = false,
}: SlideToAcceptProps) {
  const [accepted, setAccepted] = useState(false);
  const trackWidthRef = useRef(0);
  const maxSlideRef = useRef(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const acceptedRef = useRef(false);
  const onAcceptRef = useRef(onAccept);
  onAcceptRef.current = onAccept;

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    trackWidthRef.current = w;
    maxSlideRef.current = Math.max(0, w - THUMB_SIZE - PADDING * 2);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabled && !acceptedRef.current,
      onMoveShouldSetPanResponder: (_, g) =>
        !disabled && !acceptedRef.current && Math.abs(g.dx) > 4 && Math.abs(g.dx) > Math.abs(g.dy),
      onMoveShouldSetPanResponderCapture: (_, g) =>
        !disabled && !acceptedRef.current && Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        const max = maxSlideRef.current;
        if (max <= 0) return;
        const clamped = Math.max(0, Math.min(g.dx, max));
        translateX.setValue(clamped);
      },
      onPanResponderRelease: (_, g) => {
        const max = maxSlideRef.current;
        if (max > 0 && g.dx >= max * 0.72) {
          acceptedRef.current = true;
          setAccepted(true);
          Animated.spring(translateX, {
            toValue: max,
            useNativeDriver: true,
            bounciness: 4,
          }).start(() => {
            onAcceptRef.current();
          });
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 6,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        if (!acceptedRef.current) {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 6,
          }).start();
        }
      },
    })
  ).current;

  const textOpacity = translateX.interpolate({
    inputRange: [0, 120],
    outputRange: [1, 0.25],
    extrapolate: 'clamp',
  });

  return (
    <View
      style={[styles.track, disabled && { opacity: 0.5 }]}
      onLayout={handleLayout}
    >
      <Animated.Text
        style={[styles.label, { opacity: accepted ? 1 : textOpacity }]}
        pointerEvents="none"
      >
        {accepted ? 'Accepted!' : label}
      </Animated.Text>

      <Animated.View
        {...panResponder.panHandlers}
        style={[styles.thumb, { transform: [{ translateX }] }]}
      >
        {accepted ? (
          <Check size={20} color="#C4F452" strokeWidth={2.8} />
        ) : (
          <ArrowRight size={20} color="#C4F452" strokeWidth={2.6} />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: TRACK_HEIGHT,
    borderRadius: 999,
    backgroundColor: '#C4F452',
    padding: PADDING,
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#B2E43E',
  },
  label: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
    color: '#0F2E26',
    letterSpacing: 0.2,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: '#11322A',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
});
