import { db } from "@/lib/db";
import SystemMonitor from "@/components/dashboard/SystemMonitor";

async function getStats() {
  const userCount = await db.user.count();
  const channelCount = await db.channelStats.count();
  return { userCount, channelCount };
}

async function getRecentUsers() {
  return await db.user.findMany({
    take: 5,
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, createdAt: true },
  });
}

export default async function DashboardPage() {
  const stats = await getStats();
  const recentUsers = await getRecentUsers();

  return (
    <div className="space-y-8">
      <h2 className="text-3xl font-bold tracking-tight">Overview</h2>

      <SystemMonitor userCount={stats.userCount} channelCount={stats.channelCount} />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <div className="col-span-4 rounded-xl border border-zinc-800 bg-zinc-950/50 p-6">
          <h3 className="text-lg font-medium mb-4">Video Stream Health</h3>
          <div className="h-[300px] flex items-center justify-center border border-dashed border-zinc-800 rounded-lg text-zinc-500">
            [Realtime Graph Placeholder]
          </div>
        </div>

        <div className="col-span-3 rounded-xl border border-zinc-800 bg-zinc-950/50 p-6">
          <h3 className="text-lg font-medium mb-4">Recent Signups</h3>
          <div className="space-y-4">
            {recentUsers.length === 0 ? (
              <p className="text-sm text-zinc-500">No users found.</p>
            ) : (
              recentUsers.map((user) => (
                <div key={user.id} className="flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{user.name || "Anonymous"}</span>
                    <span className="text-xs text-zinc-500">{user.email}</span>
                  </div>
                  <span className="text-xs text-zinc-500">
                    {new Date(user.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
