import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function DELETE(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const userId = searchParams.get("id");
        const session = await getServerSession(authOptions);

        if (!userId) {
            return NextResponse.json({ error: "User ID is required" }, { status: 400 });
        }

        await db.user.delete({
            where: { id: userId },
        });

        console.log(`[ADMIN-ACTION] Admin ${session?.user?.email || 'unknown'} deleted user ${userId}`);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error deleting user:", error);
        return NextResponse.json({ error: "Failed to delete user" }, { status: 500 });
    }
}

export async function PATCH(req: Request) {
    try {
        const body = await req.json();
        const { id, role } = body;
        const session = await getServerSession(authOptions);

        if (!session || !session.user || session.user.role !== "ADMIN") { // Basic admin check
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        if (!id) {
            return NextResponse.json({ error: "User ID is required" }, { status: 400 });
        }
        if (!role) {
            return NextResponse.json({ error: "Role is required" }, { status: 400 });
        }

        const user = await db.user.update({
            where: { id: id }, // Use 'id' from body as userId
            data: { role: role }
        });

        console.log(`[ADMIN-ACTION] Admin ${session.user.email} updated user ${user.email} role to ${role}`);
        return NextResponse.json(user);
    } catch (error) {
        console.error("Error updating user:", error);
        return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
    }
}
