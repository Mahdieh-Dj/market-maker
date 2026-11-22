const { before, after, beforeEach, afterEach, test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
require('reflect-metadata');

const directory = mkdtempSync(join(tmpdir(), 'didban-observation-'));
process.env.DATABASE_URL = `file:${join(directory, 'test.db')}`;
const originalFetch = global.fetch;
let app, prisma, observer, job, base, config;
const token = 'a'.repeat(64);

before(async () => {
  const { NestFactory } = require('@nestjs/core');
  const { SchedulerRegistry } = require('@nestjs/schedule');
  const { AppModule } = require('../dist/app.module');
  const { PrismaService } = require('../dist/prisma/prisma.service');
  const { StockObservationService } = require('../dist/modules/stocks/stock-observation.service');
  const cli = require.resolve('prisma/build/index.js');
  app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  prisma = app.get(PrismaService);
  config = app.get(require('@nestjs/config').ConfigService);
  // Materialize the SQLite file before invoking the migration engine.
  await prisma.$queryRaw`SELECT 1`;
  execFileSync(process.execPath, [cli, 'migrate', 'deploy'], { env: process.env, stdio: 'pipe' });
  const { setupApp } = require('../dist/setup');
  setupApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  const user = await prisma.user.create({ data: { username: 'observation-test', passwordHash: 'unused' } });
  const { createHash } = require('node:crypto');
  await prisma.session.create({ data: {
    userId: user.id, tokenHash: createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(Date.now() + 60_000),
  } });
  observer = app.get(StockObservationService);
  job = app.get(SchedulerRegistry).getCronJob('stock-observation');
  await job.stop();
});
beforeEach(async () => {
  config.set('BALE_BOT_TOKEN', '');
  config.set('BALE_CHAT_ID', '');
  await prisma.stock.deleteMany();
  await prisma.stockObservation.deleteMany();
});
afterEach(() => { global.fetch = originalFetch; });
after(async () => {
  global.fetch = originalFetch;
  if (app) await app.close();
  rmSync(directory, { recursive: true, force: true });
});

function stock(code, isActive = true) {
  return prisma.stock.create({ data: {
    name: `Stock ${code}`, code, isActive, minBubbleRange: '-5', maxBubbleRange: '5',
    lastPrice: '42', lastBubble: '7',
  } });
}
function market(url, redemption = 100, closing = 110) {
  return new Response(JSON.stringify(url.includes('/Fund/')
    ? { etf: { pRedTran: redemption } }
    : { closingPriceInfo: { pClosing: closing } }));
}

test('registers a non-overlapping cron at minute 15 during configured Tehran trading hours', () => {
  assert.equal(job.cronTime.source, '15 12-17 * * 0-3,6');
  assert.equal(job.cronTime.timeZone, 'Asia/Tehran');
  assert.equal(job.waitForCompletion, true);
  for (const date of job.nextDates(20)) {
    assert.equal(date.minute, 15);
    assert.equal(date.second, 0);
    assert(date.hour >= 12 && date.hour <= 17);
    assert([6, 7, 1, 2, 3].includes(date.weekday));
  }
});

test('updates only active stocks with decimal bubbles and preserves editable fields', async () => {
  const active = await stock('123');
  const inactive = await stock('456', false);
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push(url);
    assert(options.signal instanceof AbortSignal);
    return market(url, 80, 79);
  };
  await observer.refresh();
  assert.deepEqual(calls.sort(), [
    'https://cdn.tsetmc.com/api/ClosingPrice/GetClosingPriceInfo/123',
    'https://cdn.tsetmc.com/api/Fund/GetETFByInsCode/123',
  ]);
  const updated = await prisma.stock.findUnique({ where: { id: active.id } });
  assert.equal(updated.lastPrice.toString(), '79');
  assert.equal(updated.lastBubble.toString(), '-1.25');
  for (const field of ['name', 'code', 'isActive']) assert.equal(updated[field], active[field]);
  assert.equal(updated.minBubbleRange.toString(), '-5');
  assert.equal(updated.maxBubbleRange.toString(), '5');
  const untouched = await prisma.stock.findUnique({ where: { id: inactive.id } });
  assert.equal(untouched.lastPrice.toString(), '42');
  assert.equal(untouched.lastBubble.toString(), '7');
});

