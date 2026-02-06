import { Wrench, Clock, AlertTriangle } from "lucide-react";

export function MaintenanceScreen() {
    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-4 text-center font-sans text-zinc-100">
            <div className="relative mb-8">
                <div className="absolute -inset-4 rounded-full bg-yellow-500/20 blur-xl animate-pulse" />
                <div className="relative rounded-full bg-zinc-900 p-6 ring-1 ring-zinc-800 shadow-2xl">
                    <Wrench className="h-16 w-16 text-yellow-500" />
                </div>
            </div>

            <h1 className="mb-4 text-4xl font-bold tracking-tight sm:text-5xl">
                Under Maintenance
            </h1>

            <p className="max-w-md text-lg text-zinc-400">
                We're currently updating the system to bring you a better experience.
                The application is temporarily paused.
            </p>

            <div className="mt-8 flex items-center gap-2 rounded-full bg-zinc-900/50 px-4 py-2 text-sm text-zinc-500 ring-1 ring-zinc-800">
                <Clock className="h-4 w-4" />
                <span>Estimated return: Shortly</span>
            </div>
        </div>
    );
}
