"use client";

import { useState, useEffect } from "react";
import { Activity, Cpu, Globe } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip as RechartsTooltip, ResponsiveContainer, CartesianGrid } from "recharts";

function createInitialHistory() {
    return Array.from({ length: 20 }, (_, i) => ({
        time: new Date(Date.now() - (20 - i) * 2000).toLocaleTimeString([], {
            hour12: false,
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
        }),
        cpu: 0,
        mem: 0,
    }));
}

export default function HealthPage() {
    const [history, setHistory] = useState<any[]>(() => createInitialHistory());
    const [current, setCurrent] = useState<any>(null);

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const res = await fetch("/api/system/metrics");
                if (!res.ok) return;
                const data = await res.json();
                setCurrent(data);

                setHistory(prev => {
                    const now = new Date();
                    const timeStr = now.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

                    const newPoint = {
                        time: timeStr,
                        cpu: Math.round(data.cpu.load),
                        mem: Math.round(data.memory.percent)
                    };

                    const newHistory = [...prev.slice(1), newPoint];
                    return newHistory;
                });
            } catch (error) {
                console.error("Poll failed", error);
            }
        };

        // Poll every 2s
        const interval = setInterval(fetchStats, 2000);
        fetchStats();
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight">System Health</h2>
                    <p className="text-zinc-500">Real-time server performance.</p>
                </div>
                <div className="flex gap-4 items-center">
                    <span className="flex items-center gap-2 text-sm text-green-400 font-mono bg-green-400/10 px-3 py-1 rounded-full border border-green-400/20">
                        <Activity className="w-4 h-4" /> System Online
                    </span>
                    <span className="text-xs text-zinc-600 font-mono">
                        Uptime: {current ? (current.uptime / 3600).toFixed(1) : "-"}h
                    </span>
                </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <HealthCard title="CPU Load" value={current ? `${Math.round(current.cpu.load)}%` : "..."} icon={Cpu} color={
                    current?.cpu?.load > 80 ? "text-red-400" : "text-blue-400"
                } />
                <HealthCard title="Memory Usage" value={current ? `${Math.round(current.memory.percent)}%` : "..."} icon={Activity} color="text-purple-400" />
                <HealthCard title="Network Inlet" value={current ? `${(current.network.rx_sec / 1024 / 1024).toFixed(2)} MB/s` : "..."} icon={Globe} color="text-green-400" />
                <HealthCard title="Network Outlet" value={current ? `${(current.network.tx_sec / 1024 / 1024).toFixed(2)} MB/s` : "..."} icon={Globe} color="text-yellow-400" />
            </div>

            <div className="grid gap-6 md:grid-cols-3">
                {/* Main Chart */}
                <div className="col-span-3 bg-zinc-950/50 border border-zinc-800 rounded-xl p-6 shadow-xl">
                    <div className="flex items-center justify-between mb-6">
                        <h3 className="font-semibold text-lg">System Load (Real-time)</h3>
                        <div className="flex gap-4 text-xs font-medium">
                            <span className="flex items-center gap-1 text-blue-400"><span className="w-2 h-2 rounded-full bg-blue-400"></span> CPU (%)</span>
                            <span className="flex items-center gap-1 text-purple-400"><span className="w-2 h-2 rounded-full bg-purple-400"></span> RAM (%)</span>
                        </div>
                    </div>
                    <div className="h-[300px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={history}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                                <XAxis dataKey="time" stroke="#666" fontSize={12} tickLine={false} />
                                <YAxis yAxisId="left" stroke="#666" fontSize={12} tickLine={false} domain={[0, 100]} />
                                <RechartsTooltip
                                    contentStyle={{ backgroundColor: '#09090b', borderColor: '#27272a', borderRadius: '8px' }}
                                    itemStyle={{ fontSize: '12px' }}
                                />
                                <Line yAxisId="left" type="monotone" dataKey="cpu" stroke="#60a5fa" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
                                <Line yAxisId="left" type="monotone" dataKey="mem" stroke="#c084fc" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>
        </div>
    );
}

function HealthCard({ title, value, icon: Icon, color }: any) {
    return (
        <div className="bg-zinc-950/50 border border-zinc-800 rounded-xl p-6 flex flex-col justify-between">
            <div className="flex justify-between items-start mb-2">
                <span className="text-zinc-400 text-sm font-medium">{title}</span>
                <Icon className={`w-5 h-5 ${color}`} />
            </div>
            <div className="text-2xl font-bold text-zinc-200">{value}</div>
        </div>
    );
}
