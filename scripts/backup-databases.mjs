import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';

// No dump contents or credentials are printed or uploaded to GitHub artifacts.
const destination = process.env.BACKUP_ACCOUNT_ID || 'ed01399ae5f7a46697e0802e4eaef6a9';
const bucket = 'slyxup-stack-database-backups';
const databases = [
  { service: 'auth', account: process.env.AUTH_ACCOUNT_ID || '0f4dbe798770fbb21623ac2b9cc61450', name: 'slyxup_auth_com', tables: ['users', 'sessions', 'projects'] },
  { service: 'billing', account: process.env.BILLING_ACCOUNT_ID || '86cbbdf9b08ab4abef680d2ab5e756ea', name: 'slyxup_billing_com', tables: ['plans', 'subscriptions', 'invoices'] },
];
function run(command, args, account) {
  const result = spawnSync(command, args, {
    env: { ...process.env, ...(account ? { CLOUDFLARE_ACCOUNT_ID: account } : {}) },
    stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 300_000,
  });
  if (result.status !== 0) {
    // Avoid logging provider responses or SQL snippets containing user data.
    throw new Error(`${command} ${args.slice(0, 3).join(' ')} failed (exit ${result.status}). Check account permissions and service availability.`);
  }
}
const directory = await mkdtemp(join(tmpdir(), 'stack-backup-'));
const stamp = new Date().toISOString().replaceAll(':', '-');
try {
  for (const database of databases) {
    const dump = join(directory, `${database.service}.sql`);
    run('pnpm', ['exec', 'wrangler', 'd1', 'export', database.name, '--remote', '--output', dump, '--config', resolve(database.service, 'wrangler.com-workers-dev.jsonc')], database.account);
    // Actually restore into an isolated SQLite database, without touching live D1.
    run('python3', ['-c', `
import sqlite3, sys
connection = sqlite3.connect(':memory:')
connection.executescript(open(sys.argv[1], encoding='utf-8').read())
assert connection.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
tables = {row[0] for row in connection.execute("SELECT name FROM sqlite_master WHERE type='table'")}
assert set(sys.argv[2:]).issubset(tables)
assert not connection.execute('PRAGMA foreign_key_check').fetchall()
`, dump, ...database.tables]);
    const bytes = gzipSync(await readFile(dump));
    const checksum = createHash('sha256').update(bytes).digest('hex');
    const compressed = join(directory, `${database.service}.sql.gz`);
    await writeFile(compressed, bytes, { mode: 0o600 });
    const object = `${bucket}/${database.service}/${stamp}.sql.gz`;
    run('pnpm', ['exec', 'wrangler', 'r2', 'object', 'put', object, '--remote', '--file', compressed, '--content-type', 'application/gzip'], destination);
    const downloaded = join(directory, 'verification.sql.gz');
    run('pnpm', ['exec', 'wrangler', 'r2', 'object', 'get', object, '--remote', '--file', downloaded], destination);
    if (createHash('sha256').update(await readFile(downloaded)).digest('hex') !== checksum) throw new Error('Backup read-back checksum mismatch');
    const manifest = join(directory, 'manifest.json');
    await writeFile(manifest, JSON.stringify({ service: database.service, createdAt: stamp, bytes: bytes.length, sha256: checksum, restoreVerified: true, object: object.slice(bucket.length + 1) }), { mode: 0o600 });
    run('pnpm', ['exec', 'wrangler', 'r2', 'object', 'put', `${object}.json`, '--remote', '--file', manifest, '--content-type', 'application/json'], destination);
    console.log(`${database.service}: export restored successfully; private R2 upload and checksum verified (${bytes.length} compressed bytes).`);
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}
