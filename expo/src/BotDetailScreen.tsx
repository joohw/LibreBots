import { useIsFocused } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useActivity } from './activity';
import type { Api, Bot } from './api';
import { BotAvatar } from './BotAvatar';
import { FloatingHeader } from './FloatingHeader';
import { Feedback, FormCard, useAction } from './forms';
import { useLabels } from './labels';
import type { Colors } from './theme';
import { IconButton } from './ui';
import { usePolling } from './usePolling';
import { AgentModelSettings } from './AgentModelSettings';

export function BotDetailScreen({ api, bot, foreground, colors, onBack }: {
  api: Api; bot: Bot; foreground: boolean; colors: Colors; onBack: () => void;
}) {
  const labels = useLabels();
  const active = useIsFocused() && foreground;
  const activity = useActivity(api.activity, active);
  const jobs = usePolling(api.jobs, 10000, active);
  const routines = jobs.data?.filter((job) => job.botId === bot.id);
  const action = useAction();

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['left', 'right', 'bottom']}>
      <FloatingHeader background={colors.background} style={styles.header} header={<>
        <IconButton label={labels.goBack} colors={colors} onPress={onBack}>
          <ChevronLeft size={22} color={colors.foreground} />
        </IconButton>
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.foreground }]}>{labels.botDetails}</Text>
      </>}>
        {(paddingTop) => (
          <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={[styles.content, { paddingTop }]}>
            <View style={styles.profile}>
              <BotAvatar id={bot.avatarId} size={96} animate={active} phase={activity[bot.id]?.phase} />
              <Text style={[styles.name, { color: colors.foreground }]}>{bot.name}</Text>
            </View>
            <AgentModelSettings api={api} botId={bot.id} colors={colors} />
            <FormCard title={labels.routines} colors={colors}>
              {jobs.failed && !routines ? <Feedback message={labels.toolsError} colors={colors} error retry={jobs.refresh} />
                : !routines ? <ActivityIndicator color={colors.primary} />
                  : !routines.length ? <Feedback message={labels.noJobs} colors={colors} />
                    : routines.map((job) => (
                      <View key={job.id} style={styles.row}>
                        <Text style={[styles.jobName, { color: colors.foreground }]}>{job.name}</Text>
                        <Switch accessibilityLabel={job.name} value={job.state === 'active'}
                          disabled={action.busy || (job.state !== 'active' && job.state !== 'paused')}
                          onValueChange={(enabled) => void action.run(async () => {
                            await api.setJobEnabled(job.id, enabled);
                            jobs.refresh();
                          })} />
                      </View>
                    ))}
              <Feedback message={action.error} colors={colors} error />
            </FormCard>
          </ScrollView>
        )}
      </FloatingHeader>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 12 },
  heading: { fontSize: 19, fontWeight: '700' },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 16, gap: 20 },
  profile: { alignItems: 'center', gap: 8, paddingVertical: 12 },
  name: { fontSize: 24, fontWeight: '700', textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  jobName: { flex: 1 },
});
