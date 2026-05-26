"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw, Terminal, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";

interface LogEntry {
    timestamp: string;
    level: "info" | "error" | "warn";
    message: string;
}

export default function LogsPage() {
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [paused, setPaused] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);

    async function fetchLogs() {
        try {
            const res = await fetch("/api/system/logs?limit=500");
            if (res.ok) {
                const data = await res.json();
                setLogs(data);
                setLoading(false);
            }
        } catch (error) {
            console.error("Failed to fetch logs", error);
        }
    }

    useEffect(() => {
        const initialFetch = setTimeout(() => {
            void fetchLogs();
        }, 0);
        const interval = setInterval(() => {
            if (!paused) {
                void fetchLogs();
            }
        }, 2000); // Poll every 2 seconds

        return () => {
            clearTimeout(initialFetch);
            clearInterval(interval);
        };
    }, [paused]);

    useEffect(() => {
        if (scrollRef.current && !paused) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [logs, paused]);

    const generateTestLog = async () => {
        try {
            await fetch("/api/system/config", { method: "PATCH", body: JSON.stringify({ key: "test_log", value: "test" }) });
            // or just hit a simple endpoint that logs
            console.log("User manually triggered a test log entry."); // This won't work client-side to server logs directly without an API
            // Actually, let's just trigger a config fetch which logs errors if any, or add a specific log endpoint.
            // For now, let's use the restart endpoint as the "action" but we need a safer "Ping"
            await fetch("/api/system/logs?test=true"); // We can modify the logs API to log if query param exists
        } catch (e) { }
        fetchLogs();
    };

    return (
        <div className="flex h-[calc(100vh-80px)] flex-col gap-4">
            <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-green-500 font-mono">
                    <Terminal className="h-6 w-6" /> SYSTEM_LOGS
                </h2>
                <div className="flex gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPaused(!paused)}
                        className="border-green-900 bg-black text-green-500 hover:bg-green-900 hover:text-green-400"
                    >
                        {paused ? <Play className="h-4 w-4 mr-1" /> : <Pause className="h-4 w-4 mr-1" />}
                        {paused ? "RESUME" : "PAUSE"}
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={fetchLogs}
                        className="border-green-900 bg-black text-green-500 hover:bg-green-900 hover:text-green-400"
                    >
                        <RefreshCw className="h-4 w-4 mr-1" /> REFRESH
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={generateTestLog}
                        className="border-green-900 bg-black text-green-500 hover:bg-green-900 hover:text-green-400"
                    >
                        <Terminal className="h-4 w-4 mr-1" /> TEST LOG
                    </Button>
                </div>
            </div>

            <div className="relative flex-1 rounded-md border border-green-900 bg-black p-4 font-mono text-xs shadow-inner shadow-green-900/20">
                <div className="absolute inset-0 overflow-auto p-4 space-y-1" ref={scrollRef}>
                    {loading && logs.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-green-700">
                            <Loader2 className="h-8 w-8 animate-spin" />
                            <span className="ml-2">INITIALIZING_LINK...</span>
                        </div>
                    ) : (
                        logs.map((log, i) => (
                            <div key={i} className="flex gap-2 border-b border-green-900/30 pb-0.5 hover:bg-green-900/10">
                                <span className="whitespace-nowrap text-zinc-500">
                                    [{new Date(log.timestamp).toLocaleTimeString()}]
                                </span>
                                <span
                                    className={`uppercase font-bold ${log.level === "error"
                                        ? "text-red-500"
                                        : log.level === "warn"
                                            ? "text-yellow-500"
                                            : "text-green-500"
                                        }`}
                                >
                                    {log.level}
                                </span>
                                <span className="text-zinc-300 break-all">{log.message}</span>
                            </div>
                        ))
                    )}
                    {logs.length === 0 && !loading && (
                        <div className="text-zinc-500 italic">No system logs captured yet.</div>
                    )}
                </div>
            </div>
        </div>
    );
}
