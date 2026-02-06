"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Save, Power, UserPlus, MonitorPlay } from "lucide-react";

export default function SettingsPage() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [config, setConfig] = useState<Record<string, string>>({});

    useEffect(() => {
        fetchConfig();
    }, []);

    const fetchConfig = async () => {
        try {
            const res = await fetch("/api/system/config");
            if (res.ok) {
                const data = await res.json();
                setConfig(data);
            }
        } catch (error) {
            console.error("Failed to load settings", error);
        } finally {
            setLoading(false);
        }
    };

    const updateConfig = async (key: string, value: string) => {
        setSaving(true);
        // Optimistic update
        setConfig((prev) => ({ ...prev, [key]: value }));

        try {
            const res = await fetch("/api/system/config", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ key, value }),
            });

            if (!res.ok) throw new Error("Update failed");
        } catch (error) {
            console.error("Save failed", error);
            // Revert on failure (could retrieve old value, but simple reload for now)
            fetchConfig();
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex h-96 items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-zinc-500" />
            </div>
        );
    }

    return (
        <div className="space-y-8">
            <div>
                <h2 className="text-3xl font-bold tracking-tight">System Settings</h2>
                <p className="text-zinc-400">Manage global application configuration.</p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
                {/* Maintenance Mode Card */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-6">
                    <div className="flex items-center justify-between">
                        <div className="space-y-1">
                            <h3 className="flex items-center gap-2 font-medium">
                                <Power className="h-4 w-4 text-red-500" /> Maintenance Mode
                            </h3>
                            <p className="text-sm text-zinc-500">
                                Block non-admin users from accessing the site.
                            </p>
                        </div>
                        <button
                            // Using a simple button as a toggle for now, can replace with Switch component if available
                            onClick={() => updateConfig("maintenance_mode", config["maintenance_mode"] === "true" ? "false" : "true")}
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${config["maintenance_mode"] === "true" ? "bg-red-600" : "bg-zinc-700"}`}
                        >
                            <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${config["maintenance_mode"] === "true" ? "translate-x-6" : "translate-x-1"}`}
                            />
                        </button>
                    </div>
                </div>

                {/* User Registration Card */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-6">
                    <div className="flex items-center justify-between">
                        <div className="space-y-1">
                            <h3 className="flex items-center gap-2 font-medium">
                                <UserPlus className="h-4 w-4 text-blue-500" /> User Registration
                            </h3>
                            <p className="text-sm text-zinc-500">
                                Allow new users to sign up.
                            </p>
                        </div>
                        <button
                            onClick={() => updateConfig("registration_enabled", config["registration_enabled"] === "false" ? "true" : "false")}
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${config["registration_enabled"] !== "false" ? "bg-blue-600" : "bg-zinc-700"}`}
                        >
                            <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${config["registration_enabled"] !== "false" ? "translate-x-6" : "translate-x-1"}`}
                            />
                        </button>
                    </div>
                </div>

                {/* Stream Quality Card */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-6">
                    <div className="space-y-4">
                        <div className="space-y-1">
                            <h3 className="flex items-center gap-2 font-medium">
                                <MonitorPlay className="h-4 w-4 text-green-500" /> Default Quality
                            </h3>
                            <p className="text-sm text-zinc-500">
                                Set the initial stream quality for new sessions.
                            </p>
                        </div>
                        <div className="flex gap-2">
                            {["720p", "1080p", "4K"].map((quality) => (
                                <Button
                                    key={quality}
                                    variant={config["default_stream_quality"] === quality ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => updateConfig("default_stream_quality", quality)}
                                    className={config["default_stream_quality"] === quality ? "bg-green-600 hover:bg-green-700" : ""}
                                >
                                    {quality}
                                </Button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* API Key (Example) */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-6">
                    <div className="space-y-4">
                        <h3 className="font-medium">System API Key</h3>
                        <div className="flex gap-2">
                            <Input
                                readOnly
                                value={config["system_api_key"] || "No key generated"}
                                className="bg-zinc-900 border-zinc-700 font-mono text-xs"
                                type="password"
                            />
                            <Button
                                variant="outline"
                                onClick={() => updateConfig("system_api_key", `sk_${Math.random().toString(36).substring(2)}`)}
                            >
                                Generate
                            </Button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
