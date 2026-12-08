import { createContext, useContext } from 'react';

const zh = {
  server: '服务器', address: '服务器地址', connect: '连接', cancel: '取消', retry: '重试',
  connectTitle: '连接你的 LibreBots 服务器', connectHint: '输入服务器地址，即可查看你的频道和消息。',
  invalid: '请输入完整的 HTTP 或 HTTPS 服务器地址。', saveError: '无法保存服务器地址，请重试。',
  channels: '频道', back: '返回频道列表', noChannels: '暂无频道', channelsError: '无法加载频道。',
  botMenu: 'Bot 菜单', channelMenu: '频道菜单', members: '频道成员', noMembers: '暂无 Bot 成员', routines: '例行任务',
  channelName: '频道名称', channelId: '频道 ID', botDetails: 'Bot 详情', goBack: '返回',
  renameChannel: '重命名频道', renameBot: '重命名 Bot', copyChannelId: '复制频道 ID', copyBotId: '复制 Bot ID', copyError: '复制失败',
  messagesError: '无法加载消息。', noMessages: '还没有消息', readOnly: '此频道仅机器人可发送消息。',
  message: '输入消息', send: '发送', sendError: '发送失败', reply: '正在准备回复…',
  everyone: '所有 Bot', mention: '提及机器人', attach: '添加附件', remove: '移除附件',
  attachmentLimit: '最多 6 个附件，单个不超过 6 MB，合计不超过 12 MB。', attachmentError: '无法打开附件。',
  unknownBot: '机器人', untitledFile: '附件', unread: '未读',
  settings: '设置', addBot: '添加 Bot', botName: 'Bot 名称', runtime: '运行时', models: '模型绑定', modelId: 'Magpie 模型 ID',
  noModels: '暂无模型绑定', modelRequired: '请先在设置中添加模型绑定。', addModel: '添加模型绑定',
  appearance: '外观', system: '跟随系统', dark: '深色', light: '浅色', language: '语言',
  save: '保存', name: '名称', none: '无', newChannel: '新建频道', includeUser: '允许用户发送消息', addMember: '添加成员',
  jobs: '定时任务', noJobs: '暂无任务', pause: '暂停', resume: '恢复', toolsError: '加载失败。', tool: '正在调用工具…',
  newJob: '新建任务', editJob: '编辑任务', prompt: '提示词', timezone: '时区', once: '一次', cron: '重复',
  startTime: '执行时间（ISO 8601）', cronExpression: 'Cron 表达式', history: '运行记录', noRuns: '暂无运行记录',
  removeJob: '删除任务', open: '打开', channel: '频道', bot: 'Bot', accent: '主题色',
  neutral: '中性', blue: '蓝色', violet: '紫色', green: '绿色', backToSettings: '返回设置', settingsError: '无法保存界面设置。',
};

const en: typeof zh = {
  server: 'Server', address: 'Server address', connect: 'Connect', cancel: 'Cancel', retry: 'Retry',
  connectTitle: 'Connect to your LibreBots server', connectHint: 'Enter your server address to see your channels and messages.',
  invalid: 'Enter a complete HTTP or HTTPS server address.', saveError: 'Could not save the server address. Try again.',
  channels: 'Channels', back: 'Back to channels', noChannels: 'No channels yet', channelsError: 'Could not load channels.',
  botMenu: 'Bot menu', channelMenu: 'Channel menu', members: 'Channel members', noMembers: 'No Bot members', routines: 'Routines',
  channelName: 'Channel name', channelId: 'Channel ID', botDetails: 'Bot details', goBack: 'Back',
  renameChannel: 'Rename channel', renameBot: 'Rename Bot', copyChannelId: 'Copy channel ID', copyBotId: 'Copy Bot ID', copyError: 'Could not copy',
  messagesError: 'Could not load messages.', noMessages: 'No messages yet', readOnly: 'Only Bots can send messages in this channel.',
  message: 'Message', send: 'Send', sendError: 'Could not send the message', reply: 'Preparing a reply…',
  everyone: 'All Bots', mention: 'Mention a Bot', attach: 'Attach a file', remove: 'Remove attachment',
  attachmentLimit: 'Up to 6 files, 6 MB each and 12 MB in total.', attachmentError: 'Could not open the attachment.',
  unknownBot: 'Bot', untitledFile: 'Attachment', unread: 'Unread',
  settings: 'Settings', addBot: 'Add Bot', botName: 'Bot name', runtime: 'Runtime', models: 'Model bindings', modelId: 'Magpie model ID',
  noModels: 'No model bindings', modelRequired: 'Add a model binding in Settings first.', addModel: 'Add model binding',
  appearance: 'Appearance', system: 'System', dark: 'Dark', light: 'Light', language: 'Language',
  save: 'Save', name: 'Name', none: 'None', newChannel: 'New channel', includeUser: 'Allow user messages', addMember: 'Add member',
  jobs: 'Scheduled jobs', noJobs: 'No scheduled jobs', pause: 'Pause', resume: 'Resume', toolsError: 'Could not load data.', tool: 'Using a tool…',
  newJob: 'New job', editJob: 'Edit job', prompt: 'Prompt', timezone: 'Time zone', once: 'Once', cron: 'Recurring',
  startTime: 'Start time (ISO 8601)', cronExpression: 'Cron expression', history: 'Run history', noRuns: 'No runs yet',
  removeJob: 'Delete job', open: 'Open', channel: 'Channel', bot: 'Bot', accent: 'Accent',
  neutral: 'Neutral', blue: 'Blue', violet: 'Violet', green: 'Green', backToSettings: 'Back to settings', settingsError: 'Could not save interface settings.',
};

export const defaultLocale = Intl.DateTimeFormat().resolvedOptions().locale.startsWith('zh') ? 'zh-CN' : 'en';
export type Locale = 'en' | 'zh-CN';
export const LocaleContext = createContext<Locale>(defaultLocale);
export function useLabels() {
  return useContext(LocaleContext) === 'zh-CN' ? zh : en;
}
