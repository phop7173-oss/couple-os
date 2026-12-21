import { useEffect, type ReactNode } from "react";
import { Pressable, type PressableProps, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";

/**
 * Motion primitives for UI v1 (cute pastel + lots of animation).
 * Built on react-native-reanimated, which was already installed.
 * All motion respects the system reduced-motion setting.
 */

export interface FadeInViewProps {
  children: ReactNode;
  /** Stagger delay in ms — pass index * 70 for cascades. */
  delay?: number;
  style?: ViewStyle;
}

/** Gentle fade + rise entrance for cards and sections. */
export function FadeInView(props: FadeInViewProps): React.JSX.Element {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(
      props.delay ?? 0,
      withSpring(1, { damping: 16, stiffness: 140, mass: 0.9 }),
    );
    // Run once on mount; delay is a mount-time stagger value.
  }, [reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 18 }],
  }));

  return <Animated.View style={[props.style, animatedStyle]}>{props.children}</Animated.View>;
}

export interface BouncyPressableProps extends PressableProps {
  children: ReactNode;
  /** Layout style for the animated wrapper (flex sizing etc.). */
  containerStyle?: ViewStyle;
}

/**
 * Pressable with a springy squash on press — the signature cute
 * interaction for cards and buttons. Forwards all Pressable props so
 * it works inside expo-router <Link asChild>.
 */
export function BouncyPressable(props: BouncyPressableProps): React.JSX.Element {
  const { children, containerStyle, onPressIn, onPressOut, ...rest } = props;
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[containerStyle, animatedStyle]}>
      <Pressable
        {...rest}
        onPressIn={(event) => {
          if (!reducedMotion) {
            scale.value = withSpring(0.94, { damping: 14, stiffness: 320 });
          }
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          if (!reducedMotion) {
            scale.value = withSpring(1, { damping: 9, stiffness: 220 });
          }
          onPressOut?.(event);
        }}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

/** Shared entrance timing helper for one-off animated values. */
export function entranceTiming(reducedMotion: boolean, delay = 0): number {
  return reducedMotion ? 1 : withDelay(delay, withTiming(1, { duration: 420 }));
}
