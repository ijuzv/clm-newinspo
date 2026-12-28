#!/usr/bin/env node
import 'dotenv/config';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const plane = process.argv[2] ?? 'client';
const url =
  plane === 'admin'
    ? process.env.GLOBAL_DATABASE_URL
    : process.env.DATABASE_URL;

if (!url) {
  console.error(
    plane === 'admin'
      ? 'Set GLOBAL_DATABASE_URL for admin auth migrate'
      : 'Set DATABASE_URL for client auth migrate',
  );
  process.exit(1);
}

const authUrl = url.includes('search_path')
  ? url
  : `${url}${url.includes('?') ? '&' : '?'}options=-c%20search_path%3Dauth`;

const config = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'auth.cli.ts',
);

execSync(`npx auth migrate --config ${config} -y`, {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: authUrl },
});
