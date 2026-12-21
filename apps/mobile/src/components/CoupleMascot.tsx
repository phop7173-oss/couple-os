import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { colors, pastel } from "../constants/theme";

export type MascotMood = "idle" | "happy" | "waiting" | "watching";

export interface CoupleMascotProps {
  /** Overall width in px; height scales with it. Default 190. */
  size?: number;
  mood?: MascotMood;
}

/**
 * The Couple OS characters: two cute blobs — pink "you" and lavender
 * "partner" — built purely from Views (no SVG/Lottie dependency in v1).
 * They bob out of phase, blink, float little hearts, and squash with a
 * heart burst when tapped. Mood changes eyes/mouth/accessory:
 * idle (gentle), happy (closed arc eyes, big smile), waiting (side
 * glance + dots), watching (popcorn + stars).
 * All loops respect the system reduced-motion setting.
 */
export function CoupleMascot(props: CoupleMascotProps): React.JSX.Element {
  const size = props.size ?? 190;
  const mood = props.mood ?? "idle";
  const reducedMotion = useReducedMotion();
  const [burst, setBurst] = useState(0);
  const burstTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bobA = useSharedValue(0);
  const bobB = useSharedValue(0);
  const blink = useSharedValue(1);
  const heartFloat = useSharedValue(0);
  const squash = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) {
      return;
    }
    const bob = (duration: number) =>
      withRepeat(
        withSequence(
          withTiming(-size * 0.035, { duration, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
      );
    bobA.value = bob(1500);
    bobB.value = withDelay(450, bob(1500));
    blink.value = withRepeat(
      withSequence(
        withDelay(2600, withTiming(0.08, { duration: 70 })),
        withTiming(1, { duration: 110 }),
      ),
      -1,
    );
    heartFloat.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
    );
  }, [reducedMotion, size, bobA, bobB, blink, heartFloat]);

  useEffect(
    () => () => {
      if (burstTimer.current !== null) {
        clearTimeout(burstTimer.current);
      }
    },
    [],
  );

  const styleA = useAnimatedStyle(() => ({
    transform: [{ translateY: bobA.value }],
  }));
  const styleB = useAnimatedStyle(() => ({
    transform: [{ translateY: bobB.value }],
  }));
  const eyeStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: blink.value }],
  }));
  const heartStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -heartFloat.value * size * 0.05 },
      { scale: 1 + heartFloat.value * 0.18 },
    ],
    opacity: 0.75 + heartFloat.value * 0.25,
  }));
  const squashStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: 2 - squash.value }, { scaleY: squash.value }],
  }));

  function onPress(): void {
    if (!reducedMotion) {
      squash.value = withSequence(
        withSpring(0.86, { damping: 12, stiffness: 380 }),
        withSpring(1, { damping: 7, stiffness: 200 }),
      );
    }
    setBurst((value) => value + 1);
    if (burstTimer.current !== null) {
      clearTimeout(burstTimer.current);
    }
    burstTimer.current = setTimeout(() => setBurst(0), 900);
  }

  const blob = size * 0.42;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Couple OS mascots — tap for hearts"
      onPress={onPress}
      style={[styles.wrap, { width: size, height: size * 0.72 }]}
    >
      <Animated.View style={[styles.stage, squashStyle]}>
        {/* floating side hearts / stars */}
        <Animated.View style={[styles.floatLeft, heartStyle]}>
          <Ionicons
            name={mood === "watching" ? "star" : "heart"}
            size={size * 0.09}
            color={mood === "watching" ? pastel.peachDeep : pastel.pinkDeep}
          />
        </Animated.View>
        <Animated.View style={[styles.floatRight, heartStyle]}>
          <Ionicons
            name={mood === "watching" ? "star" : "heart"}
            size={size * 0.07}
            color={mood === "watching" ? pastel.butter : pastel.lavenderDeep}
          />
        </Animated.View>

        <View style={styles.blobs}>
          <Animated.View style={styleA}>
            <Blob
              diameter={blob}
              body={pastel.pink}
              cheek={pastel.pinkDeep}
              mood={mood}
              eyeStyle={eyeStyle}
              flip={false}
            />
          </Animated.View>
          <Animated.View style={[styleB, { marginLeft: -blob * 0.18 }]}>
            <Blob
              diameter={blob}
              body={pastel.lavender}
              cheek={pastel.lavenderDeep}
              mood={mood}
              eyeStyle={eyeStyle}
              flip
            />
          </Animated.View>
        </View>

        {/* heart between / above them */}
        <Animated.View style={[styles.centerHeart, heartStyle]}>
          <Ionicons name="heart" size={size * 0.14} color={colors.accent} />
        </Animated.View>

        {mood === "waiting" && <Text style={[styles.dots, { fontSize: size * 0.11 }]}>···</Text>}
        {mood === "watching" && (
          <View style={[styles.popcorn, { width: size * 0.2, height: size * 0.16 }]}>
            <View style={styles.popcornTop}>
              <View style={[styles.kernel, { backgroundColor: pastel.butter }]} />
              <View style={[styles.kernel, { backgroundColor: "#FFFFFF" }]} />
              <View style={[styles.kernel, { backgroundColor: pastel.butter }]} />
            </View>
            <View style={[styles.popcornBox, { backgroundColor: pastel.pinkDeep }]} />
          </View>
        )}

        {burst > 0 && (
          <View key={burst} style={styles.burst} pointerEvents="none">
            <BurstHeart left="22%" delay={0} size={size * 0.1} color={pastel.pinkDeep} />
            <BurstHeart left="46%" delay={90} size={size * 0.13} color={colors.accent} />
            <BurstHeart left="68%" delay={180} size={size * 0.09} color={pastel.lavenderDeep} />
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

function BurstHeart(props: {
  left: `${number}%`;
  delay: number;
  size: number;
  color: string;
}): React.JSX.Element {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withDelay(props.delay, withTiming(1, { duration: 750 }));
  }, [progress, props.delay]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
    transform: [
      { translateY: -progress.value * 56 },
      { scale: 0.6 + progress.value * 0.7 },
    ],
  }));
  return (
    <Animated.View style={[{ position: "absolute", bottom: "46%", left: props.left }, style]}>
      <Ionicons name="heart" size={props.size} color={props.color} />
    </Animated.View>
  );
}

