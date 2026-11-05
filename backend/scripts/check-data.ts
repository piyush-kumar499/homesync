import { createClient } from '@libsql/client';
import { config } from 'dotenv';
config();

async function main() {
  const db = createClient({ url: process.env.TURSO_DATABASE_URL!, authToken: process.env.TURSO_AUTH_TOKEN });
  const r = await db.execute("SELECT COUNT(*) as cnt FROM User");
  console.log('User count:', (r.rows[0] as any).cnt);
  await db.close();
}
main();
