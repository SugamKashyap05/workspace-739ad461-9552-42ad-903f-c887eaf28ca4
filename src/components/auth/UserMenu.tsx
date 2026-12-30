"use client";

import { useSession, signIn, signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { LogIn, LogOut, User, Tv2, Bell } from "lucide-react";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { useEffect, useState } from "react";

export function UserMenu() {
    const { data: session, status } = useSession();
    const [upcomingCount, setUpcomingCount] = useState(0);

    useEffect(() => {
        if (!session?.user) return;

        async function fetchReminders() {
            try {
                const res = await fetch('/api/reminders');
                if (res.ok) {
                    const data = await res.json();
                    const upcoming = data.filter((r: any) => !r.notifiedAt);
                    setUpcomingCount(upcoming.length);
                }
            } catch (e) {
                console.error('Error fetching reminders for badge:', e);
            }
        }

        fetchReminders();
        const interval = setInterval(fetchReminders, 60000);
        return () => clearInterval(interval);
    }, [session]);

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
                    {upcomingCount > 0 && (
                        <Badge
                            variant="destructive"
                            className="absolute -top-1 -right-1 h-4 w-4 p-0 flex items-center justify-center text-[10px]"
                        >
                            {upcomingCount > 9 ? '9+' : upcomingCount}
                        </Badge>
                    )}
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
                <DropdownMenuItem asChild>
                    <Link href="/dvr">
                        <Tv2 className="mr-2 h-4 w-4" />
                        DVR
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link href="/series-recordings">
                        <Tv2 className="mr-2 h-4 w-4" />
                        Series Recordings
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link href="/reminders" className="flex items-center justify-between">
                        <span className="flex items-center">
                            <Bell className="mr-2 h-4 w-4" />
                            Reminders
                        </span>
                        {upcomingCount > 0 && (
                            <Badge variant="secondary" className="text-xs">
                                {upcomingCount}
                            </Badge>
                        )}
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => signOut()}>
                    <LogOut className="mr-2 h-4 w-4" />
                    Log out
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