test('preserves previous observations on HTTP, malformed, timeout, and invalid price failures; continues other stocks', async () => {
  const codes = ['http', 'json', 'missing', 'zero', 'negative', 'string', 'timeout', 'valid'];
  for (const code of codes) await stock(code);
  global.fetch = async url => {
    const code = url.split('/').at(-1);
    if (code === 'http') return new Response('{}', { status: 503 });
    if (code === 'json') return new Response('not json');
    if (code === 'missing') return new Response('{}');
    if (code === 'zero') return market(url, 0);
    if (code === 'negative') return market(url, 100, -1);
    if (code === 'string') return market(url, '100');
    if (code === 'timeout') throw new DOMException('Timed out', 'TimeoutError');
    return market(url);
  };
  await observer.refresh();
  for (const row of await prisma.stock.findMany()) {
    assert.equal(row.lastPrice.toString(), row.code === 'valid' ? '110' : '42');
    assert.equal(row.lastBubble.toString(), row.code === 'valid' ? '10' : '7');
  }
});

test('accepts zero closing price and zero bubble', async () => {
  await stock('zero-price');
  await stock('zero-bubble');
  global.fetch = async url => market(url, 100, url.endsWith('/zero-price') ? 0 : 100);
  await observer.refresh();
  const rows = await prisma.stock.findMany({ orderBy: { code: 'asc' } });
  assert.equal(rows[0].lastPrice.toString(), '100');
  assert.equal(rows[0].lastBubble.toString(), '0');
  assert.equal(rows[1].lastPrice.toString(), '0');
  assert.equal(rows[1].lastBubble.toString(), '-100');
});

test('discards observations when stock code or active status changes during fetch', async () => {
  const changed = await stock('changed');
  const disabled = await stock('disabled');
  global.fetch = async url => {
    if (url.includes('/Fund/')) {
      if (url.endsWith('/changed')) await prisma.stock.update({ where: { id: changed.id }, data: { code: 'new-code' } });
      if (url.endsWith('/disabled')) await prisma.stock.update({ where: { id: disabled.id }, data: { isActive: false } });
    }
    return market(url);
  };
  await observer.refresh();
  for (const row of await prisma.stock.findMany()) {
    assert.equal(row.lastPrice.toString(), '42');
    assert.equal(row.lastBubble.toString(), '7');
  }
});

test('does not call the market API without active stocks', async () => {
  await stock('inactive', false);
  global.fetch = async () => { assert.fail('Unexpected market request'); };
  await observer.refresh();
});

function trigger(authenticated = true) {
  return originalFetch(`${base}/api/stocks/observe`, {
    method: 'POST', headers: authenticated ? { Authorization: `Bearer ${token}` } : {},
  });
}

test('manual endpoint requires authentication and reports actual update/failure counts', async () => {
  let calls = 0;
  global.fetch = async url => {
    calls++;
    return url.endsWith('/bad') ? new Response('{}', { status: 503 }) : market(url);
  };
  await stock('good');
  await stock('bad');
  assert.equal((await trigger(false)).status, 401);
  assert.equal(calls, 0);
  const response = await trigger();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { updated: 1, failed: 1, skipped: 0 });
  assert.equal((await prisma.stock.findUnique({ where: { code: 'good' } })).lastPrice.toString(), '110');
});

test('manual and scheduled runs share a lock, which is released on completion', async () => {
  await stock('123');
  let release;
  let entered;
  const gate = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  let calls = 0;
  global.fetch = async url => {
    calls++;
    entered();
    await gate;
    return market(url);
  };
  const running = observer.scheduledRefresh();
  try {
    await started;
    assert.equal((await trigger()).status, 409);
    await observer.scheduledRefresh();
    assert.equal(calls, 2);
  } finally {
    release();
    await running;
  }
  assert.equal((await trigger()).status, 200);
});

test('load failures report 503 and release the observation lock', async () => {
  const findMany = prisma.stock.findMany;
  prisma.stock.findMany = async () => { throw new Error('Unavailable'); };
  try { assert.equal((await trigger()).status, 503); }
  finally { prisma.stock.findMany = findMany; }
  const response = await trigger();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { updated: 0, failed: 0, skipped: 0 });
});


test('persists each completed run with counts, timestamp, and generated Persian alerts without Bale configuration', async () => {
  await stock('good');
  await stock('bad');
  global.fetch = async url => url.endsWith('/bad') ? new Response('{}', { status: 503 }) : market(url);
  const started = new Date();
  const result = await observer.refresh();
  const saved = await prisma.stockObservation.findFirst();
  assert.deepEqual(result, { updated: 1, failed: 1, skipped: 0 });
  assert.equal(saved.updated, result.updated);
  assert.equal(saved.failed, result.failed);
  assert.equal(saved.skipped, result.skipped);
  assert(saved.createdAt >= started);
  assert.equal(saved.messages.length, 1);
  assert(saved.messages[0].includes('Stock good'));
  assert(saved.messages[0].includes('حباب: ۱۰٪'));
  assert(!saved.messages[0].includes('Stock bad'));
  await observer.refresh();
  assert.equal(await prisma.stockObservation.count(), 2);
});

