import { useContext, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { X } from 'lucide-react-native';
import type { Api } from './api';
import { Action } from './forms';
import { useTranslation } from './i18n';
import { LocaleContext } from './labels';
import type { Colors } from './theme';
import { IconButton } from './ui';

export function WorkspaceDesktop({ api, colors, active, onClose }: { api: Api; colors: Colors; active: boolean; onClose: () => void }) {
  const locale = useContext(LocaleContext);
  const t = useTranslation();
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const url = api.desktopViewer(locale);
  const origin = new URL(url).origin;
  return <Modal onRequestClose={onClose} presentationStyle="fullScreen" animationType="slide">
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <IconButton label={t('common.close')} colors={colors} onPress={onClose}><X color={colors.foreground} size={22} /></IconButton>
      </View>
      <Text style={[styles.hint, { color: colors.muted }]}>{t('desktop.description')}</Text>
      {failed ? <View style={styles.error}>
        <Text style={{ color: colors.muted }}>{t('desktop.unavailable')}</Text>
        <Action title={t('desktop.reconnect')} colors={colors} onPress={() => { setFailed(false); setAttempt((value) => value + 1); }} />
      </View> : active && <WebView key={attempt} source={{ uri: url }} style={styles.screen} originWhitelist={[origin]}
        onShouldStartLoadWithRequest={(request) => {
          try { return new URL(request.url).origin === origin; } catch { return false; }
        }}
        onError={() => setFailed(true)} onHttpError={() => setFailed(true)}
        onContentProcessDidTerminate={() => setFailed(true)} onRenderProcessGone={() => setFailed(true)}
        startInLoadingState renderLoading={() => <ActivityIndicator color={colors.primary} />}
        javaScriptEnabled allowsFullscreenVideo={false} javaScriptCanOpenWindowsAutomatically={false}
        setSupportMultipleWindows={false} allowFileAccess={false} mixedContentMode="never" />}
    </SafeAreaView>
  </Modal>;
}
const styles = StyleSheet.create({
  screen: { flex: 1 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 16 },
  hint: { paddingHorizontal: 16, paddingBottom: 12 },
  error: { flex: 1, padding: 24, gap: 16, justifyContent: 'center' },
});
