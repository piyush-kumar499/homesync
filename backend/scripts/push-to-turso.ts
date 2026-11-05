import 'dotenv/config';
import { createClient } from '@libsql/client';
import { PrismaClient } from '@prisma/client';

async function main() {
  if (!process.env.TURSO_DATABASE_URL) {
    console.error('TURSO_DATABASE_URL not set in .env');
    process.exit(1);
  }

  // 1. Read schema from local SQLite via Prisma
  console.log('Reading schema from local dev.db...');
  const local = new PrismaClient();
  const rows = await local.$queryRawUnsafe<Array<{ name: string; sql: string | null; type: string }>>(
    "SELECT name, sql, type FROM sqlite_master WHERE type IN ('table', 'index') AND name NOT LIKE '_prisma_%' AND name NOT LIKE 'sqlite_%' ORDER BY type DESC, name"
  );
  await local.$disconnect();

  const allDdl: string[] = [];
  let tableCount = 0;
  for (const row of rows) {
    if (row.sql) {
      allDdl.push(row.sql + ';');
      if (row.type === 'table') tableCount++;
    }
  }

  console.log(`Found ${tableCount} tables, ${rows.length - tableCount} indexes`);

  // 2. Apply schema to Turso
  console.log('Connecting to Turso...');
  const turso = createClient({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });

  console.log('Applying schema...');
  for (const ddl of allDdl) {
    try {
      await turso.execute(ddl);
    } catch (e: any) {
      if (e.message?.includes('already exists')) {
        console.log(`  Skipping (already exists): ${ddl.slice(0, 60)}...`);
      } else {
        console.error(`  Error on: ${ddl.slice(0, 80)}...`);
        console.error(`  ${e.message}`);
      }
    }
  }

  // 3. Verify tables exist in Turso
  const verify = await turso.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE '_prisma_%' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  );
  const tableNames = verify.rows.map((r: any) => r.name);
  console.log(`\nTurso tables (${tableNames.length}):`);
  for (const name of tableNames) {
    console.log(`  - ${name}`);
  }

  await turso.close();
  console.log('\nSchema push complete.');
}

main().catch(console.error);
