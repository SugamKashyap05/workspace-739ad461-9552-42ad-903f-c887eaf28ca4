"use client";

import { useState } from "react";
import { MoreHorizontal, RotateCcw, Trash } from "lucide-react";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";

interface ChannelStats {
    id: string;
    channelId: string;
    channelName: string;
    viewCount: number;
    reliabilityScore: number;
}

export default function ChannelsTable({ initialChannels }: { initialChannels: ChannelStats[] }) {
    const [channels, setChannels] = useState(initialChannels);
    const router = useRouter();
    const [loading, setLoading] = useState<string | null>(null);

    const handleDelete = async (id: string) => {
        if (!confirm("Are you sure you want to delete stats for this channel?")) return;
        setLoading(id);
        try {
            const res = await fetch(`/api/channels?id=${id}`, { method: "DELETE" });
            if (res.ok) {
                setChannels(channels.filter((c) => c.id !== id));
                router.refresh();
            }
        } catch (error) {
            console.error("Failed to delete", error);
        } finally {
            setLoading(null);
        }
    };

    const handleResetScore = async (channel: ChannelStats) => {
        setLoading(channel.id);
        try {
            const res = await fetch("/api/channels", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: channel.id, reliabilityScore: 100 }),
            });
            if (res.ok) {
                // Optimistic update
                setChannels(channels.map(c => c.id === channel.id ? { ...c, reliabilityScore: 100 } : c));
                router.refresh();
            }
        } catch (error) {
            console.error("Failed to update", error);
        } finally {
            setLoading(null);
        }
    };

    return (
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 overflow-hidden">
            <table className="w-full text-left text-sm">
                <thead className="bg-zinc-900/50 text-zinc-400">
                    <tr>
                        <th className="px-6 py-4 font-medium">Channel Name</th>
                        <th className="px-6 py-4 font-medium">Views</th>
                        <th className="px-6 py-4 font-medium">Reliability</th>
                        <th className="px-6 py-4 font-medium text-right">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                    {channels.map((channel) => (
                        <tr key={channel.id} className="hover:bg-zinc-900/30 transition-colors group">
                            <td className="px-6 py-4 font-medium text-zinc-200">{channel.channelName}</td>
                            <td className="px-6 py-4 text-zinc-400">{channel.viewCount}</td>
                            <td className="px-6 py-4">
                                <span className={`px-2 py-1 rounded text-xs font-medium ${channel.reliabilityScore > 90 ? 'bg-green-500/10 text-green-400' :
                                    channel.reliabilityScore > 70 ? 'bg-yellow-500/10 text-yellow-400' :
                                        'bg-red-500/10 text-red-400'
                                    }`}>
                                    {channel.reliabilityScore}%
                                </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity" disabled={loading === channel.id}>
                                            <span className="sr-only">Open menu</span>
                                            <MoreHorizontal className="h-4 w-4 text-zinc-400" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuItem onClick={() => handleResetScore(channel)}>
                                            <RotateCcw className="mr-2 h-4 w-4" /> Reset Reliability
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            className="text-red-500 hover:text-red-400 focus:text-red-400"
                                            onClick={() => handleDelete(channel.id)}
                                        >
                                            <Trash className="mr-2 h-4 w-4" /> Delete Stats
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
