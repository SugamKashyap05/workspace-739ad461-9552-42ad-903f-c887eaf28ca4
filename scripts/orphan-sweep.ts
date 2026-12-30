import { sweepOrphanSegments } from '../src/lib/recorder/orphan-sweep';
import { db } from '../src/lib/db';

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const result = await sweepOrphanSegments({ dryRun: !apply });

  console.log(JSON.stringify(result, null, 2));
  console.log(
    `\n${apply ? 'Deleted' : 'Would delete'} ${result.deleted} file(s); ` +
      `freed ${(result.releasedBytes / 1024 / 1024).toFixed(1)} MB.`,
  );

  if (result.failures > 0) process.exitCode = 1;
  await db.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await db.$disconnect();
  process.exit(1);
});