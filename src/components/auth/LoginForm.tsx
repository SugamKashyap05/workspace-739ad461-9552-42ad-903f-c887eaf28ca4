'use client';

import * as React from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { useState } from 'react';
import { Loader2, Mail, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

export function LoginForm() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const rawCallback = searchParams.get('callbackUrl') || '/';

    // Validate callbackUrl is a same-origin relative path to prevent open redirects.
    const callbackUrl = rawCallback.startsWith('/') && !rawCallback.includes('://')
        ? rawCallback
        : '/';

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState(''); // Demo password field
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleCredentialsLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email || !password) return;

        setLoading(true);
        setError(null);

        try {
            const result = await signIn('credentials', {
                email,
                password,
                redirect: false,
                callbackUrl,
            });

            if (result?.error) {
                setError('Invalid credentials. Please try again.');
                setLoading(false);
            } else {
                router.push(callbackUrl);
            }
        } catch (err) {
            setError('An unusual error occurred. Please try again.');
            setLoading(false);
        }
    };

    const handleGoogleLogin = () => {
        setLoading(true);
        signIn('google', { callbackUrl });
    };

    return (
        <Card className="w-full max-w-md border-0 bg-black/40 backdrop-blur-xl shadow-2xl text-white overflow-hidden ring-1 ring-white/10">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500" />

            <CardHeader className="space-y-1 text-center pb-2 pt-8">
                <CardTitle className="text-3xl font-bold tracking-tight bg-gradient-to-br from-white to-white/60 bg-clip-text text-transparent">
                    Welcome Back
                </CardTitle>
                <CardDescription className="text-zinc-400">
                    Sign in to access your personalized dashboard
                </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 pt-6">
                {/* Google Sign In */}
                <Button
                    variant="outline"
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleLogin}
                    className="w-full bg-white/5 border-white/10 hover:bg-white/10 hover:text-white transition-all h-11 relative overflow-hidden group"
                >
                    <div className="absolute inset-0 w-0 bg-white/5 transition-all duration-[250ms] ease-out group-hover:w-full opacity-0 group-hover:opacity-100" />
                    {loading ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                        <svg className="mr-2 h-4 w-4" aria-hidden="true" focusable="false" data-prefix="fab" data-icon="google" role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 512">
                            <path fill="currentColor" d="M488 261.8C488 403.3 391.1 504 248 504 110.8 504 0 393.2 0 256S110.8 8 248 8c66.8 0 123 24.5 166.3 64.9l-67.5 64.9C258.5 52.6 94.3 116.6 94.3 256c0 86.5 69.1 156.6 153.7 156.6 98.2 0 135-70.4 140.8-106.9H248v-85.3h236.1c2.3 12.7 3.9 24.9 3.9 41.4z"></path>
                        </svg>
                    )}
                    Continue with Google
                </Button>

                <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                        <span className="w-full border-t border-white/10" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-black/40 px-2 text-zinc-500">Or continue with</span>
                    </div>
                </div>

                {/* Credentials Form */}
                <form onSubmit={handleCredentialsLogin} className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="email" className="text-zinc-300">Email</Label>
                        <div className="relative group">
                            <Mail className="absolute left-3 top-3 h-4 w-4 text-zinc-500 group-focus-within:text-blue-400 transition-colors" />
                            <Input
                                id="email"
                                type="email"
                                placeholder="demo@example.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                disabled={loading}
                                className="pl-10 bg-white/5 border-white/10 text-white placeholder:text-zinc-600 focus-visible:ring-blue-500/50 focus-visible:border-blue-500 transition-all h-11"
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="password" className="text-zinc-300">Password</Label>
                        <div className="relative group">
                            <Lock className="absolute left-3 top-3 h-4 w-4 text-zinc-500 group-focus-within:text-purple-400 transition-colors" />
                            <Input
                                id="password"
                                type="password"
                                placeholder="••••••••"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                disabled={loading}
                                className="pl-10 bg-white/5 border-white/10 text-white placeholder:text-zinc-600 focus-visible:ring-purple-500/50 focus-visible:border-purple-500 transition-all h-11"
                            />
                        </div>
                    </div>

                    {error && (
                        <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
                            <AlertCircle className="h-4 w-4" />
                            {error}
                        </div>
                    )}

                    <Button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white border-0 shadow-lg shadow-blue-500/20 transition-all h-11"
                    >
                        {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                        Sign In with Email
                    </Button>
                </form>
            </CardContent>

            <CardFooter className="justify-center pb-6">
                <p className="text-xs text-zinc-500 text-center">
                    By clicking continue, you agree to our <span className="underline cursor-pointer hover:text-zinc-300">Terms of Service</span> and <span className="underline cursor-pointer hover:text-zinc-300">Privacy Policy</span>.
                </p>
            </CardFooter>
        </Card>
    );
}
