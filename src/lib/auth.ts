import { NextAuthOptions } from "next-auth";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "./db";
import bcrypt from "bcryptjs";
import { getSystemConfig } from "@/lib/config";

if (!process.env.NEXTAUTH_SECRET) {
  throw new Error(
    'NEXTAUTH_SECRET environment variable is required. ' +
    'Set it to a cryptographically random string (>=32 characters).'
  );
}

export const authOptions: NextAuthOptions = {
    adapter: PrismaAdapter(db),
    session: {
        strategy: "jwt",
    },
    pages: {
        signIn: "/login",
    },
    providers: [
        GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID || "",
            clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
        }),
        CredentialsProvider({
            name: "Start Locally",
            credentials: {
                email: { label: "Email", type: "email", placeholder: "demo@example.com" },
                password: { label: "Password", type: "password" }
            },
            async authorize(credentials) {
                if (!credentials?.email || !credentials?.password) {
                    return null;
                }

                const user = await db.user.findUnique({
                    where: {
                        email: credentials.email
                    }
                });

                // For demo purposes, if user doesn't exist, CREATE them with the provided password
                // This is strictly for the sandbox environment to make testing easy
                if (!user) {
                    const config = await getSystemConfig();
                    if (!config.registration_enabled) {
                        throw new Error("Registration is currently disabled.");
                    }

                    const hashedPassword = await bcrypt.hash(credentials.password, 10);
                    const newUser = await db.user.create({
                        data: {
                            email: credentials.email,
                            name: credentials.email.split('@')[0],
                            password: hashedPassword,
                        }
                    });
                    return newUser;
                }

                // Verify password
                const isValid = await bcrypt.compare(credentials.password, user.password || "");

                if (!isValid) {
                    return null;
                }

                return user;
            }
        })
    ],
    callbacks: {
        async session({ session, token }) {
            if (token && session.user) {
                // Add user ID to session
                // @ts-ignore
                session.user.id = token.sub;
            }
            // Include profile fields in the session user
            if (session.user?.id) {
                const user = await db.user.findUnique({
                    where: { id: session.user.id },
                    select: { profileName: true, profileAvatar: true },
                });
                if (user) {
                    // @ts-ignore
                    session.user.profileName = user.profileName;
                    // @ts-ignore
                    session.user.profileAvatar = user.profileAvatar;
                }
            }
            return session;
        },
        async jwt({ token, user }) {
            if (user) {
                token.sub = user.id;
            }
            return token;
        }
    },
    debug: process.env.NODE_ENV === "development",
    secret: process.env.NEXTAUTH_SECRET!,
};
