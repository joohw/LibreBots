import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Hash, Plus, Settings } from 'lucide-react-native';
import type { Channel } from './api';
import { useLabels } from './labels';
import type { Colors } from './theme';
import { IconButton, Status } from './ui';
import { BotAvatar } from './BotAvatar';
import { FloatingHeader } from './FloatingHeader';

export function ChannelList({ channels, failed, refresh, onOpen, onSettings, onCreate, colors }: {
  channels?: Channel[]; failed: boolean; refresh: () => void; onOpen: (channel: Channel) => void;
  onSettings: () => void; onCreate: () => void; colors: Colors;
}) {
  const labels = useLabels();
  return (
    <View style={[styles.screen, { backgroundColor: colors.sidebar }]}>
      <FloatingHeader background={colors.sidebar} minHeight={72} style={styles.header} header={<>
        <Text accessibilityRole="header" style={[styles.brand, { color: colors.foreground }]}>LibreBots</Text>
        <View pointerEvents="box-none" style={styles.actions}>
          <IconButton label={labels.settings} colors={colors} onPress={onSettings}>
            <Settings color={colors.foreground} size={20} />
          </IconButton>
          <IconButton label={labels.addBot} colors={colors} onPress={onCreate}>
            <Plus color={colors.foreground} size={22} />
          </IconButton>
        </View>
      </>}>
        {(paddingTop) => channels?.length ? (
          <FlatList
            accessibilityLabel={labels.channels}
            data={channels}
            keyExtractor={(channel) => channel.id}
            contentInsetAdjustmentBehavior="never"
            contentContainerStyle={[styles.list, { paddingTop }]}
            renderItem={({ item: channel }) => {
              const unread = channel.manuallyUnread || (channel.latestMessageCursor !== null
                && channel.latestMessageCursor > (channel.readCursor ?? ''));
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={unread ? `${channel.name}, ${labels.unread}` : channel.name}
                  onPress={() => onOpen(channel)}
                  style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.selected }]}
                >
                  <View style={styles.avatar}>
                    {channel.avatarIds.length === 0 ? <Hash size={22} color={colors.muted} /> : (
                      channel.avatarIds.slice(0, 4).map((id, index) => (
                        <BotAvatar key={channel.avatarBotIds?.[index] ?? index} id={id} size={channel.avatarIds.length === 1 ? 42 : 20} />
                      ))
                    )}
                  </View>
                  <View style={styles.summary}>
                    <Text numberOfLines={1} style={[styles.name, { color: colors.foreground }]}>{channel.name}</Text>
                    {channel.latestMessagePreview ? (
                      <Text numberOfLines={1} style={{ color: colors.muted }}>{channel.latestMessagePreview}</Text>
                    ) : null}
                  </View>
                  {unread && <View style={[styles.dot, { backgroundColor: colors.unread }]} />}
                </Pressable>
              );
            }}
          />
        ) : (
          <View style={[styles.screen, { paddingTop }]}>
            <Status colors={colors} message={failed ? labels.channelsError : channels ? labels.noChannels : undefined}
              retry={failed ? refresh : undefined} />
          </View>
        )}
      </FloatingHeader>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14 },
  brand: { fontSize: 20, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 8 },
  avatar: { width: 44, height: 44, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 8, paddingBottom: 12, gap: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  summary: { flex: 1, gap: 3 },
  name: { fontSize: 15, fontWeight: '600' },
  dot: { width: 7, height: 7, borderRadius: 4, marginEnd: 3 },
});
