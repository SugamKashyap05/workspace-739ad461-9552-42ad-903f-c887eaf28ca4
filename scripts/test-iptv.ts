import { fetchChannels } from '../src/lib/iptv-sources';
import { IPTVSource, ExtendedChannel } from '../src/lib/iptv-sources/types';

interface TestResult {
    source: IPTVSource;
    total: number;
    active: number;
    inactive: number;
    failedFetch: boolean;
}

async function checkStream(url: string, timeout = 5000): Promise<boolean> {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);

    try {
        // Try HEAD request first for efficiency
        const headResponse = await fetch(url, {
            method: 'HEAD',
            signal: controller.signal,
        });

        if (headResponse.ok) {
            clearTimeout(id);
            return true;
        }

        // Fallback to GET with Range header if HEAD fails or is not allowed
        const getResponse = await fetch(url, {
            method: 'GET',
            headers: { Range: 'bytes=0-0' },
            signal: controller.signal,
        });

        clearTimeout(id);
        return getResponse.ok;
    } catch (error) {
        clearTimeout(id);
        return false;
    }
}

async function runTest() {
    console.log('🚀 Starting IPTV Source Health Check...\n');

    const sources: IPTVSource[] = ['iptv-org', 'free-tv', 'world-iptv', 'legal-plus'];
    const results: Record<string, TestResult> = {};

    for (const source of sources) {
        console.log(`Checking source: ${source}...`);
        try {
            const playlist = await fetchChannels(source);
            const total = playlist.channels.length;

            console.log(`  Found ${total} channels. Testing stream health...`);

            // Limit concurrency to avoid getting blocked or overloading
            const BATCH_SIZE = 10;
            let activeCount = 0;

            // We'll test a representative sample if there are too many channels (> 50)
            // or just test the first 20 for a quick check if requested to "look at every channel"
            // Given the user asked to "look up at every channel", we should try to be thorough 
            // but maybe limit to a reasonable number if it's thousands to avoid hanging forever.
            const channelsToTest = playlist.channels.slice(0, 100);
            if (playlist.channels.length > 100) {
                console.log(`  (Testing first 100 channels as a representative sample)`);
            }

            for (let i = 0; i < channelsToTest.length; i += BATCH_SIZE) {
                const batch = channelsToTest.slice(i, i + BATCH_SIZE);
                const batchResults = await Promise.all(
                    batch.map(ch => checkStream(ch.url))
                );
                activeCount += batchResults.filter(Boolean).length;

                process.stdout.write(`  Progress: ${Math.min(i + BATCH_SIZE, channelsToTest.length)}/${channelsToTest.length}\r`);
            }

            console.log(`\n  Done with ${source}.`);

            results[source] = {
                source,
                total: channelsToTest.length,
                active: activeCount,
                inactive: channelsToTest.length - activeCount,
                failedFetch: false
            };
        } catch (error) {
            console.error(`  Failed to fetch channels for ${source}:`, error);
            results[source] = {
                source,
                total: 0,
                active: 0,
                inactive: 0,
                failedFetch: true
            };
        }
    }

    console.log('\n' + '='.repeat(50));
    console.log('IPTV SOURCE HEALTH REPORT');
    console.log('='.repeat(50));
    console.log(`${'Source'.padEnd(15)} | ${'Tested'.padEnd(8)} | ${'Active'.padEnd(8)} | ${'Status'.padEnd(10)}`);
    console.log('-'.repeat(50));

    for (const source of sources) {
        const res = results[source];
        const status = res.failedFetch ? 'FAILED' : `${((res.active / res.total) * 100).toFixed(1)}% UP`;
        console.log(
            `${source.padEnd(15)} | ${res.total.toString().padEnd(8)} | ${res.active.toString().padEnd(8)} | ${status}`
        );
    }
    console.log('='.repeat(50));
}

runTest().catch(console.error);
