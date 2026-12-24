/*
 * Copyright 2026 SpinalCom - www.spinalcom.com
 *
 * This file is part of SpinalCore.
 *
 * Please read all of the following terms and conditions
 * of the Software license Agreement ("Agreement")
 * carefully.
 *
 * This Agreement is a legally binding contract between
 * the Licensee (as defined below) and SpinalCom that
 * sets forth the terms and conditions that govern your
 * use of the Program. By installing and/or using the
 * Program, you agree to abide by all the terms and
 * conditions stated or referenced herein.
 *
 * If you do not agree to abide by these terms and
 * conditions, do not demonstrate your acceptance and do
 * not install or use the Program.
 * You should have received a copy of the license along
 * with this file. If not, see
 * <http://resources.spinalcom.com/licenses.pdf>.
 */

// The long retention of the series kept by the hub (SpinalHub naming "timeseries-batch"), through this library:
// buckets, the reduced past, the rule, many series at once, the counters. Without a hub (the fold of this library, the
// calls given to the connector), then against a real hub:
//
//   SPINALHUB_BIN=/path/to/spinalhub npm test
//
// A hub of stage 2: 45 days of values written by a hub that does not reduce, then the same folder with the reducer
// at work (its test clock, as SpinalHub tests/Integration/timeseries_reduce.py), read back here and compared with
// what was sent. An older hub (4.7, 4.5, 4.2): the buckets folded here, the rule refused with the connector's
// "not supported" error, many series written one value at a time.

