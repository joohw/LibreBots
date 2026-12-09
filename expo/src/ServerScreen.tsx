import { useEffect, useMemo, useState } from 'react';
import { NavigationContainer, type StackNavigationState } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useColorScheme, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { createApi, type Api, type Bot, type Channel } from './api';
import { BotDetailScreen } from './BotDetailScreen';
import { ChannelList } from './ChannelList';
import { ChatScreen } from './ChatScreen';
import { DraftStore } from './DraftStore';
import { FloatingHeader } from './FloatingHeader';
import { CreateBot } from './CreateBot';
import { LocaleContext, useLabels } from './labels';
import { Overlay } from './Overlay';
import { defaultPreferences, loadPreferences, savePreferences, type Preferences } from './preferences';
import { loadServerUrl, parseServerUrl, saveServerUrl } from './server';
import { palette, type Colors } from './theme';
import { SettingsScreen, type SettingsPage } from './SettingsScreen';
import { useForeground, usePolling } from './usePolling';
import { SetupGate } from './SetupScreen';

type WorkspaceRoutes = {
  Channels: undefined;
  Chat: { channel: Channel };
  BotDetail: { bot: Bot };
  Settings: undefined;
  SettingsDetail: { page: Exclude<SettingsPage, 'menu'> };
};

const Stack = createNativeStackNavigator<WorkspaceRoutes>();

