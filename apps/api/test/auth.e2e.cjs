const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
require("reflect-metadata");

const directory = mkdtempSync(join(tmpdir(), "didban-auth-"));
process.env.DATABASE_URL = `file:${join(directory, "test.db")}`;
process.env.NODE_ENV = "test";
let app, prisma, base, initialHash;

before(async () => {
  const { PrismaBetterSqlite3 } = require("@prisma/adapter-better-sqlite3");
  const { PrismaClient } = require("../dist/generated/prisma/client");
  prisma = new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL }),
  });
  // Materialize a fresh SQLite file before running migrate deploy.
  await prisma.$queryRaw`SELECT 1`;
  const cli = require.resolve("prisma/build/index.js");
  execFileSync(process.execPath, [cli, "migrate", "deploy"], {
    env: process.env,
    stdio: "pipe",
  });
  const seed = () =>
    execFileSync(process.execPath, [cli, "db", "seed"], {
      env: process.env,
      stdio: "pipe",
    });
  seed();
  initialHash = (await prisma.user.findUnique({ where: { username: "amir" } }))
    .passwordHash;
  seed();
  const { NestFactory } = require("@nestjs/core");
  const { AppModule } = require("../dist/app.module");
  const { setupApp } = require("../dist/setup");
  app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  setupApp(app);
  await app.listen(0, "127.0.0.1");
  // Keep authentication/CRUD tests independent of real market requests.
  const { SchedulerRegistry } = require("@nestjs/schedule");
  await app.get(SchedulerRegistry).getCronJob("stock-observation").stop();
  base = await app.getUrl();
});

after(async () => {
  if (app) await app.close();
  if (prisma) await prisma.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});

function request(path, options = {}) {
  return fetch(`${base}/api${path}`, {
    ...options,
    signal: AbortSignal.timeout(10_000),
  });
}
function login(body = { username: "amir", password: "admin123" }) {
  return request("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
const headers = (token) => ({ Authorization: `Bearer ${token}` });

test("seed hashes the requested password and is idempotent", async () => {
  const users = await prisma.user.findMany();
  assert.equal(users.length, 1);
  assert.equal(users[0].username, "amir");
  assert.equal(users[0].passwordHash, initialHash);
  assert.notEqual(initialHash, "admin123");
  const { verifyPassword } = require("../dist/modules/auth/password");
  assert.equal(await verifyPassword("admin123", initialHash), true);
  assert.equal(await verifyPassword("incorrect", initialHash), false);
});

test("valid login creates a hashed session and me exposes only safe user fields", async () => {
  const response = await login();
  assert.equal(response.status, 200);
  const session = await response.json();
  assert.match(session.accessToken, /^[a-f0-9]{64}$/);
  assert.equal(session.user.username, "amir");
  assert.equal("passwordHash" in session.user, false);
  const row = await prisma.session.findUnique({
    where: {
      tokenHash: createHash("sha256").update(session.accessToken).digest("hex"),
    },
  });
  assert(row);
  assert.notEqual(row.tokenHash, session.accessToken);
  const me = await request("/auth/me", {
    headers: headers(session.accessToken),
  });
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), session.user);
});

