const { test } = require("node:test");
const assert = require("node:assert/strict");
const { of, throwError, lastValueFrom } = require("rxjs");
const { UnauthorizedException } = require("@nestjs/common");
const {
  HttpLoggingInterceptor,
  redactLogValue,
} = require("../dist/common/interceptors/http-logging.interceptor");

function fixture(statusCode = 200) {
  const entries = [];
  const interceptor = new HttpLoggingInterceptor();
  interceptor.logger = Object.fromEntries(
    ["log", "warn", "error"].map((level) => [
      level,
      (message) => entries.push({ level, ...JSON.parse(message) }),
    ]),
  );
  const response = {
    statusCode,
    headers: {},
    setHeader(key, value) {
      this.headers[key] = value;
    },
  };
  const context = {
    getType: () => "http",
    switchToHttp: () => ({
      getRequest: () => ({
        method: "POST",
        path: "/api/auth/login",
        params: {},
        query: { token: "private-query" },
        body: { username: "amir", password: "private-password" },
        headers: {
          authorization: "Bearer private-token",
          cookie: "private-cookie",
        },
      }),
      getResponse: () => response,
    }),
  };
  return { interceptor, entries, context, response };
}

test("logs correlated requests and responses without changing data or exposing secrets", async () => {
  const { interceptor, entries, context, response } = fixture();
  const body = {
    user: { username: "amir" },
    accessToken: "private-access-token",
  };
  assert.equal(
    await lastValueFrom(
      interceptor.intercept(context, { handle: () => of(body) }),
    ),
    body,
  );
  assert.equal(entries.length, 2);
  assert.equal(entries[0].event, "http.request");
  assert.equal(entries[1].event, "http.response");
  assert.equal(entries[0].requestId, entries[1].requestId);
  assert.equal(response.headers["X-Request-ID"], entries[0].requestId);
  assert.equal(entries[1].statusCode, 200);
  assert(entries[1].durationMs >= 0);
  assert.equal(entries[0].body.username, "amir");
  assert.equal(entries[0].body.password, "[REDACTED]");
  assert.equal(entries[1].body.accessToken, "[REDACTED]");
  assert.doesNotMatch(JSON.stringify(entries), /private-/);
});

test("logs HTTP errors and preserves the original exception", async () => {
  const { interceptor, entries, context } = fixture();
  const error = new UnauthorizedException("Invalid credentials");
  await assert.rejects(
    lastValueFrom(
      interceptor.intercept(context, { handle: () => throwError(() => error) }),
    ),
    (e) => e === error,
  );
  assert.equal(entries[1].statusCode, 401);
  assert.equal(entries[1].level, "warn");
});

test("unexpected errors are logged as 500 without leaking internal exception messages", async () => {
  const { interceptor, entries, context } = fixture();
  const error = new Error("private-internal-secret");
  await assert.rejects(
    lastValueFrom(
      interceptor.intercept(context, { handle: () => throwError(() => error) }),
    ),
  );
  assert.equal(entries[1].statusCode, 500);
  assert.equal(entries[1].level, "error");
  assert.doesNotMatch(JSON.stringify(entries), /private-/);
});

test("redacts nested credentials and bounds circular/large payloads", () => {
  const value = {
    nested: [
      {
        passwordHash: "private-hash",
        refresh_token: "private-refresh",
        "X-API-Key": "private-api-key",
      },
    ],
    large: "x".repeat(2000),
    bigint: 10n,
  };
  value.circular = value;
  const serialized = JSON.stringify(redactLogValue(value));
  assert.doesNotMatch(serialized, /private-/);
  assert.match(serialized, /TRUNCATED/);
});
