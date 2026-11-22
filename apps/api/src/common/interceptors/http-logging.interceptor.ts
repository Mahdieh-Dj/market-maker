import {
  CallHandler, ExecutionContext, HttpException, Injectable, Logger, NestInterceptor,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { Observable, tap } from 'rxjs';

const sensitiveKey = /password|passwd|token|authorization|cookie|secret|apikey|credential/i;

// Bound log size and recursively redact credentials, including nested objects.
export function redactLogValue(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[TRUNCATED]';
  if (typeof value === 'string') return value.length > 1000 ? `${value.slice(0, 1000)}[TRUNCATED]` : value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value)) return '[BINARY]';
  if (Array.isArray(value)) {
    const items = value.slice(0, 50).map(item => redactLogValue(item, depth + 1));
    return value.length > 50 ? [...items, '[TRUNCATED]'] : items;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value);
    return Object.fromEntries([
      ...entries.slice(0, 50).map(([key, item]) => [
        key, sensitiveKey.test(key.replace(/[-_]/g, '')) ? '[REDACTED]' : redactLogValue(item, depth + 1),
      ]),
      ...(entries.length > 50 ? [['__truncated', true]] : []),
    ]);
  }
  return value;
}

interface HttpRequest {
  method: string;
  path: string;
  params: unknown;
  query: unknown;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
}

interface HttpResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
}

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(HttpLoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<HttpRequest>();
    const response = context.switchToHttp().getResponse<HttpResponse>();
    const requestId = randomUUID();
    const started = performance.now();
    const metadata = { requestId, method: request.method, path: request.path };
    response.setHeader('X-Request-ID', requestId);

    this.logger.log(JSON.stringify({
      event: 'http.request', ...metadata,
      headers: redactLogValue({
        'content-type': request.headers['content-type'],
        authorization: request.headers.authorization,
        cookie: request.headers.cookie,
      }),
      params: redactLogValue(request.params),
      query: redactLogValue(request.query),
      body: redactLogValue(request.body),
    }));

    return next.handle().pipe(tap({
      next: body => this.logger.log(JSON.stringify({
        event: 'http.response', ...metadata, statusCode: response.statusCode,
        durationMs: Math.round((performance.now() - started) * 100) / 100,
        body: response.statusCode === 204 ? null : redactLogValue(body),
      })),
      error: (error: unknown) => {
        const statusCode = error instanceof HttpException ? error.getStatus() : 500;
        const entry = JSON.stringify({
          event: 'http.response', ...metadata, statusCode,
          durationMs: Math.round((performance.now() - started) * 100) / 100,
          body: error instanceof HttpException ? redactLogValue(error.getResponse()) : 'Internal server error',
        });
        if (statusCode >= 500) this.logger.error(entry);
        else this.logger.warn(entry);
      },
    }));
  }
}
