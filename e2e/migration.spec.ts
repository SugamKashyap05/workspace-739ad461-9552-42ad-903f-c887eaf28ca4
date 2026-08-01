import { test, expect } from '@playwright/test';
import { execSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

test.describe('Prisma Migrations', () => {
  const migrationDir = join(process.cwd(), 'prisma', 'migrations');

  test('should have migration directory with initial migration file', () => {
    expect(existsSync(migrationDir)).toBeTruthy();

    const migrationSubdirs = execSync(
      `ls -d ${migrationDir}/*/ 2>/dev/null || true`,
      { encoding: 'utf-8' },
    ).trim();

    const hasInitMigration = migrationSubdirs.includes('001_init_schema');
    expect(hasInitMigration).toBeTruthy();
  });

  test('should have migration.sql file in initial migration', () => {
    const migrationSqlPath = join(
      migrationDir,
      '20260801000000_init_schema',
      'migration.sql',
    );
    expect(existsSync(migrationSqlPath)).toBeTruthy();

    const content = execSync(`cat "${migrationSqlPath}"`, { encoding: 'utf-8' });
    expect(content).toContain('CREATE TABLE');
  });

  test('prisma migrate deploy should apply cleanly from migration files', async () => {
    const testDbPath = join(process.cwd(), 'db', 'test_migration.db');

    // Clean up test DB if it exists from a previous run
    try {
      execSync(`rm -f "${testDbPath}"`);
    } catch {
      // ignore
    }

    // Create a fresh empty SQLite database
    execSync(`touch "${testDbPath}"`);

    // Run prisma migrate deploy against the test database
    const deployCommand = `npx prisma migrate deploy --schema=prisma/schema.prisma`;
    const env = {
      ...process.env,
      DATABASE_URL: `file:${testDbPath}`,
    };

    let deployOutput: string;
    let deploySuccess = true;
    try {
      deployOutput = execSync(deployCommand, {
        encoding: 'utf-8',
        env,
        timeout: 60000,
      });
    } catch (error: any) {
      deploySuccess = false;
      deployOutput = error.stdout || error.stderr || String(error);
    }

    // Verify the migration deployed successfully
    expect(deploySuccess).toBe(true);

    // Verify the tables were created by inspecting the test database
    const tableCheck = execSync(
      `node -e "
      const Database = require('bun:sqlite');
      const db = new Database('${testDbPath}');
      const tables = db.prepare(\"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE '_prisma%'\").all();
      console.log(JSON.stringify(tables.map((t: any) => t.name)));
      db.close();
      "`,
      { encoding: 'utf-8' },
    );

    const tables = JSON.parse(tableCheck.trim());
    expect(tables).toContain('User');
    expect(tables).toContain('ChannelStats');
    expect(tables).toContain('RecordingSchedule');
    expect(tables).toContain('Show');
    expect(tables).toContain('EpgProgram');
  });
});
