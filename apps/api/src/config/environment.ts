import { resolveDatabaseUrl } from './database';

export function validateEnvironment(env: Record<string, unknown>) {
  const port = Number(env.PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  const origin = String(env.WEB_ORIGIN ?? 'http://localhost:3000');
  const url = new URL(origin);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) {
    throw new Error('WEB_ORIGIN must be an HTTP(S) origin without a path or trailing slash.');
  }

  return {
    ...env,
    PORT: port,
    WEB_ORIGIN: origin,
    DATABASE_URL: resolveDatabaseUrl(env.DATABASE_URL as string | undefined),
  };
}
