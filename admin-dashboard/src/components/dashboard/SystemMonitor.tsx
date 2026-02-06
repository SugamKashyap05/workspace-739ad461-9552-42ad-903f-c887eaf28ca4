"use client";

import { useState, useEffect } from "react";
import { Users, Server, Radio, Activity, Cpu, Network } from "lucide-react";

async function fetchMetrics() {
    try {
        const res = await fetch("/api/system/metrics");
        if (!res.ok) return null;
        return await res.json();
    } catch (e) {
        return null;
    }
}

interface SystemMonitorProps {
    userCount: number;
    channelCount: number;
    initialMetrics?: any;
}

export default function SystemMonitor({ userCount, channelCount }: SystemMonitorProps) {
    const [metrics, setMetrics] = useState<any>(null);

    useEffect(() => {
        // Initial fetch
        fetchMetrics().then(setMetrics);

        // Poll every 2 seconds
        const interval = setInterval(() => {
            fetchMetrics().then(data => {
                if (data) setMetrics(data);
            });
        }, 2000);
        return () => clearInterval(interval);
    }, []);

    const cpuLoad = metrics?.cpu?.load ? Math.round(metrics.cpu.load) : 0;
    const memPercent = metrics?.memory?.percent ? Math.round(metrics.memory.percent) : 0;
    const netRx = metrics?.network?.rx_sec ? (metrics.network.rx_sec / 1024 / 1024).toFixed(2) : "0.00"; // MB/s

    // Determine color based on load
    const loadColor = cpuLoad > 80 ? "text-red-500" : cpuLoad > 50 ? "text-yellow-500" : "text-zinc-200";

    return (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatsCard
                title="Total Users"
                value={userCount}
                icon={Users}
                description="Registered accounts"
            />
            <StatsCard
                title="Server Load"
                value={`${cpuLoad}%`}
                icon={Cpu}
                description={`RAM: ${memPercent}% Used`}
                valueColor={loadColor}
            />
            <StatsCard
                title="Network I/O"
                value={`${netRx} MB/s`}
                icon={Network}
                description="Inbound traffic"
            />
            <StatsCard
                title="Channel Health"
                value={channelCount}
                icon={Activity}
                description="Monitored channels"
            />
        </div>
    );
}

function StatsCard({ title, value, icon: Icon, description, valueColor = "text-zinc-200" }: any) {
    return (
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-6">
            <div className="flex flex-row items-center justify-between space-y-0 pb-2">
                <h3 className="tracking-tight text-sm font-medium text-zinc-400">{title}</h3>
                <Icon className="h-4 w-4 text-zinc-400" />
            </div>
            <div>
                <div className={`text-2xl font-bold ${valueColor}`}>{value}</div>
                <p className="text-xs text-zinc-500">{description}</p>
            </div>
        </div>
    );
}
