import { test, expect } from '@playwright/test';
import { execSync } from 'child_process';
import { readdirSync, readFileSync, rmSync, mkdirSync, existsSync, openSync, closeSync, statSync } from 'fs';
import { join } from 'path';

test.describe('Prisma Migrations', () => {
  const migrationDir = join(process.cwd(), 'prisma', 'migrations');
  const testDbPath = join(process.cwd(), 'db', 'test_migration.db');

  test('should have migration directory with at least one subdirectory containing migration.sql', () => {
    expect(existsSync(migrationDir)).toBeTruthy();

    const entries = readdirSync(migrationDir);
    const migrationSubdirs = entries.filter(
      (entry) => existsSync(join(migrationDir, entry)) && existsSync(join(migrationDir, entry, 'migration.sql')),
    );

    expect(migrationSubdirs.length).toBeGreaterThan(0);
  });

  test('should have migration.sql file with CREATE TABLE statements and migration_lock.toml', () => {
    const entries = readdirSync(migrationDir);
    const migrationSubdirs = entries.filter(
      (entry) => existsSync(join(migrationDir, entry)) && existsSync(join(migrationDir, entry, 'migration.sql')),
    );

    expect(migrationSubdirs.length).toBeGreaterThan(0);

    const firstMigrationDir = migrationSubdirs[0];

    const migrationSqlPath = join(migrationDir, firstMigrationDir, 'migration.sql');
    expect(existsSync(migrationSqlPath)).toBeTruthy();

    const sqlContent = readFileSync(migrationSqlPath, 'utf-8');
    expect(sqlContent).toContain('CREATE TABLE');

    const lockFilePath = join(migrationDir, firstMigrationDir, 'migration_lock.toml');
    expect(existsSync(lockFilePath)).toBeTruthy();
  });

  test('prisma migrate deploy should apply cleanly from migration files', async () => {
    // Clean up test DB if it exists from a previous run
    if (existsSync(testDbPath)) {
      rmSync(testDbPath);
    }

    // Ensure db directory exists
    const dbDir = join(process.cwd(), 'db');
    if (!existsSync(dbDir)) {
      mkdirSync(dbDir, { recursive: true });
    }

    // Create a fresh empty SQLite database using Node.js fs API
    const fd = openSync(testDbPath, 'w');
    closeSync(fd);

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

    // Verify the database file was created and has content (tables written)
    expect(existsSync(testDbPath)).toBe(true);
    const dbStats = statSync(testDbPath);
    expect(dbStats.size).toBeGreaterThan(0);
  });

  test.afterAll(() => {
    // Cleanup test migration database file
    if (existsSync(testDbPath)) {
      rmSync(testDbPath);
    }
  });
});