import * as assert from 'assert';
import { spawn, type ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import * as tk from 'timekeeper';
import * as connector from 'spinal-core-connectorjs';
import { FileSystem, Model, spinalCore } from 'spinal-core-connectorjs';
import { SpinalGraphService } from 'spinal-env-viewer-graph-service';
import { SpinalTimeSeries } from '../../src/timeseries/SpinalTimeSeries';
import { SpinalServiceTimeseries } from '../../src/timeseries/SpinalServiceTimeseries';
import { foldBuckets, hubHasLongRetention, nativeAddMany, nativeBuckets, nativeReducedRead, widthOf } from '../../src/timeseries/native';
import type { SpinalDateValue } from '../../src/interfaces/SpinalDateValue';
import type { SpinalTimeSeriesBucket } from '../../src/interfaces/SpinalTimeSeriesLong';

const hubBinary = process.env.SPINALHUB_BIN;
const DAY = 86400000;
const HOUR = 3600000;
const QUARTER = 900000;
const STEP = 300000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const close = (a: number, b: number) =>
  a === b || (isNaN(a) && isNaN(b)) || Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

function sameBuckets(got: SpinalTimeSeriesBucket[], want: SpinalTimeSeriesBucket[], what: string): void {
  assert.strictEqual(got.length, want.length, `${what}: ${got.length} buckets, ${want.length} wanted`);
  got.forEach((b, i) => {
    for (const k of ['start', 'width', 'count', 'min', 'max', 'first', 'last'] as const) {
      assert.ok(close(b[k], want[i][k]), `${what} bucket ${i} ${k}: ${b[k]} / ${want[i][k]}`);
    }
    assert.ok(close(b.mean, want[i].mean), `${what} bucket ${i} mean ${b.mean} / ${want[i].mean}`);
  });
}

describe('long retention of the series (no hub)', () => {
  it('folds values as the hub does: NaN counted, booleans 1 / 0, mean of the others', () => {
    const v = (date: number, value: any) => ({ date, value });
    assert.deepStrictEqual(foldBuckets([v(0, 1), v(10, NaN), v(20, 3), v(QUARTER, true), v(QUARTER + 1, false), v(2 * QUARTER, NaN)], QUARTER), [
      { start: 0, width: QUARTER, count: 3, min: 1, max: 3, first: 1, last: 3, mean: 2 },
      { start: QUARTER, width: QUARTER, count: 2, min: 0, max: 1, first: 1, last: 0, mean: 0.5 },
      { start: 2 * QUARTER, width: QUARTER, count: 1, min: NaN, max: NaN, first: NaN, last: NaN, mean: NaN },
    ]);
    assert.deepStrictEqual(foldBuckets([], HOUR), []);
    assert.strictEqual(widthOf('15m'), QUARTER);
    assert.strictEqual(widthOf('1h'), HOUR);
    assert.throws(() => widthOf('7m'), RangeError);
  });

  it('a series of days (1.x): buckets folded here, every value in the reduced read, no rule', async () => {
    const days = new SpinalTimeSeries(50, -1, false);
    const t0 = new Date(Date.now()).setUTCHours(0, 0, 0, 0) - DAY;
    for (let i = 0; i < 30; i++) await days.push(i % 4, t0 + i * STEP);
    const values = await days.getFromIntervalTime(t0, t0 + DAY);
    sameBuckets(await days.getBuckets(t0, t0 + DAY), foldBuckets(values, QUARTER), '1.x');
    sameBuckets(await days.getBuckets(t0, t0 + DAY, '1h'), foldBuckets(values, HOUR), '1.x 1h');
    const read = await days.getFromIntervalTimeReduced(t0, t0 + DAY);
    assert.deepStrictEqual(read, { values, buckets: [], reduced: [] });
    sameBuckets((await days.getFromIntervalTimeReduced(t0, t0 + DAY, { resolution: 'buckets', step: '1h' })).buckets, foldBuckets(values, HOUR), 'read buckets');
    assert.deepStrictEqual(await days.getReducedSpans(), []);
    await assert.rejects(days.getRule(), /series of days \(1\.x\) has no rule/);
    await assert.rejects(days.setRule({ fullDays: 1 }), /series of days/);
  });

  describe('a series kept by a hub with the long retention (the connector stubbed)', () => {
    const TimeSeries: any = (<any>connector).TimeSeries;
    let saved: any;
    beforeEach(() => {
      saved = { has: TimeSeries.hasLongRetention, addMany: TimeSeries.addMany };
      TimeSeries.hasLongRetention = () => true;
    });
    afterEach(() => {
      TimeSeries.hasLongRetention = saved.has;
      TimeSeries.addMany = saved.addMany;
    });
    const fakeStore = (kind = 'number') => {
      const calls: any[] = [];
      const store: any = {
        kind, maxDay: -1, calls,
        setMaxDay(d: number) { this.maxDay = d; },
        async *rowsGen(s: number, e: number, o: any) {
          calls.push(['rowsGen', s, e, o]);
          yield { start: 0, width: o.step, count: 1, min: 1, max: 1, first: 1, last: 1, mean: 1 };
        },
        async read(s: number, e: number, o: any) {
          calls.push(['read', s, e, o]);
          return { values: [{ date: 5, value: 2 }], rows: [], reduced: [{ from: 0, to: 4, width: HOUR, form: 'buckets' }] };
        },
        async reducedSpans(s: number, e: number) { calls.push(['spans', s, e]); return []; },
        async getRule() { return { rule: null, neverReduced: false, followed: { reduced: true }, keptDays: -1 }; },
        async setRule(r: any) { calls.push(['setRule', r]); return { rule: r, neverReduced: false, followed: { reduced: true }, keptDays: -1 }; },
        range() { throw new Error('not used'); },
      };
      return store;
    };

    it('buckets, the reduced read and the rule go to the store', async () => {
      const store = fakeStore();
      const series: any = { store, maxDay: { get: () => -1 } };
      const buckets = await nativeBuckets(series, 0, 10, '1h');
      assert.deepStrictEqual(store.calls[0], ['rowsGen', 0, 10, { step: HOUR }]);
      assert.strictEqual(buckets.length, 1);
      const read = await nativeReducedRead(series, 0, 10, { resolution: 'raw' });
      assert.deepStrictEqual(store.calls[1], ['read', 0, 10, { resolution: 'raw', step: undefined }]);
      assert.deepStrictEqual(read, { values: [{ date: 5, value: 2 }], buckets: [], reduced: [{ from: 0, to: 4, width: HOUR, form: 'buckets' }] });
      await assert.rejects(nativeBuckets({ store: fakeStore('text') }, 0, 1), /a text series has no buckets/);
      assert.ok(hubHasLongRetention());
    });

    it('many series at once: one call of the connector, the values converted and rounded, the results in order', async () => {
      let given: any[] = [];
      TimeSeries.addMany = async (items: any[]) => {
        given = items;
        return items.map((it: any, k: number) =>
          k === 0 ? { taken: it.values.length, refused: 0, code: 0, reason: 'taken' }
            : { taken: 0, refused: it.values.length, code: 6, reason: 'reduced-day', error: new Error('reduced') });
      };
      const num = { store: fakeStore('number'), maxDay: { get: () => -1 } };
      const flag = { store: fakeStore('boolean'), maxDay: { get: () => -1 } };
      const inserted: any[] = [];
      const days = { maxDay: { get: () => 2 }, insert: async (v: any, d: any) => void inserted.push([v, d]) };
      const results = await nativeAddMany([
        { timeSeries: num, values: [{ date: 1, value: '2.5' }, { date: 2, value: true }] },
        { timeSeries: days, values: [{ date: 3, value: '7' }] },
        { timeSeries: flag, values: [{ date: 4, value: 'true' }, { date: 5, value: 0 }] },
      ]);
      assert.strictEqual(given.length, 2);
      assert.deepStrictEqual(given[0].values, [{ date: 1, value: 2.5 }, { date: 2, value: 1 }]);
      assert.deepStrictEqual(given[1].values, [{ date: 4, value: true }, { date: 5, value: false }]);
      assert.deepStrictEqual(inserted, [[7, 3]], 'a series of days: insert');
      assert.deepStrictEqual(results.map((r) => [r.taken, r.refused, r.code, r.reason]), [
        [2, 0, 0, 'taken'], [1, 0, 0, 'taken'], [0, 2, 6, 'reduced-day'],
      ]);
      assert.ok(results[2].error instanceof Error);
    });

    it('a hub without it: many series written one value at a time (insert), nothing batched', async () => {
      TimeSeries.hasLongRetention = () => false;
      TimeSeries.addMany = () => assert.fail('no B on such a hub');
      const inserted: any[] = [];
      const series = { store: fakeStore(), maxDay: { get: () => -1 }, insert: async (v: any, d: any) => void inserted.push([v, d]) };
      const [r] = await nativeAddMany([{ timeSeries: series, values: [{ date: 1, value: 1 }, { date: 2, value: 2 }] }]);
      assert.deepStrictEqual([r.taken, r.code, inserted.length], [2, 0, 2]);
    });
  });
});

(hubBinary && fs.existsSync(hubBinary) ? describe : describe.skip)('long retention of the series (real hub)', function () {
  this.timeout(600000);
  let dir: string, proc: ChildProcess, conn: any, port: number, password: string, stage2: boolean, offset: number;
  const realExit = process.exit;
  const freePort = () =>
    new Promise<number>((resolve) => {
      const server = net.createServer().listen(0, '127.0.0.1', () => {
        const p = (<net.AddressInfo>server.address()).port;
        server.close(() => resolve(p));
      });
    });
  const canConnect = (p: number) =>
    new Promise<boolean>((resolve) => {
      const socket = net.connect(p, '127.0.0.1');
      socket.once('connect', () => (socket.destroy(), resolve(true)));
      socket.once('error', () => resolve(false));
    });
  const log = () => fs.readFileSync(path.join(dir, 'hub.log'), 'latin1');
  /** starts the hub in dir; false when it does not take the options (an older hub) */
  async function start(env: Record<string, string>, args: string[]): Promise<boolean> {
    const out = fs.openSync(path.join(dir, 'hub.log'), 'a');
    proc = spawn(hubBinary, ['-b', 'html', '--db-file', 'memory/dump.db', '--db-dir', 'memory/data.db', '-p', String(port),
      '-q', String(await freePort()), '-t', '2', '-x', password, ...args], { cwd: dir, stdio: ['ignore', out, out], env: { ...process.env, ...env } });
    fs.closeSync(out);
    const startedAt = Date.now();
    while (!(await canConnect(port))) {
      if (proc.exitCode !== null) return false;
      if (Date.now() - startedAt > 20000) throw new Error('the hub did not start');
      await sleep(50);
    }
    conn = spinalCore.connect(`http://168:${password}@127.0.0.1:${port}/`);
    await new Promise((resolve, reject) => spinalCore.load(conn, '/__users__/admin', resolve, reject));
    return true;
  }
  async function stop(): Promise<void> {
    conn?.close?.();
    conn = undefined;
    if (proc && proc.exitCode === null && proc.signalCode === null) {
      const exited = new Promise((r) => proc.once('exit', r));
      proc.kill('SIGTERM');
      await exited;
    }
  }
  const store = (model: Model, p: string) =>
    new Promise<void>((resolve, reject) => spinalCore.store(conn, model, p, () => resolve(), reject));
  const load = (p: string) => new Promise<any>((resolve, reject) => spinalCore.load(conn, p, resolve, reject));
  /** the backup button of /etc/Status: the dump rewritten, the past days to memory/timeseries */
  async function rewrite(): Promise<void> {
    const etc: any = await (<any>conn).load('/etc');
    for (let i = 0; i < etc.length; i++) {
      if (etc[i].name.get() !== 'Status') continue;
      const status: any = await etc[i].load();
      const n = (log().match(/Backup creation end/g) || []).length;
      status.btn.backup.set(1);
      for (let k = 0; k < 600 && (log().match(/Backup creation end/g) || []).length === n; k++) await sleep(200);
      return;
    }
    throw new Error('no /etc/Status');
  }

  const value = (kind: string, d: number) => {
    const i = Math.floor(d / STEP);
    if (kind === 'number') return Math.round((20 + 5 * Math.sin(i / 40) + (i % 7) * 0.11) * 100) / 100;
    return Math.floor(i / 5) % 3 === 0;
  };
  let now: number;
  let sent: Record<string, SpinalDateValue<any>[]>;
  let series: Record<string, SpinalTimeSeries<any>>;

  before(async () => {
    tk.reset(); // the other test files freeze the clock when loaded: the hub and the connector need the real one
    (<any>process).exit = () => undefined;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'timeseries-long-'));
    fs.mkdirSync(path.join(dir, 'memory'));
    fs.mkdirSync(path.join(dir, 'html'));
    port = await freePort();
    password = Math.random().toString(36).slice(2, 14);
    offset = 1795525200000 - Date.now(); // 2026-11-24 13:00 UTC, as the hub's tests
    fs.writeFileSync(path.join(dir, 'clock'), `spinalhub-test-clock 1\n${offset}\n`);
    const clock = { SPINAL_TEST_CLOCK: path.join(dir, 'clock') };
    const off = ['--timeseries-native', '--timeseries-full-days', '3', '--timeseries-reduce', 'off', '--listen', '127.0.0.1'];
    if (!(await start(clock, off))) {
      // an older hub: as it is, with its series if it has them
      stage2 = false;
      if (!(await start({}, ['--timeseries-native']))) await start({}, []);
      return;
    }
    stage2 = hubHasLongRetention();
    if (!stage2) return;
    now = Math.floor((Date.now() + offset) / STEP) * STEP;
    const dates = Array.from({ length: (45 * DAY) / STEP + 1 }, (_, k) => now - 45 * DAY + k * STEP);
    series = { number: new SpinalTimeSeries(50, -1, true), boolean: new SpinalTimeSeries(50, -1, true, 'boolean') };
    await store(new Model(series), '/__users__/admin/long');
    sent = {};
    for (const kind of Object.keys(series)) sent[kind] = dates.map((date) => ({ date, value: value(kind, date) }));
    const results = await new SpinalServiceTimeseries().insertMany(
      Object.keys(series).map((kind) => ({ timeSeries: series[kind], values: sent[kind] })));
    assert.deepStrictEqual(results.map((r) => [r.taken, r.code]), [[dates.length, 0], [dates.length, 0]]);
    await rewrite();
    await stop();
    assert.ok(await start({ ...clock, SPINAL_TEST_REDUCE_PERIOD_MS: '500' },
      ['--timeseries-native', '--timeseries-full-days', '3', '--timeseries-reduce', '15m:10,1h', '--listen', '127.0.0.1']));
    const model = await load('/__users__/admin/long');
    series = { number: model.number, boolean: model.boolean };
  });

  after(async () => {
    await stop();
    process.exit = realExit;
    fs.rmSync(dir, { recursive: true, force: true });
    tk.freeze(1546532599592); // the time the other test files freeze at
  });

  const oldMonthDay = () => {
    const t = new Date(now - 10 * DAY);
    return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1) - 15 * DAY).setUTCHours(0, 0, 0, 0);
  };

  it('an older hub: buckets folded here, the rule refused (unsupported), many series one value at a time', async function () {
    if (stage2) return this.skip();
    const service = new SpinalServiceTimeseries();
    assert.strictEqual(service.hubHasLongRetention(), false);
    const id: string = SpinalGraphService.createNode({ name: 'temperature', type: 'BmsEndpoint' }, new Model());
    await store(SpinalGraphService.getRealNode(id), '/__users__/admin/temperature');
    const t0 = Date.now() - HOUR;
    const values = Array.from({ length: 40 }, (_, i) => ({ date: t0 + i * 60000, value: Math.round(i * 37 % 11) / 4 }));
    const [r] = await service.insertManyFromEndpoints([{ endpointNodeId: id, values }]);
    assert.deepStrictEqual([r.taken, r.code], [40, 0]);
    const ts = await service.getTimeSeries(id);
    let back: SpinalDateValue<any>[] = [];
    for (let k = 0; k < 100 && back.length < 40; k++, await sleep(100)) back = await ts.getFromIntervalTime(t0, Date.now());
    assert.deepStrictEqual(back.map((v) => [v.date, v.value]), values.map((v) => [v.date, v.value]));
    sameBuckets(await service.getBuckets(id, { start: t0, end: Date.now() }, '15m'), foldBuckets(values, QUARTER), 'folded here');
    const read = await service.getDataReduced(id, { start: t0, end: Date.now() });
    assert.strictEqual(read.values.length, 40);
    assert.deepStrictEqual(read.reduced, []);
    if (ts.isNative()) {
      await assert.rejects(ts.getRule(), (e: any) => e.code === 'unsupported' && /timeseries-batch/.test(e.message));
      await assert.rejects(service.getHubCounters(), (e: any) => e.code === 'unsupported');
    } else {
      await assert.rejects(ts.getRule(), /series of days/);
    }
  });

  it('the reducer at work; getFromIntervalTime unchanged (one point a bucket), the parts said', async function () {
    if (!stage2) return this.skip();
    const day2 = oldMonthDay();
    let spans: any[] = [];
    for (let k = 0; k < 480; k++, await sleep(250)) {
      spans = await series.number.getReducedSpans(day2, day2 + DAY - 1);
      if (spans.length > 0 && spans[0].width === HOUR) break;
    }
    assert.strictEqual(spans[0]?.width, HOUR, JSON.stringify(spans));
    await sleep(1500);
    assert.strictEqual((await series.number.getFromIntervalTime(day2, day2 + DAY - 1)).length, 24);
    const all = await series.number.getReducedSpans(now - 45 * DAY, now);
    assert.ok(all.some((s) => s.width === QUARTER) && all.some((s) => s.width === HOUR), JSON.stringify(all));
    assert.ok((await series.boolean.getReducedSpans(day2, day2 + DAY - 1)).every((s) => s.form === 'changes'));
  });

  it('getBuckets and getFromIntervalTimeReduced: equal to the values sent, folded here', async function () {
    if (!stage2) return this.skip();
    const start = now - 45 * DAY;
    const got = await series.number.getFromIntervalTimeReduced(start, now);
    for (const span of got.reduced) {
      const inSpan = got.buckets.filter((b) => b.start + b.width > span.from && b.start <= span.to);
      const from = Math.floor(span.from / span.width) * span.width;
      const to = Math.floor(span.to / span.width) * span.width + span.width - 1;
      sameBuckets(inSpan, foldBuckets(sent.number.filter((v) => v.date >= from && v.date <= to), span.width), `span ${span.width}`);
    }
    const inSpans = (d: number) => got.reduced.some((s) => d >= s.from && d <= s.to);
    assert.deepStrictEqual(got.values, sent.number.filter((v) => !inSpans(v.date)));
    assert.strictEqual(got.buckets.reduce((n, b) => n + b.count, 0) + got.values.length, sent.number.length);
    // hours over a reduced day, a day of 15 minutes, a full day
    for (const day of [oldMonthDay(), new Date(now - 16 * DAY).setUTCHours(0, 0, 0, 0), new Date(now - DAY).setUTCHours(0, 0, 0, 0)]) {
      sameBuckets(await series.number.getBuckets(day, day + DAY - 1, '1h'),
        foldBuckets(sent.number.filter((v) => v.date >= day && v.date < day + DAY), HOUR), `day ${new Date(day).toISOString()}`);
    }
    // booleans: the changes of a reduced day, at their dates
    const day2 = oldMonthDay();
    const flags = await series.boolean.getFromIntervalTimeReduced(day2, day2 + DAY - 1);
    const byDate = new Map(sent.boolean.map((v) => [v.date, v.value]));
    assert.ok(flags.values.length > 0);
    for (const v of flags.values) assert.strictEqual(v.value, byDate.get(v.date));
  });

  it('the rule, many endpoints at once (a reduced day refused), the counters read', async function () {
    if (!stage2) return this.skip();
    const service = new SpinalServiceTimeseries();
    const endpoint = async (name: string) => {
      const id: string = SpinalGraphService.createNode({ name, type: 'BmsEndpoint' }, new Model());
      await store(SpinalGraphService.getRealNode(id), `/__users__/admin/${name}`);
      return id;
    };
    const fast = await endpoint('fast');
    const mode = await endpoint('mode');
    const t = Date.now() + offset;
    const results = await service.insertManyFromEndpoints([
      { endpointNodeId: fast, values: [{ date: t - 2000, value: 1.234 }, { date: t - 1000, value: 2 }] },
      { endpointNodeId: mode, values: [{ date: t - 1000, value: 'heat' }] },
      { endpointNodeId: 'no-such-node', values: [{ date: t, value: 1 }] },
    ]);
    assert.deepStrictEqual(results.map((r) => [r.taken, r.code, r.reason]), [[2, 0, 'taken'], [1, 0, 'taken'], [0, -1, 'failed']]);
    assert.strictEqual(await service.getValueType(mode), 'text');
    const back = await service.getData(fast, { start: t - 3000, end: t });
    assert.deepStrictEqual(back.map((v) => v.value), [1.23, 2], 'rounded to 2 decimals as push');
    const state = await service.setRule(fast, { fullDays: 1, width1: '1m' });
    assert.deepStrictEqual(state.rule, { fullDays: 1, width1: 60000 });
    assert.strictEqual((await service.getRule(fast)).followed.width1, 60000);
    assert.strictEqual((await service.setRule(fast, null)).rule, null);
    const [late] = await service.insertMany([{ timeSeries: series.number, values: [{ date: oldMonthDay() + 1, value: 5 }] }]);
    assert.deepStrictEqual([late.code, late.reason], [6, 'reduced-day']);
    // the counters: what the hub wrote in /etc/Status (SpinalHub 982c8a4 does not refresh it after a rewrite by the
    // backup button and a restart, which this test does: their figures are checked by the connector's tests)
    const counters: any = await service.getHubCounters();
    assert.ok(counters === null || typeof counters.series === 'number', JSON.stringify(counters));
  });
});