test('persists empty reports and skipped counts without treating old values as new alerts', async () => {
  await observer.refresh();
  assert.deepEqual((await prisma.stockObservation.findFirst()).messages, []);
  const changed = await stock('changed');
  global.fetch = async url => {
    if (url.includes('/Fund/')) await prisma.stock.update({ where: { id: changed.id }, data: { isActive: false } });
    return market(url);
  };
  assert.deepEqual(await observer.refresh(), { updated: 0, failed: 0, skipped: 1 });
  const saved = await prisma.stockObservation.findFirst({ where: { skipped: 1 } });
  assert.deepEqual(saved.messages, []);
});

test('saves exact split messages before delivery and retains the report after a Bale failure', async () => {
  config.set('BALE_BOT_TOKEN', 'test-token');
  config.set('BALE_CHAT_ID', 'test-chat');
  for (let i = 0; i < 35; i++) {
    await prisma.stock.create({ data: {
      name: `سهم ${i} ${'الف'.repeat(50)}`, code: `split-${i}`,
      minBubbleRange: '-5', maxBubbleRange: '5',
    } });
  }
  const sent = [];
  global.fetch = async (url, options) => {
    if (!url.includes('tapi.bale.ai')) return market(url);
    const saved = await prisma.stockObservation.findFirst();
    const text = JSON.parse(options.body).text;
    assert.equal(text, saved.messages[sent.length]);
    assert(text.length <= 4096);
    sent.push(text);
    return new Response(JSON.stringify({ ok: true }));
  };
  await observer.refresh();
  assert(sent.length > 1);
  const saved = await prisma.stockObservation.findFirst();
  assert.deepEqual(saved.messages, sent);
  global.fetch = async url => {
    if (url.includes('tapi.bale.ai')) throw new Error('Delivery unavailable');
    return market(url);
  };
  assert.deepEqual(await observer.refresh(), { updated: 35, failed: 0, skipped: 0 });
  assert.equal(await prisma.stockObservation.count(), 2);
  for (const report of await prisma.stockObservation.findMany()) assert.deepEqual(report.messages, sent);
});

test('report persistence failures return 503, prevent sending, and release the lock', async () => {
  await stock('123');
  config.set('BALE_BOT_TOKEN', 'test-token');
  config.set('BALE_CHAT_ID', 'test-chat');
  global.fetch = async url => {
    assert(!url.includes('tapi.bale.ai'));
    return market(url);
  };
  const create = prisma.stockObservation.create;
  prisma.stockObservation.create = async () => { throw new Error('Storage unavailable'); };
  try { assert.equal((await trigger()).status, 503); }
  finally { prisma.stockObservation.create = create; }
  assert.equal(await prisma.stockObservation.count(), 0);
  config.set('BALE_BOT_TOKEN', '');
  assert.equal((await trigger()).status, 200);
  assert.equal(await prisma.stockObservation.count(), 1);
});

test('observation history requires authentication, validates pagination, and handles empty results', async () => {
  const url = `${base}/api/stocks/observations`;
  assert.equal((await originalFetch(url)).status, 401);
  const headers = { Authorization: `Bearer ${token}` };
  const empty = await originalFetch(url, { headers });
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), { items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 });
  for (const query of ['page=0', 'page=-1', 'page=1.5', 'page=abc', 'page=1000001', 'page=1&page=2', 'pageSize=100', 'search=test']) {
    assert.equal((await originalFetch(`${url}?${query}`, { headers })).status, 400, query);
  }
});

