import { z } from 'zod';

export const channelSchema = z.object({
    channelId: z.string().min(1, 'Channel ID is required'),
    channelName: z.string().min(1, 'Channel name is required'),
    channelUrl: z.string().url('Invalid channel URL'),
    channelLogo: z.string().optional().nullable(),
    channelCountry: z.string().optional().nullable(),
    channelSource: z.enum(['iptv-org', 'free-tv', 'world-iptv', 'legal-plus', 'all']).default('iptv-org'),
});

export const favoriteSchema = channelSchema;

export const historySchema = channelSchema;

export const feedbackSchema = z.object({
    channelId: z.string().min(1, 'Channel ID is required'),
    channelName: z.string().min(1, 'Channel name is required'),
    channelUrl: z.string().url('Invalid channel URL'),
    channelSource: z.string().optional(),
    issueType: z.enum(['broken', 'low_quality', 'wrong_content', 'other']),
    description: z.string().optional(),
});
