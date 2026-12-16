import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { Client } from 'pg';

dotenv.config({
  path: path.resolve(process.cwd(), '.env'),
});

const sqlPath = path.resolve(process.cwd(), 'prisma/migrations/20261211000000_strict_role_isolation/migration.sql');

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  const sql = fs.readFileSync(sqlPath, 'utf8');
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  await client.connect();
  try {
    await client.query(sql);
    console.log('Role isolation database triggers applied successfully.');
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error('Failed to apply role isolation triggers:', error);
  process.exit(1);
});