test('observation history returns 10 reports per page, newest first with stable ties and exact messages', async () => {
  const createdAt = new Date('2026-11-20T09:00:00.000Z');
  const messages = ['دیدبان\n\nگزارش حباب: ۱۰٪', '<script>plain stored text</script>'];
  for (let i = 0; i < 23; i++) {
    await prisma.stockObservation.create({ data: {
      id: `report-${String(i).padStart(2, '0')}`, createdAt, updated: i, failed: 0, skipped: 1, messages,
    } });
  }
  await prisma.stockObservation.create({ data: {
    id: 'newest', createdAt: new Date('2026-11-20T10:00:00.000Z'), updated: 0, failed: 2, skipped: 0, messages: [],
  } });
  const get = async page => {
    const response = await originalFetch(`${base}/api/stocks/observations?page=${page}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  const first = await get(1);
  assert.equal(first.total, 24);
  assert.equal(first.pageSize, 10);
  assert.equal(first.totalPages, 3);
  assert.deepEqual(first.items[0], {
    id: 'newest', createdAt: '2026-11-20T10:00:00.000Z', updated: 0, failed: 2, skipped: 0, messages: [],
  });
  assert.equal(first.items[1].id, 'report-22');
  assert.deepEqual(first.items[1].messages, messages);
  assert.equal(first.items[1].createdAt, createdAt.toISOString());
  const second = await get(2);
  const third = await get(3);
  assert.equal(second.page, 2);
  assert.equal(second.items.length, 10);
  assert.equal(third.items.length, 4);
  const ids = [...first.items, ...second.items, ...third.items].map(item => item.id);
  assert.equal(new Set(ids).size, 24);
  assert.equal(ids.at(-1), 'report-00');
  assert.deepEqual(await get(4), { items: [], page: 4, pageSize: 10, total: 24, totalPages: 3 });
});

test('Bale alerts include only stocks strictly outside their stored bubble ranges', async () => {
  config.set('BALE_BOT_TOKEN', 'test-token');
  config.set('BALE_CHAT_ID', 'test-chat');
  const closings = { below: 94.99, minimum: 95, inside: 100, maximum: 105, above: 105.01, equal: 100 };
  for (const code of Object.keys(closings)) await stock(code);
  await prisma.stock.update({ where: { code: 'equal' }, data: { minBubbleRange: '0', maxBubbleRange: '0' } });
  const sent = [];
  global.fetch = async (url, options) => {
    if (url.includes('tapi.bale.ai')) {
      sent.push(JSON.parse(options.body).text);
      return new Response(JSON.stringify({ ok: true }));
    }
    return market(url, 100, closings[url.split('/').at(-1)]);
  };
  assert.deepEqual(await observer.refresh(), { updated: 6, failed: 0, skipped: 0 });
  assert.equal(sent.length, 1);
  assert(sent[0].includes('Stock below\n'));
  assert(sent[0].includes('Stock above\n'));
  for (const code of ['minimum', 'inside', 'maximum', 'equal']) assert(!sent[0].includes(`Stock ${code}\n`));
  assert.deepEqual((await prisma.stockObservation.findFirst()).messages, sent);
});

test('Bale sends nothing when all observed bubbles are inside or on the saved bounds', async () => {
  config.set('BALE_BOT_TOKEN', 'test-token');
  config.set('BALE_CHAT_ID', 'test-chat');
  const closings = { minimum: 95, zero: 100, maximum: 105 };
  for (const code of Object.keys(closings)) await stock(code);
  const sent = [];
  global.fetch = async (url, options) => {
    if (url.includes('tapi.bale.ai')) {
      sent.push(JSON.parse(options.body));
      return new Response(JSON.stringify({ ok: true }));
    }
    return market(url, 100, closings[url.split('/').at(-1)]);
  };
  assert.deepEqual(await observer.refresh(), { updated: 3, failed: 0, skipped: 0 });
  assert.deepEqual(sent, []);
  assert.deepEqual((await prisma.stockObservation.findFirst()).messages, []);
});

test('Bale sends nothing for empty observations, including when all market requests fail', async () => {
  config.set('BALE_BOT_TOKEN', 'test-token');
  config.set('BALE_CHAT_ID', 'test-chat');
  const calls = [];
  global.fetch = async url => {
    calls.push(url);
    return new Response('{}', { status: 503 });
  };
  assert.deepEqual(await observer.refresh(), { updated: 0, failed: 0, skipped: 0 });
  assert.deepEqual(calls, []);
  // This stock has an old out-of-range bubble, but no successful observation.
  await stock('failed');
  assert.deepEqual(await observer.refresh(), { updated: 0, failed: 1, skipped: 0 });
  assert.equal(calls.length, 2);
  assert(calls.every(url => url.startsWith('https://cdn.tsetmc.com/')));
  for (const report of await prisma.stockObservation.findMany()) assert.deepEqual(report.messages, []);
});

test('Bale filtering uses ranges saved during observation rather than stale initial bounds', async () => {
  config.set('BALE_BOT_TOKEN', 'test-token');
  config.set('BALE_CHAT_ID', 'test-chat');
  const row = await stock('range-changed');
  const sent = [];
  global.fetch = async (url, options) => {
    if (url.includes('tapi.bale.ai')) {
      sent.push(JSON.parse(options.body));
      return new Response(JSON.stringify({ ok: true }));
    }
    if (url.includes('/Fund/')) {
      await prisma.stock.update({ where: { id: row.id }, data: { minBubbleRange: '8', maxBubbleRange: '12' } });
    }
    return market(url, 100, 110);
  };
  assert.deepEqual(await observer.refresh(), { updated: 1, failed: 0, skipped: 0 });
  assert.deepEqual(sent, []);
  assert.deepEqual((await prisma.stockObservation.findFirst()).messages, []);
});
