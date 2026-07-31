import { z } from 'zod';

export const channelIdSchema = z
    .string()
    .min(1, 'Channel ID is required')
    .max(160, 'Channel ID is too long')
    .regex(/^[A-Za-z0-9_:@\-./]+$/, 'Channel ID contains unsupported characters');

export const activeChannelSourceSchema = z.enum(['iptv-org', 'free-tv', 'legal-plus']);

export const channelSchema = z.object({
    channelId: channelIdSchema,
    channelName: z.string().min(1, 'Channel name is required'),
    channelUrl: z.string().url('Invalid channel URL'),
    channelLogo: z.string().optional().nullable(),
    channelCountry: z.string().optional().nullable(),
    channelSource: activeChannelSourceSchema.default('iptv-org'),
});

export const favoriteSchema = channelSchema;

export const historySchema = channelSchema.extend({
    lastPosition: z.number().int().nonnegative().optional(),
});

export const feedbackSchema = z.object({
    channelId: channelIdSchema,
    channelName: z.string().min(1, 'Channel name is required'),
    channelUrl: z.string().url('Invalid channel URL'),
    channelSource: activeChannelSourceSchema.optional(),
    issueType: z.enum(['broken', 'low_quality', 'wrong_content', 'other']),
    description: z.string().optional(),
});

export const reliabilityReportSchema = z.object({
    channelId: channelIdSchema,
    channelName: z.string().min(1, 'Channel name is required'),
    channelUrl: z.string().url('Invalid channel URL'),
    channelSource: activeChannelSourceSchema,
    issue: z.enum(['broken', 'low_quality', 'wrong_content', 'other']).default('broken'),
});
