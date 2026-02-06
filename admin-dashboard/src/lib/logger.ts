import { db } from "@/lib/db";

const MAX_LOGS_BATCH = 50;
let logQueue: { level: string; message: string; source: string; timestamp: Date }[] = [];
let isFlushing = false;

// Function to flush logs to DB
async function flushLogs() {
    if (isFlushing || logQueue.length === 0) return;
    isFlushing = true;

    const logsToInsert = [...logQueue];
    logQueue = [];

    try {
        await db.systemLog.createMany({
            data: logsToInsert
        });
    } catch (error) {
        process.stdout.write(`[LOGGER ERROR] Failed to flush logs: ${error}\n`);
    } finally {
        isFlushing = false;
        if (logQueue.length > 0) setTimeout(flushLogs, 1000);
    }
}

// Helper to add log
function addLog(level: "info" | "error" | "warn", ...args: any[]) {
    const message = args.map(arg => {
        if (arg instanceof Error) {
            return `${arg.message}\n${arg.stack}`;
        }
        if (typeof arg === 'object') return JSON.stringify(arg);
        return String(arg);
    }).join(' ');

    // PREVENT INFINITE LOOP: Ignore Prisma's own logs about SystemLog inserts
    if (message.includes("SystemLog") || message.includes("prisma:query")) {
        return;
    }

    // Write to standard output first
    process.stdout.write(`[ADMIN][${level.toUpperCase()}] ${message}\n`);

    logQueue.push({
        level,
        message,
        source: "admin",
        timestamp: new Date()
    });

    if (logQueue.length >= MAX_LOGS_BATCH) {
        flushLogs();
    } else {
        // Debounce flush
        setTimeout(flushLogs, 2000);
    }
}

// Global interceptor setup
if (!(global as any).hasDbLogger) {
    const originalLog = console.log;
    const originalError = console.error;
    const originalWarn = console.warn;

    console.log = (...args) => {
        addLog("info", ...args);
        // originalLog.apply(console, args);
    };

    console.error = (...args) => {
        addLog("error", ...args);
        // originalError.apply(console, args);
    };

    console.warn = (...args) => {
        addLog("warn", ...args);
        // originalWarn.apply(console, args);
    };

    (global as any).hasDbLogger = true;
    console.log("Database Logger initialized for Admin Dashboard.");
}

// Keep getLogs for backward compatibility if needed, but unused now
export function getLogs(limit = 100) {
    return [];
}
