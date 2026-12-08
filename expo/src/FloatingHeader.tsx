import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EdgeFade } from './EdgeFade';

const fadeDepth = 16;

export function FloatingHeader({ background, minHeight = 64, style, header, children }: {
  background: string;
  minHeight?: number;
  style?: StyleProp<ViewStyle>;
  header: ReactNode;
  children: (paddingTop: number) => ReactNode;
}) {
  const { top } = useSafeAreaInsets();
  const [height, setHeight] = useState(minHeight);

  return (
    <>
      <View pointerEvents="box-none" style={[styles.overlay, { paddingTop: top }]}>
        <EdgeFade background={background} edge="top" depth={fadeDepth} />
        <View pointerEvents="box-none" style={[style, { minHeight }]}
          onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}>
          {header}
        </View>
      </View>
      {children(top + height + fadeDepth)}
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
});
