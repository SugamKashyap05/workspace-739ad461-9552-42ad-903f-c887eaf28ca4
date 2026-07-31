import { spawn } from 'child_process';
import process from 'process';
import { startRecorderWorker } from '@/lib/recorder/worker';
import { startEpgSync } from '@/lib/epg/daemon';

const PORT = parseInt(process.env.PORT || '1919', 10);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Start integrated workers (they run on timers/intervals, non-blocking)
console.log('[Server] Starting integrated workers...');
const stopRecorder = startRecorderWorker();
const stopEpg = startEpgSync();
console.log('[Server] Workers started.');

// Spawn Next.js as a child process
const nextArgs = IS_PRODUCTION
  ? ['start', '-p', String(PORT)]
  : ['dev', '-p', String(PORT), '--webpack'];

console.log(`[Server] Starting Next.js ${IS_PRODUCTION ? 'production' : 'development'} on port ${PORT}...`);

const nextProcess = spawn('next', nextArgs, {
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    PORT: String(PORT),
  },
});

nextProcess.on('error', (err) => {
  console.error('[Server] Failed to start Next.js:', err.message);
  cleanupAndExit(1);
});

nextProcess.on('exit', (code) => {
  console.log(`[Server] Next.js exited with code ${code}`);
  cleanupAndExit(code ?? 0);
});

function cleanupAndExit(code: number = 0): never {
  console.log('[Server] Shutting down workers...');
  stopRecorder();
  stopEpg();
  console.log('[Server] Workers stopped.');
  process.exit(code);
}

process.on('SIGINT', () => {
  console.log('\n[Server] SIGINT received, shutting down...');
  cleanupAndExit(0);
});

process.on('SIGTERM', () => {
  console.log('[Server] SIGTERM received, shutting down...');
  cleanupAndExit(0);
});

// Prevent unhandled errors from silently killing the process
// without terminating the Next.js child process as well.
process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught exception:', err);
  cleanupAndExit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled rejection:', reason);
  cleanupAndExit(1);
});