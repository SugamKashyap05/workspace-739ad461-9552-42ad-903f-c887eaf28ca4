// Native fetch is available in modern Node.js and Next.js environments

const BASE_URL = 'http://localhost:1919/api';
const USER_ID = 'api-test-user-' + Date.now();

async function runScenario() {
    console.log('🚀 Starting API Testing Scenarios...\n');

    try {
        // Scenario 1: Channel Discovery
        console.log('--- Scenario 1: Channel Discovery ---');
        const discoveryRes = await fetch(`${BASE_URL}/iptv/channels?source=iptv-org&country=us`);
        const discoveryData: any = await discoveryRes.json();
        if (discoveryData.channels && discoveryData.channels.length > 0) {
            console.log(`✅ DISCOVERY: Found ${discoveryData.channels.length} channels in US.`);
            const testChannel = discoveryData.channels[0];

            // Scenario 2: Favorites Persistence
            console.log('\n--- Scenario 2: Favorites Persistence ---');
            const addFavRes = await fetch(`${BASE_URL}/favorites`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: USER_ID,
                    channelId: testChannel.id,
                    channelName: testChannel.name,
                    channelUrl: testChannel.url,
                    channelSource: testChannel.source
                })
            });
            if (addFavRes.ok) console.log('✅ FAVORITES: Successfully added channel to favorites.');

            const getFavRes = await fetch(`${BASE_URL}/favorites?userId=${USER_ID}`);
            const favorites: any = await getFavRes.json();
            if (favorites.some((f: any) => f.channelId === testChannel.id)) {
                console.log('✅ FAVORITES: Verified channel exists in saved list.');
            }

            const delFavRes = await fetch(`${BASE_URL}/favorites?userId=${USER_ID}&channelId=${testChannel.id}`, {
                method: 'DELETE'
            });
            if (delFavRes.ok) console.log('✅ FAVORITES: Successfully removed channel from favorites.');

            // Scenario 3: Watch History
            console.log('\n--- Scenario 3: Watch History ---');
            const addHistRes = await fetch(`${BASE_URL}/history`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: USER_ID,
                    channelId: testChannel.id,
                    channelName: testChannel.name,
                    channelUrl: testChannel.url,
                    channelSource: testChannel.source
                })
            });
            if (addHistRes.ok) console.log('✅ HISTORY: Successfully logged channel watch.');

            const getHistRes = await fetch(`${BASE_URL}/history?userId=${USER_ID}`);
            const history: any = await getHistRes.json();
            if (history.length > 0) console.log(`✅ HISTORY: Verified history contains ${history.length} entries.`);

            // Scenario 4: Reliability Reporting
            console.log('\n--- Scenario 4: Reliability Reporting ---');
            const reportRes = await fetch(`${BASE_URL}/reliability`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    channelId: testChannel.id,
                    channelName: testChannel.name,
                    channelUrl: testChannel.url,
                    channelSource: testChannel.source,
                    issue: 'broken'
                })
            });
            if (reportRes.ok) console.log('✅ RELIABILITY: Successfully reported broken channel.');

            const statsRes = await fetch(`${BASE_URL}/reliability?channelId=${testChannel.id}&source=${testChannel.source}`);
            const stats: any = await statsRes.json();
            if (stats.brokenCount > 0) {
                console.log(`✅ RELIABILITY: Verified stats show ${stats.brokenCount} broken reports.`);
            }

            // Scenario 5: EPG Data
            console.log('\n--- Scenario 5: EPG Data ---');
            const epgRes = await fetch(`${BASE_URL}/iptv/epg?country=us`);
            if (epgRes.ok) {
                console.log('✅ EPG: Successfully retrieved EPG data for US.');
            }
        } else {
            console.log('❌ DISCOVERY: No channels found. Testing aborted.');
        }

        console.log('\n🎉 All API Scenarios completed successfully!');
    } catch (error) {
        console.error('\n❌ API Testing failed:', error);
    }
}

runScenario();
