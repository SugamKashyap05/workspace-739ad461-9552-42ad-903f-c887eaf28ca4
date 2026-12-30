import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { email, password } = body;

        if (!email || !password) {
            return NextResponse.json({ error: "Missing fields" }, { status: 400 });
        }

        // Use raw query to guarantee we get the 'role' field even if Prisma Client is stale
        const users: any[] = await db.$queryRawUnsafe(
            `SELECT * FROM User WHERE email = ? LIMIT 1`,
            email
        );

        const user = users[0];

        if (!user) {
            return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
        }

        if (user.role !== "ADMIN") {
            return NextResponse.json({ error: "Access denied. Admins only." }, { status: 403 });
        }

        const isValid = await bcrypt.compare(password, user.password || "");
        if (!isValid) {
            return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
        }

        (await cookies()).set("admin_session", user.id, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            maxAge: 60 * 60 * 24, // 1 day
            path: "/",
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Login Error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