test("unknown users and incorrect passwords return the same generic error", async () => {
  const incorrect = await login({ username: "amir", password: "wrong" });
  const unknown = await login({ username: "unknown", password: "wrong" });
  assert.equal(incorrect.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(await incorrect.json(), await unknown.json());
});

test("rejects missing, oversized, mistyped, and unexpected login fields", async () => {
  for (const body of [
    {},
    { username: 123, password: "x" },
    { username: "amir", password: "x", admin: true },
    { username: "amir", password: "x".repeat(257) },
  ]) {
    assert.equal((await login(body)).status, 400);
  }
});

test("missing, malformed, forged, and expired sessions cannot access me", async () => {
  assert.equal((await request("/auth/me")).status, 401);
  assert.equal(
    (await request("/auth/me", { headers: headers("bad-token") })).status,
    401,
  );
  assert.equal(
    (await request("/auth/me", { headers: headers("f".repeat(64)) })).status,
    401,
  );
  const response = await login();
  const { accessToken } = await response.json();
  await prisma.session.updateMany({
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  assert.equal(
    (await request("/auth/me", { headers: headers(accessToken) })).status,
    401,
  );
});

test("logout revokes the token so it cannot be reused", async () => {
  const session = await (await login()).json();
  assert.equal(
    (
      await request("/auth/logout", {
        method: "POST",
        headers: headers(session.accessToken),
      })
    ).status,
    204,
  );
  assert.equal(
    (await request("/auth/me", { headers: headers(session.accessToken) }))
      .status,
    401,
  );
});

test("Swagger UI and OpenAPI document describe login and bearer authentication", async () => {
  const ui = await request("/docs");
  assert.equal(ui.status, 200);
  assert.match(await ui.text(), /swagger-ui/);
  const response = await request("/docs-json");
  assert.equal(response.status, 200);
  const document = await response.json();
  assert(document.paths["/api/auth/login"].post);
  assert(document.paths["/api/auth/me"].get);
  assert(document.paths["/api/auth/logout"].post);
  assert.equal(document.components.securitySchemes.bearer.scheme, "bearer");
});

test("repeated login attempts are rate limited", async () => {
  let limited = false;
  for (let attempt = 0; attempt < 11; attempt++) {
    if (
      (await login({ username: "unknown", password: "wrong" })).status === 429
    ) {
      limited = true;
      break;
    }
  }
  assert.equal(limited, true);
});

test("authenticated stock listing supports fixed-size pagination, search, and decimal/null values", async () => {
  assert.equal((await request("/stocks")).status, 401);
  // Create a separate valid session without depending on the login rate-limit tests.
  const token = require("node:crypto").randomBytes(32).toString("hex");
  const user = await prisma.user.findUnique({ where: { username: "amir" } });
  await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + 60000),
    },
  });
  const list = async (query) => {
    const response = await request(`/stocks${query}`, {
      headers: headers(token),
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  const empty = await list("");
  assert.deepEqual(empty, {
    items: [],
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 0,
  });
  await prisma.stock.createMany({
    data: Array.from({ length: 23 }, (_, index) => ({
      name: `${index < 12 ? "گروه" : "سهم"} آزمایشی ${String(index).padStart(2, "0")}`,
      code: `TST-${String(index).padStart(3, "0")}`,
      minBubbleRange: "-3.25",
      maxBubbleRange: "3.25",
      lastPrice: index === 0 ? null : "1234.56",
      lastBubble: index === 0 ? null : "0",
    })),
  });
  const first = await list("");
  const second = await list("?page=2");
  const third = await list("?page=3");
  assert.equal(first.items.length, 10);
  assert.equal(second.items.length, 10);
  assert.equal(third.items.length, 3);
  assert.equal(first.total, 23);
  assert.equal(first.pageSize, 10);
  assert.equal(first.totalPages, 3);
  assert.equal(
    new Set(
      [...first.items, ...second.items, ...third.items].map(
        (stock) => stock.id,
      ),
    ).size,
    23,
  );
  assert.deepEqual((await list("?page=1")).items, first.items);
  const codeMatch = await list("?search=TST-022");
  assert.equal(codeMatch.total, 1);
  assert.equal(codeMatch.items[0].minBubbleRange, "-3.25");
  assert.equal(codeMatch.items[0].lastPrice, "1234.56");
  assert.equal(codeMatch.items[0].lastBubble, "0");
  const missingValues = await list("?search=TST-000");
  assert.equal(missingValues.items[0].lastPrice, null);
  assert.equal(missingValues.items[0].lastBubble, null);
  const nameMatch = await list(`?search=${encodeURIComponent("گروه")}&page=2`);
  assert.equal(nameMatch.total, 12);
  assert.equal(nameMatch.items.length, 2);
  assert.equal((await list("?search=no-match")).total, 0);
  assert.equal((await list("?page=999")).items.length, 0);
  for (const query of [
    "?page=0",
    "?page=-1",
    "?page=1.5",
    "?page=abc",
    "?page=1000001",
    "?search=" + "a".repeat(101),
    "?pageSize=100",
    "?page=1&page=2",
  ]) {
    assert.equal(
      (await request(`/stocks${query}`, { headers: headers(token) })).status,
      400,
    );
  }
  const swagger = await (await request("/docs-json")).json();
  assert(swagger.paths["/api/stocks"].get);
  assert.deepEqual(swagger.paths["/api/stocks"].get.security, [{ bearer: [] }]);
});

test("stock creation validates fields/ranges, rejects duplicate codes, and persists to the list", async () => {
  const payload = {
    name: "  سهم جدید  ",
    code: "  CREATE-001  ",
    minBubbleRange: "-3.25",
    maxBubbleRange: "3.25",
  };
  const create = (body, token) =>
    request("/stocks", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? headers(token) : {}),
      },
      body: JSON.stringify(body),
    });
  assert.equal((await create(payload)).status, 401);
  const token = require("node:crypto").randomBytes(32).toString("hex");
  const user = await prisma.user.findUnique({ where: { username: "amir" } });
  await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + 60000),
    },
  });
  const response = await create(payload, token);
  assert.equal(response.status, 201);
  const stock = await response.json();
  assert.equal(stock.name, "سهم جدید");
  assert.equal(stock.code, "CREATE-001");
  assert.equal(stock.minBubbleRange, "-3.25");
  assert.equal(stock.maxBubbleRange, "3.25");
  assert.equal(stock.lastPrice, null);
  assert.equal(stock.lastBubble, null);
  assert.equal(stock.isActive, true);
  assert.equal((await create(payload, token)).status, 409);
  const listed = await (
    await request("/stocks?search=CREATE-001", { headers: headers(token) })
  ).json();
  assert.equal(listed.total, 1);
  assert.equal(listed.items[0].id, stock.id);
  for (const invalid of [
    {},
    { ...payload, name: "   " },
    { ...payload, code: "" },
    { ...payload, name: "x".repeat(201) },
    { ...payload, code: "x".repeat(101) },
    { ...payload, minBubbleRange: "abc" },
    { ...payload, minBubbleRange: null },
    { ...payload, maxBubbleRange: true },
    { ...payload, minBubbleRange: 5, maxBubbleRange: 2 },
    { ...payload, lastPrice: 100 },
    { ...payload, minBubbleRange: "1e99" },
  ])
    assert.equal((await create(invalid, token)).status, 400);
  const zeroRange = await create(
    {
      name: "سهم صفر",
      code: "CREATE-ZERO",
      minBubbleRange: 0,
      maxBubbleRange: 0,
    },
    token,
  );
  assert.equal(zeroRange.status, 201);
  assert.equal((await zeroRange.json()).minBubbleRange, "0");
  const [a, b] = await Promise.all(
    [1, 2].map(() => create({ ...payload, code: "CREATE-RACE" }, token)),
  );
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
  const swagger = await (await request("/docs-json")).json();
  assert(swagger.paths["/api/stocks"].post);
});

