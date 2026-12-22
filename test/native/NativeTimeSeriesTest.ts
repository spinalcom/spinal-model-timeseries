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

// A series kept by the hub gives what a series of days (1.x) gives, for the same values. Against a real hub:
//
//   SPINALHUB_BIN=/path/to/spinalhub (4.5.0 with timeseries) npm test

import * as assert from 'assert';
import { spawn, type ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import * as tk from 'timekeeper';
import { FileSystem, Model, spinalCore } from 'spinal-core-connectorjs';
import { SpinalGraphService } from 'spinal-env-viewer-graph-service';
import { SpinalTimeSeries } from '../../src/timeseries/SpinalTimeSeries';
import { SpinalServiceTimeseries } from '../../src/timeseries/SpinalServiceTimeseries';
import { durationsOf, valueAs } from '../../src/timeseries/native';
import type { SpinalDateValue } from '../../src/interfaces/SpinalDateValue';

const hubBinary = process.env.SPINALHUB_BIN;
const DAY = 86400000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const freePort = () =>
  new Promise<number>((resolve) => {
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = <net.AddressInfo>server.address();
      server.close(() => resolve(port));
    });
  });
const canConnect = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = net.connect(port, '127.0.0.1');
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('error', () => resolve(false));
  });
const plain = (values: SpinalDateValue<any>[]) => values.map((v) => [v.date, v.value]);
const store = (conn: any, model: Model, path: string) =>
  new Promise<void>((resolve, reject) => spinalCore.store(conn, model, path, () => resolve(), reject));
async function until(test: () => boolean | Promise<boolean>, ms = 10000): Promise<boolean> {
  const startedAt = Date.now();
  while (!(await test())) {
    if (Date.now() - startedAt > ms) return false;
    await sleep(50);
  }
  return true;
}
const near = (a: number, b: number) => a === b || (isNaN(a) && isNaN(b)) || Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

