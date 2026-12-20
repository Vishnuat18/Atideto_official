'use strict';

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { syncAllMysqlFeesToRtdb } = require('./studentFeeSync.cjs');

const envPath = path.resolve(__dirname, '../../.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) return;
    const eqIdx = trimmed.indexOf('=');
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  });
}

async function main() {
  const force = process.argv.includes('--force');
  const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'atideto',
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });

  try {
    const result = await syncAllMysqlFeesToRtdb(pool, { skipConflicts: !force });
    console.log(JSON.stringify(result, null, 2));
    if (!result.synced && !result.skipped) {
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[FEE-SYNC-CLI]', err.message);
  process.exit(1);
});