function Blob(props: {
  diameter: number;
  body: string;
  cheek: string;
  mood: MascotMood;
  eyeStyle: ReturnType<typeof useAnimatedStyle>;
  flip: boolean;
}): React.JSX.Element {
  const d = props.diameter;
  const eye = Math.max(5, d * 0.085);
  const happyEyes = props.mood === "happy";
  const glance = props.mood === "waiting" ? (props.flip ? -d * 0.03 : d * 0.03) : 0;

  return (
    <View
      style={[
        styles.blob,
        {
          width: d,
          height: d * 0.94,
          borderRadius: d * 0.48,
          backgroundColor: props.body,
        },
      ]}
    >
      {/* sprout / bow */}
      <View
        style={[
          styles.sprout,
          {
            width: d * 0.16,
            height: d * 0.16,
            borderRadius: d * 0.08,
            backgroundColor: props.flip ? pastel.mintDeep : pastel.peachDeep,
            top: -d * 0.06,
            [props.flip ? "right" : "left"]: d * 0.16,
          },
        ]}
      />
      <View style={[styles.face, { transform: [{ translateX: glance }] }]}>
        <View style={styles.eyes}>
          {happyEyes ? (
            <>
              <View style={[styles.arcEye, { width: eye * 2.1, height: eye * 1.5 }]} />
              <View style={[styles.arcEye, { width: eye * 2.1, height: eye * 1.5 }]} />
            </>
          ) : (
            <Animated.View style={[styles.eyes, props.eyeStyle]}>
              <View style={[styles.eye, { width: eye, height: eye * 1.35, borderRadius: eye }]} />
              <View style={[styles.eye, { width: eye, height: eye * 1.35, borderRadius: eye }]} />
            </Animated.View>
          )}
        </View>
        <View style={styles.cheeks}>
          <View
            style={[
              styles.cheek,
              { width: d * 0.17, height: d * 0.1, borderRadius: d * 0.08, backgroundColor: props.cheek },
            ]}
          />
          <View
            style={[
              styles.cheek,
              { width: d * 0.17, height: d * 0.1, borderRadius: d * 0.08, backgroundColor: props.cheek },
            ]}
          />
        </View>
        <View
          style={[
            styles.mouth,
            {
              width: d * (props.mood === "happy" ? 0.2 : 0.14),
              height: d * (props.mood === "happy" ? 0.13 : 0.09),
              borderRadius: d * 0.1,
            },
          ]}
        />
      </View>
      {/* tiny feet */}
      <View style={styles.feet}>
        <View style={[styles.foot, { width: d * 0.2, backgroundColor: props.cheek }]} />
        <View style={[styles.foot, { width: d * 0.2, backgroundColor: props.cheek }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
  },
  stage: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  blobs: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingBottom: 6,
  },
  blob: {
    alignItems: "center",
    justifyContent: "center",
  },
  sprout: {
    position: "absolute",
    transform: [{ rotate: "24deg" }],
  },
  face: {
    alignItems: "center",
    gap: 5,
  },
  eyes: {
    flexDirection: "row",
    gap: 16,
    alignItems: "center",
  },
  eye: {
    backgroundColor: colors.text,
  },
  arcEye: {
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderRightWidth: 3.5,
    borderColor: colors.text,
    borderTopLeftRadius: 999,
    borderTopRightRadius: 999,
  },
  cheeks: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "72%",
    marginTop: -2,
  },
  cheek: {
    opacity: 0.55,
  },
  mouth: {
    borderBottomWidth: 3.5,
    borderLeftWidth: 3,
    borderRightWidth: 3,
    borderColor: colors.text,
    marginTop: -4,
  },
  feet: {
    position: "absolute",
    bottom: -4,
    flexDirection: "row",
    gap: 14,
  },
  foot: {
    height: 9,
    borderRadius: 999,
    opacity: 0.8,
  },
  centerHeart: {
    position: "absolute",
    top: "4%",
    alignSelf: "center",
  },
  floatLeft: {
    position: "absolute",
    top: "22%",
    left: "4%",
  },
  floatRight: {
    position: "absolute",
    top: "14%",
    right: "5%",
  },
  dots: {
    position: "absolute",
    top: 0,
    alignSelf: "center",
    color: colors.textMuted,
    fontWeight: "800",
  },
  popcorn: {
    position: "absolute",
    bottom: 2,
    alignSelf: "center",
    alignItems: "center",
  },
  popcornTop: {
    flexDirection: "row",
    gap: 2,
    zIndex: 1,
  },
  kernel: {
    width: 13,
    height: 13,
    borderRadius: 999,
  },
  popcornBox: {
    width: "82%",
    flex: 1,
    marginTop: -5,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },
  burst: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
});
