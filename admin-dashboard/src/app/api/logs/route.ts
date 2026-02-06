import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

// Main app log file is one directory up from admin-dashboard root
const LOG_FILE_PATH = path.join(process.cwd(), "../dev.log");

export async function GET() {
    try {
        // Check if file exists
        try {
            await fs.access(LOG_FILE_PATH);
        } catch {
            return NextResponse.json({ logs: ["[WARN] Log file not found at: " + LOG_FILE_PATH] });
        }

        const content = await fs.readFile(LOG_FILE_PATH, "utf-8");
        const lines = content.split("\n").filter(Boolean);
        const lastLines = lines.slice(-100); // Get last 100 lines

        return NextResponse.json({ logs: lastLines });
    } catch (error) {
        console.error("Error reading log file:", error);
        return NextResponse.json(
            { error: "Failed to read logs", details: String(error) },
            { status: 500 }
        );
    }
}
