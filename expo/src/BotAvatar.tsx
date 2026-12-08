import { memo, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import type { Phase } from './activity';
import artwork from './avatar-artwork.json';

export const BotAvatar = memo(function BotAvatar({ id = 1, size = 36, phase, animate = false }: {
  id?: number; size?: number; phase?: Phase; animate?: boolean;
}) {
  const count = artwork.length;
  const custom = Number.isInteger(id) && id > count && id <= count + count * count;
  const preset = artwork[id - 1] ? id - 1 : 0;
  const shape = artwork[custom ? Math.floor((id - count - 1) / count) : preset];
  const color = artwork[custom ? (id - count - 1) % count : preset].color;
  const [motion] = useState(() => new Animated.Value(0));
  const [blinking] = useState(() => new Animated.Value(0));
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    if (!animate) return;
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => { if (mounted) setReduceMotion(enabled); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, [animate]);

  useEffect(() => {
    if (!animate || reduceMotion) return;
    const move = Animated.loop(Animated.timing(motion, {
      toValue: 1, duration: phase === 'tool' ? 600 : phase === 'thinking' ? 2400 : 3800,
      easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    const blink = phase ? null : Animated.loop(Animated.timing(blinking, {
      toValue: 1, duration: 5400, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    move.start();
    blink?.start();
    return () => { move.stop(); blink?.stop(); motion.setValue(0); blinking.setValue(0); };
  }, [animate, blinking, motion, phase, reduceMotion]);

  const moving = animate && !reduceMotion;
  return (
    <View accessible={false} style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, moving && {
        transform: [
          { translateY: motion.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -(phase === 'tool' ? 0.12 : 0.06) * size, 0] }) },
          { rotate: motion.interpolate({ inputRange: [0, 0.5, 1], outputRange: phase ? ['-7deg', '7deg', '-7deg'] : ['0deg', '0deg', '0deg'] }) },
        ],
      }]}>
        <Svg pointerEvents="none" width={size} height={size} viewBox={shape.viewBox}>
          <G transform={shape.transform}><Path d={shape.body} fill={color} /></G>
        </Svg>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, moving && !phase && {
          transform: [{ scaleY: blinking.interpolate({ inputRange: [0, 0.88, 0.92, 0.96, 1], outputRange: [1, 1, 0.12, 1, 1] }) }],
        }]}>
          <Svg width={size} height={size} viewBox={shape.viewBox}>
            <G transform={shape.transform}>
              {shape.eyes.map(({ transform, path }, index) => (
                <G key={index} transform={transform}><Path d={path} fill="#17181d" /></G>
              ))}
            </G>
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
});
