import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/app/context/theme';

const BUTTON_W  = 96;   // width of the revealed button
const FULL_PART = 0.55; // swiping past this share of the row runs the action

/**
 * A row that swipes left. A short swipe reveals a green button; a full swipe runs the
 * action. Up-and-down drags are left to the list, so scrolling feels normal.
 */
export default function SwipeRow({ children, label, accessibilityLabel, open, onOpenChange, onSwipeStart, onAction, radius = 16 }: {
  children: ReactNode;
  label: string;
  accessibilityLabel?: string;
  open: boolean;                          // the parent keeps one row open at a time
  onOpenChange: (open: boolean) => void;
  onSwipeStart?: () => void;
  onAction: () => void;
  radius?: number;
}) {
  const { colors } = useTheme();
  const x        = useRef(new Animated.Value(0)).current;
  const rest     = useRef(0);      // where the row sits when not being dragged
  const pos      = useRef(0);      // where it is mid-drag
  const width    = useRef(320);
  const dragging = useRef(false);
  const pastFull = useRef(false);
  // The button only exists while the row is moved, so the card keeps its shadow and
  // screen readers don't find a hidden button on every row.
  const [moved, setMoved] = useState(false);

  const settle = useCallback((to: number) => {
    rest.current = to;
    Animated.spring(x, { toValue: to, damping: 26, stiffness: 280, overshootClamping: true, useNativeDriver: true })
      .start(({ finished }) => { if (finished && to === 0) setMoved(false); });
  }, [x]);

  // Closed from outside: another row was swiped, or this one was tapped
  useEffect(() => {
    if (!open && rest.current !== 0 && !dragging.current) settle(0);
  }, [open, settle]);

  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-14, 14])
    .failOffsetY([-10, 10])
    .onStart(() => {
      dragging.current = true;
      pastFull.current = false;
      pos.current = rest.current;
      setMoved(true);
      onSwipeStart?.();
    })
    .onUpdate(e => {
      pos.current = Math.max(-width.current, Math.min(0, rest.current + e.translationX));
      x.setValue(pos.current);
      const past = pos.current < -width.current * FULL_PART;
      if (past !== pastFull.current) {
        pastFull.current = past;
        Haptics.selectionAsync();
      }
    })
    .onEnd(e => {
      dragging.current = false;
      if (pastFull.current) {
        rest.current = -width.current;
        Animated.timing(x, { toValue: -width.current, duration: 140, useNativeDriver: true }).start(() => onAction());
        return;
      }
      const show = e.velocityX > 500 ? false : pos.current < -BUTTON_W / 2 || e.velocityX < -500;
      settle(show ? -BUTTON_W : 0);
      onOpenChange(show);
    })
    .onFinalize(() => {
      // Interrupted mid-drag (a call, the list taking over)
      if (!dragging.current) return;
      dragging.current = false;
      settle(0);
      onOpenChange(false);
    });

  return (
    <View
      onLayout={e => { width.current = e.nativeEvent.layout.width; }}
      style={{ borderRadius: radius, overflow: moved ? 'hidden' : 'visible' }}
    >
      {moved && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.btnPrimary, borderRadius: radius, alignItems: 'flex-end' }]}>
          <TouchableOpacity
            style={{ width: BUTTON_W, flex: 1, alignItems: 'center', justifyContent: 'center' }}
            onPress={onAction}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? label}
          >
            <Text style={{ color: colors.btnPrimaryText, fontSize: 14, fontWeight: '700' }}>{label}</Text>
          </TouchableOpacity>
        </View>
      )}
      <GestureDetector gesture={pan} touchAction="pan-y">
        <Animated.View style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}
