import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "@/lib/logger"; // Initialize Logger
import { Toaster } from "@/components/ui/toaster";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/components/providers/AuthProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false, // Better for app-like feel
};

export const metadata: Metadata = {
  title: "IPTV Streamer - Live TV",
  description: "Advanced IPTV streaming platform with live TV, favorites, and history.",
  keywords: ["IPTV", "Streamer", "Live TV", "Next.js", "React"],
  authors: [{ name: "Admin" }],
  icons: {
    icon: "/favicon.ico", // Standard favicon location, user can replace this file
  },
  openGraph: {
    title: "IPTV Streamer",
    description: "Watch Live TV anywhere.",
    type: "website",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "IPTV Streamer",
  },
};


import { getSystemConfig } from "@/lib/config";
import { MaintenanceScreen } from "@/components/maintenance/MaintenanceScreen";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const config = await getSystemConfig();

  if (config.maintenance_mode) {
    return (
      <html lang="en">
        <body>
          <MaintenanceScreen />
        </body>
      </html>
    );
  }

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <AuthProvider>
            {children}
            <Toaster />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
