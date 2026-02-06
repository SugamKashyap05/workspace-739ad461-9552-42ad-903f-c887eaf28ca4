import { db } from "@/lib/db";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Search, Filter } from "lucide-react";
import UsersTable from "@/components/database/UsersTable";
import ChannelsTable from "@/components/database/ChannelsTable";

export default async function DatabasePage() {
    const users = await db.user.findMany({ take: 50, orderBy: { createdAt: "desc" } });
    const channels = await db.channelStats.findMany({ take: 50 });

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight">Database Management</h2>
                    <p className="text-zinc-500">View and manage system records.</p>
                </div>
                <div className="flex gap-2">
                    <button className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 text-zinc-300 px-4 py-2 rounded-lg hover:bg-zinc-800 transition-colors">
                        <Filter className="w-4 h-4" /> Filter
                    </button>
                    <div className="relative">
                        <Search className="absolute left-3 top-2.5 w-4 h-4 text-zinc-500" />
                        <input
                            type="text"
                            placeholder="Search records..."
                            className="bg-zinc-900 border border-zinc-800 text-zinc-300 pl-10 pr-4 py-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 w-64"
                        />
                    </div>
                </div>
            </div>

            <Tabs defaultValue="users" className="space-y-4">
                <TabsList className="bg-zinc-900 border border-zinc-800 p-1 rounded-xl inline-flex">
                    <TabsTrigger value="users" className="px-4 py-2 rounded-lg data-[state=active]:bg-zinc-800 data-[state=active]:text-white text-zinc-400">Users</TabsTrigger>
                    <TabsTrigger value="channels" className="px-4 py-2 rounded-lg data-[state=active]:bg-zinc-800 data-[state=active]:text-white text-zinc-400">Channels</TabsTrigger>
                    <TabsTrigger value="history" className="px-4 py-2 rounded-lg data-[state=active]:bg-zinc-800 data-[state=active]:text-white text-zinc-400">Watch History</TabsTrigger>
                </TabsList>

                <TabsContent value="users" className="space-y-4">
                    <UsersTable initialUsers={users} />
                </TabsContent>

                <TabsContent value="channels" className="space-y-4">
                    <ChannelsTable initialChannels={channels} />
                </TabsContent>
            </Tabs>
        </div>
    );
}
