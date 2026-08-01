"use client";

import { useSession, signIn, signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { LogIn, LogOut, User } from "lucide-react";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Link from "next/link";

export function UserMenu() {
    const { data: session, status } = useSession();

    if (status === "loading") {
        return <Button variant="ghost" disabled>Loading...</Button>;
    }

    if (!session) {
        return (
            <Button onClick={() => signIn()} variant="default" size="sm" className="gap-2">
                <LogIn className="h-4 w-4" />
                Sign In
            </Button>
        );
    }

    const displayName =
        (session.user as { profileName?: string | null; profileAvatar?: string | null }).profileName ||
        session.user?.name ||
        session.user?.email ||
        "User";
    const avatarEmoji = (session.user as { profileAvatar?: string | null }).profileAvatar || "";
    const userImage = session.user?.image;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-8 w-8 rounded-full">
                    <Avatar className="h-8 w-8">
                        {userImage ? <AvatarImage src={userImage} alt={displayName} /> : null}
                        <AvatarFallback>
                            {avatarEmoji || displayName[0]?.toUpperCase() || <User className="h-4 w-4" />}
                        </AvatarFallback>
                    </Avatar>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56" align="end" forceMount>
                <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                        <p className="text-sm font-medium leading-none">{displayName}</p>
                        <p className="text-xs leading-none text-muted-foreground">
                            {session.user?.email}
                        </p>
                    </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                    <Link href="/profiles">
                        <User className="mr-2 h-4 w-4" />
                        Profile
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => signOut()}>
                    <LogOut className="mr-2 h-4 w-4" />
                    Log out
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
