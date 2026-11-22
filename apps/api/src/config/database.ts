import { resolve } from 'node:path';

// Use the same absolute SQLite path for the CLI and the running API.
// Both src/config and dist/config sit two levels below apps/api.
export function resolveDatabaseUrl(value = 'file:./dev.db'): string {
  if (!value.startsWith('file:') || value.length === 5) {
    throw new Error('DATABASE_URL must be a nonempty SQLite file URL (file:./dev.db).');
  }

  return `file:${resolve(__dirname, '../../prisma', value.slice(5))}`;
}
