import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../context/AuthContext";
import { COLORS } from "../theme";

/**
 * Cinematic animated CinePass clapperboard intro overlay.
 * Uses only built-in Animated (native driver, 60fps) so it works identically
 * on iOS, Android, EAS builds, and Expo Go with zero extra native dependencies.
 */
export function CinePassSplashOverlay() {
  const { authReady } = useAuth();
  const [animFinished, setAnimFinished] = useState(false);
  const [hidden, setHidden] = useState(false);

  const containerOpacity = useRef(new Animated.Value(1)).current;
  const markScale = useRef(new Animated.Value(0.82)).current;
  const markOpacity = useRef(new Animated.Value(0)).current;
  const armRotate = useRef(new Animated.Value(0)).current; // 0 = open (-24deg), 1 = snapped shut (0deg)
  const glowScale = useRef(new Animated.Value(0.7)).current;
  const glowOpacity = useRef(new Animated.Value(0)).current;
  const wordOpacity = useRef(new Animated.Value(0)).current;
  const wordTranslateY = useRef(new Animated.Value(16)).current;
  const barScaleX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const sequence = Animated.sequence([
      // 1. Frame + glow appear with clapperboard open
      Animated.parallel([
        Animated.timing(markOpacity, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(markScale, {
          toValue: 1,
          friction: 7,
          tension: 120,
          useNativeDriver: true,
        }),
        Animated.timing(glowOpacity, {
          toValue: 0.85,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(glowScale, {
          toValue: 1.12,
          duration: 280,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
      // 2. Clapperboard snaps shut!
      Animated.spring(armRotate, {
        toValue: 1,
        friction: 5,
        tension: 200,
        useNativeDriver: true,
      }),
      // 3. CINEPASS wordmark + crimson accent bar reveal
      Animated.parallel([
        Animated.timing(wordOpacity, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(wordTranslateY, {
          toValue: 0,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(barScaleX, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      // 4. Short beat before revealing app
      Animated.delay(180),
    ]);

    sequence.start(() => {
      setAnimFinished(true);
    });

    return () => {
      sequence.stop();
    };
  }, [armRotate, barScaleX, glowOpacity, glowScale, markOpacity, markScale, wordOpacity, wordTranslateY]);

  useEffect(() => {
    if (!animFinished || !authReady) return;
    const fadeOut = Animated.timing(containerOpacity, {
      toValue: 0,
      duration: 240,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    fadeOut.start(() => {
      setHidden(true);
    });
    return () => fadeOut.stop();
  }, [animFinished, authReady, containerOpacity]);

  if (hidden) return null;

  const armDeg = armRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ["-24deg", "0deg"],
  });

  return (
    <Animated.View
      pointerEvents={animFinished && authReady ? "none" : "auto"}
      style={[StyleSheet.absoluteFill, styles.overlay, { opacity: containerOpacity }]}
    >
      <View style={styles.center}>
        <Animated.View
          style={[
            styles.glow,
            { opacity: glowOpacity, transform: [{ scale: glowScale }] },
          ]}
        />

        {/* Framed CinePass Clapperboard Mark */}
        <Animated.View
          renderToHardwareTextureAndroid
          shouldRasterizeIOS
          style={[
            styles.markFrame,
            { opacity: markOpacity, transform: [{ scale: markScale }] },
          ]}
        >
          <View style={styles.clapperContainer}>
            {/* Hinged Clapper Arm */}
            <Animated.View
              style={[
                styles.clapperArm,
                {
                  transform: [
                    { translateX: -28 },
                    { rotate: armDeg },
                    { translateX: 28 },
                  ],
                },
              ]}
            >
              <View style={styles.stripe} />
              <View style={styles.stripe} />
              <View style={styles.stripe} />
            </Animated.View>

            {/* Clapper Body */}
            <View style={styles.clapperBody}>
              <View style={styles.bodyTopHighlight} />
              <View style={styles.ticketLineLong} />
              <View style={styles.ticketLineShort} />
            </View>
          </View>
        </Animated.View>

        {/* Wordmark */}
        <Animated.View
          style={[
            styles.wordmarkWrap,
            { opacity: wordOpacity, transform: [{ translateY: wordTranslateY }] },
          ]}
        >
          <Text style={styles.wordmark}>
            <Text style={styles.wordWhite}>CINE</Text>
            <Text style={styles.wordRed}>PASS</Text>
          </Text>
          <Animated.View
            style={[styles.accentBar, { transform: [{ scaleX: barScaleX }] }]}
          />
          <Text style={styles.tagline}>A STRIEVE GRID PRODUCT</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: COLORS.bg,
    zIndex: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
  },
  glow: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "rgba(255, 23, 54, 0.16)",
  },
  markFrame: {
    width: 108,
    height: 108,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: "rgba(255, 23, 54, 0.78)",
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  clapperContainer: {
    width: 58,
    height: 50,
    justifyContent: "flex-end",
  },
  clapperArm: {
    width: 58,
    height: 13,
    borderRadius: 3,
    backgroundColor: COLORS.primarySoft,
    marginBottom: 3,
    flexDirection: "row",
    justifyContent: "space-evenly",
    alignItems: "center",
    overflow: "hidden",
  },
  stripe: {
    width: 7,
    height: 24,
    backgroundColor: COLORS.bg,
    transform: [{ rotate: "22deg" }],
  },
  clapperBody: {
    width: 58,
    height: 33,
    borderRadius: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 9,
    paddingTop: 10,
    gap: 5,
    overflow: "hidden",
  },
  bodyTopHighlight: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: COLORS.primaryNeon,
  },
  ticketLineLong: {
    width: "92%",
    height: 3.5,
    borderRadius: 2,
    backgroundColor: "#F3EEE6",
  },
  ticketLineShort: {
    width: "62%",
    height: 3.5,
    borderRadius: 2,
    backgroundColor: "#F3EEE6",
  },
  wordmarkWrap: {
    marginTop: 22,
    alignItems: "center",
  },
  wordmark: {
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: 7,
  },
  wordWhite: {
    color: "#FFFFFF",
  },
  wordRed: {
    color: COLORS.primaryNeon,
  },
  accentBar: {
    width: 112,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: COLORS.primaryNeon,
    marginTop: 10,
  },
  tagline: {
    color: COLORS.textDim,
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 2.8,
    marginTop: 12,
  },
});