function Workspace({ api, host, colors, editServer, preferences, onPreference }: {
  api: Api; host: string; colors: Colors; editServer: () => void;
  preferences: Preferences; onPreference: (preferences: Preferences) => void;
}) {
  const [drafts] = useState(() => new DraftStore());
  const [creating, setCreating] = useState(false);
  const foreground = useForeground();
  const channels = usePolling(api.channels, 3000, foreground);
  const agents = usePolling(api.bots, 30000, foreground);
  const bots = useMemo(() => new Map(agents.data?.map((bot) => [bot.id, bot])), [agents.data]);
  const settingsProps = {
    api, host, colors, editServer, preferences, onPreference,
    channels: channels.data ?? [], bots: agents.data ?? [], refreshChannels: channels.refresh,
  };

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="Channels">
          {({ navigation }) => {
            const openChannel = (channel: Channel) => navigation.navigate('Chat', { channel });
            return (
              <SafeAreaView style={[styles.screen, { backgroundColor: colors.sidebar }]} edges={['left', 'right', 'bottom']}>
                <ChannelList channels={channels.data} failed={channels.failed} refresh={channels.refresh}
                  colors={colors} onOpen={openChannel} onSettings={() => navigation.navigate('Settings')}
                  onCreate={() => setCreating(true)} />
                {creating && <CreateBot api={api} colors={colors} onClose={() => setCreating(false)} onCreated={(created) => {
                  setCreating(false);
                  channels.refresh();
                  agents.refresh();
                  openChannel(created);
                }} />}
              </SafeAreaView>
            );
          }}
        </Stack.Screen>
        <Stack.Screen name="Chat" getId={({ params }) => params.channel.id}>
          {({ navigation, route }) => (
            <ChatScreen api={api} channel={channels.data?.find(({ id }) => id === route.params.channel.id) ?? route.params.channel}
              bots={bots} drafts={drafts} foreground={foreground} colors={colors} onRead={channels.refresh}
              onBack={navigation.goBack} onBot={(bot) => navigation.navigate('BotDetail', { bot })}
              onMenuChanged={() => { channels.refresh(); agents.refresh(); }} />
          )}
        </Stack.Screen>
        <Stack.Screen name="BotDetail" getId={({ params }) => params.bot.id}>
          {({ navigation, route }) => (
            <BotDetailScreen api={api} bot={bots.get(route.params.bot.id) ?? route.params.bot}
              foreground={foreground} colors={colors} onBack={navigation.goBack} />
          )}
        </Stack.Screen>
        <Stack.Screen name="Settings">
          {({ navigation }) => (
            <SettingsScreen {...settingsProps} page="menu" back={navigation.goBack}
              openPage={(page) => navigation.navigate('SettingsDetail', { page })} />
          )}
        </Stack.Screen>
        <Stack.Screen name="SettingsDetail">
          {({ navigation, route }) => (
            <SettingsScreen {...settingsProps} page={route.params.page} back={navigation.goBack}
              openChannel={(channel) => {
                Keyboard.dismiss();
                const { routes } = navigation.getState() as StackNavigationState<WorkspaceRoutes>;
                const chat = routes.find((item) => item.name === 'Chat'
                  && item.params && 'channel' in item.params && item.params.channel.id === channel.id);
                navigation.reset({ index: 1, routes: [routes[0], chat ?? { name: 'Chat', params: { channel } }] });
              }} />
          )}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export function ServerScreen() {
  const [preferences, setPreferences] = useState<Preferences>();
  const labels = useLabels();
  useEffect(() => {
    void loadPreferences().then(setPreferences, () => setPreferences(defaultPreferences));
  }, []);
  if (!preferences) return null;

  function changePreferences(value: Preferences) {
    setPreferences(value);
    void savePreferences(value).catch(() => Alert.alert(labels.settingsError));
  }

  return (
    <LocaleContext.Provider value={preferences.locale}>
      <ServerContent preferences={preferences} onPreference={changePreferences} />
    </LocaleContext.Provider>
  );
}

function ServerContent({ preferences, onPreference }: { preferences: Preferences; onPreference: (value: Preferences) => void }) {
  const labels = useLabels();
  const [server, setServer] = useState<URL | null>();
  const system = useColorScheme() === 'light' ? 'light' : 'dark';
  const mode = preferences.appearance === 'system' ? system : preferences.appearance;
  const [editing, setEditing] = useState(false);
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const colors = palette(mode, preferences.accent);
  const api = useMemo(() => server ? createApi(server) : null, [server]);

  useEffect(() => {
    void loadServerUrl().then(setServer);
  }, []);

  function editServer() {
    setAddress(server?.href ?? '');
    setError('');
    setEditing(true);
  }

  async function connect() {
    if (saving) return;
    const url = parseServerUrl(address);
    if (!url) {
      setError(labels.invalid);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await saveServerUrl(url);
      setServer(url);
      setEditing(false);
      Keyboard.dismiss();
    } catch {
      setError(labels.saveError);
    } finally {
      setSaving(false);
    }
  }

  const connectionForm = (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {editing && <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>{labels.connectTitle}</Text>}
      <Text style={{ color: colors.muted, lineHeight: 20 }}>{labels.connectHint}</Text>
      <TextInput
        accessibilityLabel={labels.address}
        autoCapitalize="none"
        autoComplete="url"
        autoCorrect={false}
        inputMode="url"
        selectTextOnFocus
        editable={!saving}
        placeholder="https://librebots.example.com"
        placeholderTextColor={colors.muted}
        returnKeyType="go"
        value={address}
        onChangeText={setAddress}
        onSubmitEditing={() => void connect()}
        style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.foreground }]}
      />
      {error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}
      <View style={styles.actions}>
        {server && (
          <Pressable accessibilityRole="button" style={styles.button} onPress={() => setEditing(false)} disabled={saving}>
            <Text style={{ color: colors.foreground }}>{labels.cancel}</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" style={[styles.button, { backgroundColor: colors.foreground }]} onPress={() => void connect()} disabled={saving}>
          {saving ? <ActivityIndicator color={colors.background} /> : <Text style={{ color: colors.background }}>{labels.connect}</Text>}
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      {server && api ? (
        <>
          <SetupGate key={server.origin} api={api} colors={colors} editServer={editServer}>
            <Workspace api={api} host={server.host} colors={colors} editServer={editServer}
              preferences={preferences} onPreference={onPreference} />
          </SetupGate>
          <Overlay visible={editing} onClose={() => setEditing(false)}>{connectionForm}</Overlay>
        </>
      ) : server === undefined ? (
        <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.screen}>
          <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
            <FloatingHeader background={colors.background} style={styles.connectionHeader}
              header={<Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>{labels.connectTitle}</Text>}>
              {(paddingTop) => (
                <ScrollView contentInsetAdjustmentBehavior="never" keyboardShouldPersistTaps="handled"
                  contentContainerStyle={[styles.connectionContent, { paddingTop }]}>
                  {connectionForm}
                </ScrollView>
              )}
            </FloatingHeader>
          </SafeAreaView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  connectionHeader: { paddingHorizontal: 20, justifyContent: 'center' },
  connectionContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingBottom: 20 },
  card: { width: '100%', maxWidth: 420, padding: 18, gap: 14, borderRadius: 14, borderWidth: 1 },
  title: { fontSize: 18, fontWeight: '700' },
  input: { minHeight: 48, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  button: { minHeight: 44, minWidth: 64, paddingHorizontal: 12, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
});
