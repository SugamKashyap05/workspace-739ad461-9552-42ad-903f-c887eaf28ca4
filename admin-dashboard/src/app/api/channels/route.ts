import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function DELETE(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const channelId = searchParams.get("id");

        if (!channelId) {
            return NextResponse.json({ error: "Channel ID is required" }, { status: 400 });
        }

        // Instead of deleting the channel metadata (which comes from M3U), we usually delete the stats
        // or we could implement a "soft delete" / "ban" if the schema supported it.
        // For now, let's delete the stats entry which 'resets' it in the dashboard.
        await db.channelStats.delete({
            where: { id: channelId },
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error deleting channel stats:", error);
        return NextResponse.json({ error: "Failed to delete channel stats" }, { status: 500 });
    }
}

export async function PATCH(req: Request) {
    try {
        const body = await req.json();
        const { id, reliabilityScore } = body;

        if (!id) {
            return NextResponse.json({ error: "Channel ID is required" }, { status: 400 });
        }

        const updatedChannel = await db.channelStats.update({
            where: { id },
            data: { reliabilityScore },
        });

        return NextResponse.json(updatedChannel);
    } catch (error) {
        console.error("Error updating channel:", error);
        return NextResponse.json({ error: "Failed to update channel" }, { status: 500 });
    }
}
