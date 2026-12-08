import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { ServerScreen } from '../src/ServerScreen';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <ServerScreen />
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
