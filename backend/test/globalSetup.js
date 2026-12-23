import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = '54329';
const DATA_DIR = path.join(os.tmpdir(), 'bookingo-price-refund-pg');
const DB = 'bookingo_test';
const here = path.dirname(fileURLToPath(import.meta.url));

function pgBin(name) {
  const dirs = [
    process.env.PG_BIN,
    '/opt/homebrew/opt/postgresql@15/bin',
    '/opt/homebrew/opt/postgresql@16/bin',
    '/opt/homebrew/bin',
    '/usr/lib/postgresql/16/bin',
    '/usr/lib/postgresql/15/bin',
    '/usr/lib/postgresql/14/bin',
    '/usr/bin',
  ].filter(Boolean);
  for (const dir of dirs) {
    const full = path.join(dir, name);
    if (fs.existsSync(full)) return full;
  }
  throw new Error(`Не найден ${name}. Установите PostgreSQL или задайте PG_BIN=/path/to/bin`);
}

function stop() {
  if (!fs.existsSync(path.join(DATA_DIR, 'PG_VERSION'))) return;
  spawnSync(pgBin('pg_ctl'), ['-D', DATA_DIR, '-m', 'immediate', 'stop'], { stdio: 'ignore' });
}

export default async function setup() {
  stop();
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  execFileSync(pgBin('initdb'), ['-D', DATA_DIR, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--no-sync'], {
    stdio: 'ignore',
  });
  execFileSync(
    pgBin('pg_ctl'),
    [
      '-D', DATA_DIR, '-w', '-l', path.join(DATA_DIR, 'server.log'),
      '-o', `-p ${PORT} -h 127.0.0.1 -k ${DATA_DIR} -c fsync=off -c synchronous_commit=off -c full_page_writes=off`,
      'start',
    ],
    { stdio: 'ignore' },
  );
  const psql = pgBin('psql');
  const base = ['-h', '127.0.0.1', '-p', PORT, '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'];
  execFileSync(psql, [...base, '-d', 'postgres', '-c', `CREATE DATABASE ${DB}`], { stdio: 'ignore' });
  execFileSync(psql, [...base, '-d', DB, '-f', path.join(here, 'schema.sql')], { stdio: 'ignore' });

  return async () => {
    stop();
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
  };
}
