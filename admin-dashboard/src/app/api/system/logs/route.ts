import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

async function ensureAdmin() {
    const cookieStore = await cookies();
    const session = cookieStore.get("admin_session");
    return !!session;
}

export async function GET(req: Request) {
    if (!await ensureAdmin()) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get("limit") || "100");

    try {
        // Fetch from DB
        // DEBUG: Force write a log to verify connection
        if (searchParams.get("test") === "true") {
            await db.systemLog.create({
                data: {
                    level: "info",
                    message: "Test Log from Admin API",
                    source: "admin-api"
                }
            });
        }

        const logs = await db.systemLog.findMany({
            take: limit,
            orderBy: { timestamp: 'desc' }
        });
        // Reverse to show oldest first in the terminal view usually, or UI handles it.
        // UI appends new ones? 
        // Actually Admin UI expects array. Let's return as is (descending) and let UI reverse if needed,
        // OR return descending matching the "tail" behavior.
        return NextResponse.json(logs.reverse());
    } catch (error) {
        console.error("Failed to fetch logs from DB:", error);
        return NextResponse.json({ error: "Database Error" }, { status: 500 });
    }
}
