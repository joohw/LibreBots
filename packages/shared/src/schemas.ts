import { z } from 'zod';
import { RuntimeType } from './types';

export const CreateRoleSchema = z.object({
  name: z.string().min(1).max(100),
  persona: z.string().min(1).max(2000)
});

export const BotAvatarSchema = z.number().int().min(1).max(12 + 12 * 12);

export const CreateBotSchema = z.object({
  name: z.string().min(1).max(100),
  roleId: z.string().uuid().optional(),
  runtimeType: z.nativeEnum(RuntimeType)
    .refine((runtime) => runtime !== RuntimeType.ECHO, 'Echo is unavailable for new bots'),
  modelBindingId: z.string().uuid().optional(),
  avatarId: BotAvatarSchema.optional()
}).refine((bot) => bot.runtimeType !== RuntimeType.OPENCODE || Boolean(bot.modelBindingId), {
  path: ['modelBindingId'],
  message: 'Select a model binding for OpenCode'
});

export const CreateChannelSchema = z.object({
  name: z.string().trim().min(1).max(100),
  includeUser: z.boolean().default(true)
});

export const RenameChannelSchema = z.object({
  name: z.string().trim().min(1).max(100),
  renameBot: z.boolean().default(false)
});

export const AddChannelMemberSchema = z.object({
  botId: z.string().uuid()
});

export const PostMessageSchema = z.object({
  content: z.string().max(10000),
  authorBotId: z.string().uuid().optional(),
  parts: z.array(z.discriminatedUnion('type', [
    z.object({ type: z.literal('text'), text: z.string().max(10000) }),
    z.object({ type: z.literal('mention'), id: z.union([z.string().uuid(), z.literal('everyone')]) }),
    z.object({ type: z.literal('attachment'), index: z.number().int().min(0).max(5) })
  ])).min(1).max(512).optional(),
  attachments: z.array(z.object({
    name: z.string().trim().min(1).max(255),
    data: z.string().min(1).max(8 * 1024 * 1024)
  })).max(6).default([])
}).superRefine(({ content, attachments, parts }, ctx) => {
  const text = parts?.map((part) => part.type === 'text' ? part.text : part.type === 'mention' ? '@' + part.id : '').join('') ?? content;
  const indices = parts?.flatMap((part) => part.type === 'attachment' ? [part.index] : []);
  if (indices && (indices.length !== attachments.length || indices.some((index, position) => index !== position))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Attachment positions do not match the message' });
  }
  if (text.length > 10000 || (!text.trim() && !attachments.length)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a message of up to 10000 characters or attach a file' });
  }
});

export const CreateModelBindingSchema = z.object({
  name: z.string().trim().min(1).max(100),
  magpieModelId: z.string().trim().min(1),
  magpieGatewayUrl: z.string().url().optional()
});
