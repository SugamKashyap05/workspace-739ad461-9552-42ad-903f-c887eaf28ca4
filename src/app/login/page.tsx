import { LoginForm } from '@/components/auth/LoginForm';
import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';

export default function LoginPage() {
    return (
        <div className="min-h-screen w-full flex items-center justify-center relative overflow-hidden bg-black text-white">
            {/* Dynamic Background */}
            <div className="absolute inset-0 z-0">
                <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-purple-900/40 rounded-full blur-[120px] animate-pulse" style={{ animationDuration: '8s' }} />
                <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-blue-900/30 rounded-full blur-[120px] animate-pulse" style={{ animationDuration: '10s', animationDelay: '1s' }} />
                <div className="absolute top-[40%] left-[40%] w-[30%] h-[30%] bg-pink-900/20 rounded-full blur-[100px] animate-pulse" style={{ animationDuration: '12s', animationDelay: '2s' }} />

                {/* Grid overlay for texture */}
                <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 brightness-100 contrast-150 mix-blend-overlay"></div>
            </div>

            {/* Login Content */}
            <div className="relative z-10 w-full max-w-md px-6 animate-in fade-in zoom-in-95 duration-500">
                <div className="flex flex-col items-center mb-8 space-y-2">
                    <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-lg shadow-purple-500/30 mb-2">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6 text-white"><path d="M12 2a10 10 0 1 0 10 10H12V2z" /><path d="M12 12 2.1 12" /></svg>
                    </div>
                    <h1 className="text-2xl font-bold tracking-tight text-white drop-shadow-md">Flux Stream</h1>
                    <p className="text-zinc-400 text-sm">Next Gen IPTV Experience</p>
                </div>

                <Suspense fallback={
                    <div className="flex items-center justify-center h-64 w-full bg-white/5 backdrop-blur-md rounded-xl border border-white/10">
                        <Loader2 className="h-8 w-8 animate-spin text-purple-500" />
                    </div>
                }>
                    <LoginForm />
                </Suspense>
            </div>
        </div>
    );
}
