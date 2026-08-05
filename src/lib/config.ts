import { db } from "@/lib/db";

export interface SystemConfig {
    maintenance_mode: boolean;
    registration_enabled: boolean;
    default_stream_quality: "720p" | "1080p" | "4K";
    maxConcurrentRecordings: number;
    retentionDays: number;
    recordingQuality?: { crf: number; preset: string; maxResolution: string };
    [key: string]: any;
}

export const defaultSystemConfig: SystemConfig = {
    maintenance_mode: false,
    registration_enabled: true,
    default_stream_quality: "1080p",
    maxConcurrentRecordings: 3,
    retentionDays: 14,
    recordingQuality: { crf: 23, preset: 'fast', maxResolution: '1080p' },
};

export async function getSystemConfig(): Promise<SystemConfig> {
    try {
        // Use raw query to avoid stale Prisma Client issues
        // Using $queryRawUnsafe because $queryRaw expects a template literal and specific types
        const rows = await db.$queryRawUnsafe<any[]>(
            `SELECT key, value FROM SystemConfig`
        );

        const config = { ...defaultSystemConfig };

        rows.forEach((row) => {
            if (row.key === "maintenance_mode" || row.key === "registration_enabled") {
                config[row.key as keyof SystemConfig] = row.value === "true";
            } else if (row.key === "maxConcurrentRecordings") {
                config[row.key as keyof SystemConfig] = parseInt(row.value, 10) || 3;
            } else if (row.key === "retentionDays") {
                config[row.key as keyof SystemConfig] = parseInt(row.value, 10) || 14;
            } else {
                // @ts-ignore
                config[row.key] = row.value;
            }
        });

        return config;
    } catch (error) {
        console.error("Failed to fetch system config:", error);
        return defaultSystemConfig;
    }
}
