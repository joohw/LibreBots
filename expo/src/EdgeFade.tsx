import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export function EdgeFade({ background, edge, depth }: {
  background: string;
  edge: 'top' | 'bottom';
  depth: number;
}) {
  const fromTop = edge === 'top';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, fromTop ? { bottom: -depth } : { top: -depth }]}>
      <Svg width="100%" height="100%" accessible={false}>
        <Defs>
          <LinearGradient id="fade" x1="0%" x2="0%" y1={fromTop ? '0%' : '100%'} y2={fromTop ? '100%' : '0%'}>
            <Stop offset={fromTop ? 0.45 : 0.15} stopColor={background} />
            <Stop offset={1} stopColor={background} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#fade)" />
      </Svg>
    </View>
  );
}
