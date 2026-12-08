import { z } from 'zod';
import { RuntimeType } from './types';

export const CreateRoleSchema = z.object({
  name: z.string().min(1).max(100),
  persona: z.string().min(1).max(2000)
});

export const CreateBotSchema = z.object({
  name: z.string().min(1).max(100),
  roleId: z.string().uuid(),
  runtimeType: z.nativeEnum(RuntimeType),
  modelBindingId: z.string().uuid().optional()
});

export const CreateChannelSchema = z.object({
  name: z.string().min(1).max(100)
});

export const AddChannelMemberSchema = z.object({
  botId: z.string().uuid()
});

export const PostMessageSchema = z.object({
  content: z.string().min(1).max(10000),
  authorBotId: z.string().uuid()
});

export const CreateModelBindingSchema = z.object({
  name: z.string().min(1).max(100),
  magpieModelId: z.string().min(1),
  magpieGatewayUrl: z.string().url()
});