test("active status defaults to true and stock edits validate and preserve omitted fields", async () => {
  const token = require("node:crypto").randomBytes(32).toString("hex");
  const user = await prisma.user.findUnique({ where: { username: "amir" } });
  await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + 60000),
    },
  });
  const send = (path, method, body, authenticated = true) =>
    request(path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(authenticated ? headers(token) : {}),
      },
      body: JSON.stringify(body),
    });
  const body = {
    name: "سهم ویرایش",
    code: "EDIT-001",
    minBubbleRange: "-2",
    maxBubbleRange: "2",
    isActive: false,
  };
  const created = await send("/stocks", "POST", body);
  assert.equal(created.status, 201);
  const stock = await created.json();
  assert.equal(stock.isActive, false);
  await prisma.stock.update({
    where: { id: stock.id },
    data: { lastPrice: "123.45", lastBubble: "1" },
  });
  const path = `/stocks/${stock.id}`;
  assert.equal(
    (await send(path, "PATCH", { name: "Unauthorized" }, false)).status,
    401,
  );
  let edited = await send(path, "PATCH", {
    name: "  سهم ویرایش‌شده  ",
    code: "EDIT-RENAMED",
    minBubbleRange: "-4",
  });
  assert.equal(edited.status, 200);
  let result = await edited.json();
  assert.equal(result.name, "سهم ویرایش‌شده");
  assert.equal(result.code, "EDIT-RENAMED");
  assert.equal(result.minBubbleRange, "-4");
  assert.equal(result.maxBubbleRange, "2");
  assert.equal(result.isActive, false);
  assert.equal(result.lastPrice, "123.45");
  assert.equal(result.lastBubble, "1");
  edited = await send(path, "PATCH", { isActive: true, maxBubbleRange: "4" });
  assert.equal(edited.status, 200);
  assert.equal((await edited.json()).isActive, true);
  edited = await send(path, "PATCH", { isActive: false });
  assert.equal((await edited.json()).isActive, false);
  edited = await send(path, "PATCH", {});
  assert.equal((await edited.json()).isActive, false);
  for (const invalid of [
    { isActive: "false" },
    { isActive: 0 },
    { isActive: null },
    { name: null },
    { code: "" },
    { name: "   " },
    { minBubbleRange: 5 },
    { maxBubbleRange: -5 },
    { minBubbleRange: null },
    { lastPrice: 10 },
    { isActive: true, minBubbleRange: 8, maxBubbleRange: 1 },
  ])
    assert.equal((await send(path, "PATCH", invalid)).status, 400);
  const duplicate = await send(path, "PATCH", { code: "CREATE-001" });
  assert.equal(duplicate.status, 409);
  assert.equal(
    (await send("/stocks/nonexistent", "PATCH", { isActive: false })).status,
    404,
  );
  for (const isActive of ["true", null, 1])
    assert.equal(
      (
        await send("/stocks", "POST", {
          ...body,
          code: "INVALID-ACTIVE",
          isActive,
        })
      ).status,
      400,
    );
  const stored = await prisma.stock.findUnique({ where: { id: stock.id } });
  assert.equal(stored.isActive, false);
  assert.equal(stored.code, "EDIT-RENAMED");
  assert.equal(stored.minBubbleRange.toString(), "-4");
  const listed = await (
    await request("/stocks?search=EDIT-RENAMED", { headers: headers(token) })
  ).json();
  assert.equal(listed.items[0].isActive, false);
  const swagger = await (await request("/docs-json")).json();
  assert(swagger.paths["/api/stocks/{id}"].patch);
});
