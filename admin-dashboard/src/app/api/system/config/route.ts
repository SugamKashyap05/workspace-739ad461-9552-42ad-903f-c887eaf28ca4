import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { cookies } from "next/headers";

// Define shape of the row since we can't rely on Prisma Client types right now
interface SystemConfigRow {
    key: string;
    value: string;
    description?: string;
    updatedAt: string;
}

async function ensureAdmin() {
    const cookieStore = await cookies();
    const session = cookieStore.get("admin_session");
    return !!session;
}

export async function GET() {
    if (!await ensureAdmin()) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        // Use raw query because Prisma Client might be stale
        const configs = await db.$queryRawUnsafe<SystemConfigRow[]>(
            `SELECT * FROM SystemConfig`
        );

        const configMap = configs.reduce((acc: Record<string, string>, curr: SystemConfigRow) => {
            acc[curr.key] = curr.value;
            return acc;
        }, {} as Record<string, string>);

        return NextResponse.json(configMap);
    } catch (error) {
        console.error("Config Fetch Error:", error);
        return NextResponse.json({ error: "Failed to fetch config" }, { status: 500 });
    }
}

export async function PATCH(req: Request) {
    if (!await ensureAdmin()) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const body = await req.json();
        const { key, value } = body;

        // Use raw SQL for upsert
        // SQLite upsert syntax: INSERT INTO ... ON CONFLICT(key) DO UPDATE SET value=...
        await db.$executeRawUnsafe(
            `INSERT INTO SystemConfig (key, value, updatedAt) VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(key) DO UPDATE SET value = ?, updatedAt = CURRENT_TIMESTAMP`,
            key,
            String(value),
            String(value)
        );

        return NextResponse.json({ success: true, key, value });
    } catch (error) {
        console.error("Config Update Error:", error);
        return NextResponse.json({ error: "Failed to update config" }, { status: 500 });
    }
}