(hubBinary && fs.existsSync(hubBinary) ? describe : describe.skip)('series kept by the hub (real hub)', function () {
  this.timeout(120000);
  let dir: string, proc: ChildProcess, conn: any;
  const realExit = process.exit;

  before(async () => {
    tk.reset(); // the other test files freeze the clock when loaded: the hub and the connector need the real one
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'timeseries-native-'));
    fs.mkdirSync(path.join(dir, 'memory'));
    fs.mkdirSync(path.join(dir, 'html'));
    const port = await freePort();
    const password = Math.random().toString(36).slice(2, 14);
    proc = spawn(hubBinary, ['-b', 'html', '--db-file', 'memory/dump.db', '--db-dir', 'memory/data.db', '-p', String(port),
      '-q', String(await freePort()), '-t', '2', '-x', password, '--timeseries-native'], { cwd: dir, stdio: 'ignore' });
    const startedAt = Date.now();
    while (!(await canConnect(port))) {
      if (Date.now() - startedAt > 20000) throw new Error('the hub did not start');
      await sleep(50);
    }
    (<any>process).exit = () => undefined;
    conn = spinalCore.connect(`http://168:${password}@127.0.0.1:${port}/`);
    await new Promise((resolve, reject) => spinalCore.load(conn, '/__users__/admin', resolve, reject));
  });

  after(async () => {
    conn?.close?.();
    process.exit = realExit;
    if (proc && proc.exitCode === null) {
      const exited = new Promise((r) => proc.once('exit', r));
      proc.kill('SIGTERM');
      await exited;
    }
    fs.rmSync(dir, { recursive: true, force: true });
    tk.freeze(1546532599592); // the time the other test files freeze at
  });

  it('creates the new series in the hub when the hub names timeseries-native', () => {
    assert.ok((<any>FileSystem.get_inst())._hub_has('timeseries-native'));
    assert.ok(new SpinalTimeSeries().isNative());
    assert.ok(!new SpinalTimeSeries(50, 2, false).isNative());
  });

  it('gives the values, the current value, the days and the figures of 1.x', async () => {
    const native = new SpinalTimeSeries(50, -1);
    const days = new SpinalTimeSeries(50, -1, false);
    assert.ok(native.isNative() && native.archive === undefined);
    await new Promise<void>((resolve, reject) =>
      spinalCore.store(conn, new Model({ native, days }), '/__users__/admin/ts', () => resolve(), reject)
    );

    const today = new Date().setUTCHours(0, 0, 0, 0);
    const values: [number, number][] = [];
    for (let i = 0; i < 200; i++) values.push([today - 2 * DAY + i * 900000, Math.round(Math.sin(i / 7) * 100) / 10]);
    values.push([today + 1000, -3], [today + 2000, 4.5]);
    for (const [date, value] of values) {
      await native.push(value, date);
      await days.push(value, date);
    }
    // a value pushed late (older than the last one), a date given twice (the last value kept)
    await native.push(7, today - DAY + 450000);
    await days.push(7, today - DAY + 450000);
    await native.insert(8, today + 1000);
    await days.insert(8, today + 1000);

    const ranges: [number, number, boolean][] = [
      [0, Date.now() + DAY, false],
      [today - DAY, today - 1, false],
      [today - DAY + 100, today + 1500, true], // the last value before start, from the day before
      [today - DAY + 450000, today + 1000, true], // a value at start: none before it
      [today - 10 * DAY, today - 9 * DAY, true],
      [today + 5000, today + DAY, true], // nothing in the range, the last one before
    ];
    for (const [s, e, before] of ranges) {
      const want = plain(await days.getFromIntervalTime(s, e, before));
      assert.deepStrictEqual(plain(await native.getFromIntervalTime(s, e, before)), want, `range ${s - today} ${e - today} ${before}`);
      const gen: SpinalDateValue[] = [];
      for await (const v of await native.getFromIntervalTimeGen(s, e, before)) gen.push(v);
      assert.deepStrictEqual(plain(gen), want, `generator ${s - today} ${e - today} ${before}`);
    }

    assert.deepStrictEqual(await native.getCurrent(), await days.getCurrent());
    const day = (await days.getDataOfDay(today - DAY)).get();
    const nativeDay = (await native.getDataOfDay(today - DAY)).get();
    assert.deepStrictEqual(Array.from(nativeDay.date), Array.from(day.date));
    assert.deepStrictEqual(Array.from(nativeDay.value), Array.from(day.value));
    await assert.rejects(native.getDataOfDay(today - 9 * DAY));
    assert.deepStrictEqual(await native.getDays(), await days.getDays());
    assert.deepStrictEqual(await native.getDays(today - DAY, today), [today - DAY, today]);
    const dates = (await native.getArchive()).getDates();
    assert.deepStrictEqual(dates.get(), await days.getDays());

    // the figures: computed by the hub for one, here for the other
    const service = new SpinalServiceTimeseries();
    const interval = { start: today - DAY - 3600000, end: today + 1500 };
    for (const figure of ['getMean', 'getMeanWithoutNegativeValues', 'getIntegral', 'getMax', 'getMin', 'getSum']) {
      (<any>service).getTimeSeries = async () => days;
      const want = await (<any>service)[figure]('endpoint', interval);
      (<any>service).getTimeSeries = async () => native;
      const got = await (<any>service)[figure]('endpoint', interval);
      assert.ok(near(got, want), `${figure}: hub ${got}, 1.x ${want}`);
    }

    // the time per value: computed by the hub for one, here for the other
    for (const [s, e] of [[today - DAY + 100, today + 1500], [today - 3 * DAY, today + 1500], [today + 1000, today + 1000]]) { // ending before now: "now" differs by a ms
      assert.deepStrictEqual(await native.getDurations(s, e), await days.getDurations(s, e), `durations ${s - today} ${e - today}`);
    }

    // maxDay 0 keeps nothing, as 1.x
    await native.setConfig(50, 0);
    const startedAt = Date.now();
    while ((<any>native.store).count !== 0 && Date.now() - startedAt < 10000) await sleep(50);
    assert.strictEqual((<any>native.store).maxDay, 0);
    assert.deepStrictEqual(await native.getFromIntervalTime(0, Date.now() + DAY), []);
    assert.deepStrictEqual(await native.getCurrent(), { date: NaN, value: NaN });
  });
  it('reads the last hours / 24 hours with the methods taken off the service (as the viewer and spinaltwin call them)', async () => {
    const native = new SpinalTimeSeries(50, -1);
    await new Promise<void>((resolve, reject) =>
      spinalCore.store(conn, new Model({ native }), '/__users__/admin/ts-unbound', () => resolve(), reject)
    );
    const now = Date.now();
    await native.push(1, now - 30 * 3600000);
    await native.push(2, now - 5 * 3600000);
    await native.push(3, now - 1000);
    const service = new SpinalServiceTimeseries();
    // the apps keep these in a table and call func(timeseries, n): `this` is not the service
    const lastHours = service.getDataFromLastHours;
    const last24 = service.getDataFromLast24Hours;
    const read = async (gen: AsyncIterableIterator<SpinalDateValue>) => {
      const out: number[] = [];
      for await (const v of gen) out.push(<number>v.value);
      return out;
    };
    assert.deepStrictEqual(await read(await lastHours.call([], native, 1)), [3]);
    assert.deepStrictEqual(await read(await lastHours.call(undefined, native, 6)), [2, 3]);
    assert.deepStrictEqual(await read(await last24.call([], native)), [2, 3]);
  });

  it('keeps texts: values, current value, time per value; numbers given become their text', async () => {
    const texts = new SpinalTimeSeries<string>(50, -1, undefined, 'text');
    assert.ok(texts.isNative());
    assert.strictEqual(texts.getValueType(), 'text');
    await store(conn, new Model({ texts }), '/__users__/admin/texts');
    const t0 = Date.now() - 60000;
    const words = ['auto', 'manual, step 2', 'auto', 'défaut : 100 % & "x"'];
    for (const [i, word] of words.entries()) await texts.push(word, t0 + i * 10000);
    await texts.push(<any>42, t0 + 40000);
    const values = await texts.getFromIntervalTime(t0, Date.now());
    assert.deepStrictEqual(values.map((v) => v.value), [...words, '42']);
    assert.deepStrictEqual(await texts.getCurrent(), { date: t0 + 40000, value: '42' });
    assert.deepStrictEqual(await texts.getDurations(t0, t0 + 50000), [
      { value: '42', duration: 10000 },
      { value: 'auto', duration: 20000 },
      { value: 'défaut : 100 % & "x"', duration: 10000 },
      { value: 'manual, step 2', duration: 10000 },
    ]);
    // the same as computed here from the values
    assert.deepStrictEqual(
      await texts.getDurations(t0 + 5000, t0 + 50000),
      durationsOf(await texts.getFromIntervalTime(t0 + 5000, t0 + 50000, true), t0 + 5000, t0 + 50000)
    );
    await assert.rejects(texts.getDataOfDay(t0), /text series/);

    // the number figures refuse a text series
    const service = new SpinalServiceTimeseries();
    (<any>service).getTimeSeries = async () => texts;
    await assert.rejects(service.getMean('endpoint', { start: t0, end: Date.now() }), /text series has no mean/);
    assert.deepStrictEqual(await service.getDurations('endpoint', { start: t0, end: t0 + 50000 }), await texts.getDurations(t0, t0 + 50000));
    assert.strictEqual(await service.getValueType('endpoint'), 'text');
  });

  it('keeps booleans: true / false back, numbers and "true" / "false" converted, figures on 1 / 0', async () => {
    const flags = new SpinalTimeSeries<boolean>(50, -1, undefined, 'boolean');
    assert.strictEqual(flags.getValueType(), 'boolean');
    await store(conn, new Model({ flags }), '/__users__/admin/flags');
    const t0 = Date.now() - 60000;
    await flags.push(true, t0);
    await flags.push(<any>0, t0 + 10000);
    await flags.push(<any>'true', t0 + 30000);
    await flags.push(<any>'false', t0 + 40000);
    await flags.push(<any>2, t0 + 45000);
    const values = await flags.getFromIntervalTime(t0, Date.now());
    assert.deepStrictEqual(values.map((v) => v.value), [true, false, true, false, true]);
    assert.deepStrictEqual(await flags.getDurations(t0, t0 + 50000), [
      { value: false, duration: 25000 },
      { value: true, duration: 25000 },
    ]);
    const day = (await flags.getDataOfDay(t0)).get();
    assert.deepStrictEqual(Array.from(day.value).slice(-5), [1, 0, 1, 0, 1]);
    const service = new SpinalServiceTimeseries();
    (<any>service).getTimeSeries = async () => flags;
    assert.strictEqual(await service.getSum('endpoint', { start: t0, end: t0 + 50000 }), 3);
    assert.strictEqual(await service.getMax('endpoint', { start: t0, end: t0 + 50000 }), 1);
  });

  it('pushFromEndpoint: a new series takes the type of the value, a series keeps its type', async () => {
    const service = new SpinalServiceTimeseries();
    const endpoint = async (name: string) => {
      const id: string = SpinalGraphService.createNode({ name, type: 'BmsEndpoint' }, new Model());
      await store(conn, SpinalGraphService.getRealNode(id), `/__users__/admin/${name}`);
      return id;
    };
    const mode = await endpoint('mode');
    const alarm = await endpoint('alarm');
    const temperature = await endpoint('temperature');
    assert.ok(await service.pushFromEndpoint(mode, 'heat'));
    assert.ok(await service.pushFromEndpoint(alarm, false));
    assert.ok(await service.pushFromEndpoint(temperature, 21.5));
    await sleep(5); // a date given twice keeps the last value
    assert.ok(await service.pushFromEndpoint(mode, 3)); // a text series: '3'
    assert.ok(await service.pushFromEndpoint(alarm, 1)); // a boolean series: true
    assert.ok(await service.pushFromEndpoint(temperature, '22.5')); // a number series: 22.5
    await sleep(5);
    assert.ok(await service.pushFromEndpoint(temperature, true)); // 1

    assert.strictEqual(await service.getValueType(mode), 'text');
    assert.strictEqual(await service.getValueType(alarm), 'boolean');
    assert.strictEqual(await service.getValueType(temperature), 'number');
    const interval = { start: Date.now() - 60000, end: Date.now() + 1000 };
    assert.deepStrictEqual((await service.getData<string>(mode, interval)).map((v) => v.value), ['heat', '3']);
    assert.deepStrictEqual((await service.getData<boolean>(alarm, interval)).map((v) => v.value), [false, true]);
    assert.deepStrictEqual((await service.getData(temperature, interval)).map((v) => v.value), [21.5, 22.5, 1]);

    // the series is in the hub: another program loading the endpoint reads it
    const series = await service.getTimeSeries(mode);
    assert.ok(series.isNative());
    assert.ok(await until(() => (<any>series.store).count === 2), `count ${(<any>series.store).count}`);
  });

  it('rounds to 2 decimals by default, as the endpoint attribute "timeSeries decimals" says, and so does the hub', async () => {
    const { attributeService } = require('spinal-env-viewer-plugin-documentation-service');
    const service = new SpinalServiceTimeseries();
    const id: string = SpinalGraphService.createNode({ name: 'rounded', type: 'BmsEndpoint' }, new Model());
    const node = SpinalGraphService.getRealNode(id);
    await store(conn, node, '/__users__/admin/rounded');
    const t0 = Date.now() - 10000;
    assert.ok(await service.insertFromEndpoint(id, 21.346, t0));
    const series = await service.getTimeSeries(id);
    const hubStore = <any>series.store;
    assert.ok(await until(() => hubStore.decimals === 2), `decimals of the node ${hubStore.decimals}`);
    // a program writing to the node directly is rounded by the hub (once the change of the node reached it)
    await hubStore.insert(1.23456, t0 + 1000);
    // in the hub before the decimals change: a change of the node goes before the values still queued
    assert.ok(await until(() => hubStore.count === 2), `count ${hubStore.count}`);
    await attributeService.addAttributeByCategoryName(node, 'default', 'timeSeries decimals', 'none');
    assert.ok(await service.insertFromEndpoint(id, 3.14159, t0 + 2000));
    assert.ok(await until(() => hubStore.decimals === -1), `decimals after none ${hubStore.decimals}`);
    await sleep(100);
    assert.ok(await service.insertFromEndpoint(id, 2.71828, t0 + 3000));
    assert.ok(await until(() => hubStore.count === 4), `count ${hubStore.count}`);
    const got = (await service.getData(id, { start: t0 - 1, end: Date.now() })).map((v) => v.value);
    assert.deepStrictEqual(got, [21.35, 1.23, 3.14159, 2.71828]);
  });
});

