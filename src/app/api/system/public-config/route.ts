import { NextResponse } from "next/server";
import { getSystemConfig } from "@/lib/config";

export async function GET() {
    const config = await getSystemConfig();
    // Only expose safe public config
    return NextResponse.json({
        registration_enabled: config.registration_enabled,
        default_stream_quality: config.default_stream_quality,
        maxConcurrentRecordings: config.maxConcurrentRecordings,
    });
}
