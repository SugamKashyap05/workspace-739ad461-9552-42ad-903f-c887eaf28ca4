import { NextResponse } from "next/server";
import si from "systeminformation";

export async function GET() {
    try {
        const [cpu, mem, network, os] = await Promise.all([
            si.currentLoad(),
            si.mem(),
            si.networkStats(),
            si.osInfo(),
        ]);

        // Network stats are an array (interfaces), we take the first active one or sum them up
        // For simplicity, let's just sum rx_sec and tx_sec across all interfaces
        const totalRx = network.reduce((acc, iface) => acc + (iface.rx_sec || 0), 0);
        const totalTx = network.reduce((acc, iface) => acc + (iface.tx_sec || 0), 0);

        return NextResponse.json({
            cpu: {
                load: cpu.currentLoad,
                cores: cpu.cpus.length,
            },
            memory: {
                total: mem.total,
                used: mem.used,
                active: mem.active,
                percent: (mem.used / mem.total) * 100,
            },
            network: {
                rx_sec: totalRx, // Bytes per second
                tx_sec: totalTx,
            },
            uptime: si.time().uptime,
            platform: os.platform,
        });
    } catch (error) {
        console.error("Error fetching system metrics:", error);
        return NextResponse.json(
            { error: "Failed to fetch metrics" },
            { status: 500 }
        );
    }
}