describe('time series values of another type, time per value (no hub)', () => {
  it('converts a value to the type of the series', () => {
    assert.strictEqual(valueAs(true, 'number'), 1);
    assert.strictEqual(valueAs('12.5', 'number'), 12.5);
    assert.ok(Number.isNaN(<number>valueAs('', 'number')));
    assert.ok(Number.isNaN(<number>valueAs('heat', 'number')));
    assert.strictEqual(valueAs(0, 'boolean'), false);
    assert.strictEqual(valueAs(-3, 'boolean'), true);
    assert.strictEqual(valueAs(' False ', 'boolean'), false);
    assert.strictEqual(valueAs('1', 'boolean'), true);
    assert.ok(Number.isNaN(<number>valueAs('maybe', 'boolean')));
    assert.ok(Number.isNaN(<number>valueAs(NaN, 'boolean')));
    assert.strictEqual(valueAs(3, 'text'), '3');
    assert.strictEqual(valueAs(false, 'text'), 'false');
  });

  it('gives how long each value held, as the hub does', () => {
    const v = (date: number, value: any) => ({ date, value });
    const now = 1000000;
    // the value before start counts from start, the last one holds up to end
    assert.deepStrictEqual(durationsOf([v(0, 'b'), v(100, 'a'), v(150, 'b')], 50, 200, now), [
      { value: 'a', duration: 50 },
      { value: 'b', duration: 100 },
    ]);
    // up to now if end is later; NaN last; 0 and -0 together
    assert.deepStrictEqual(durationsOf([v(10, NaN), v(20, 0), v(30, -0), v(40, 5)], 10, 2 * now, now), [
      { value: 0, duration: 20 },
      { value: 5, duration: now - 40 },
      { value: NaN, duration: 10 },
    ]);
    // a value dated after now holds up to it; a value at the end held no time
    assert.deepStrictEqual(durationsOf([v(now - 10, true), v(now + 10, false)], 0, now + 10, now), [{ value: true, duration: 20 }]);
    assert.deepStrictEqual(durationsOf([], 0, 10, now), []);
    assert.deepStrictEqual(durationsOf([v(5, 1)], 10, 5, now), []);
  });
});
