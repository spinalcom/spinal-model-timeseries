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
import { SpinalTimeSeries } from '../../src/timeseries/SpinalTimeSeries';
import { SpinalServiceTimeseries } from '../../src/timeseries/SpinalServiceTimeseries';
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
const plain = (values: SpinalDateValue[]) => values.map((v) => [v.date, v.value]);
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

    // maxDay 0 keeps nothing, as 1.x
    await native.setConfig(50, 0);
    const startedAt = Date.now();
    while ((<any>native.store).count !== 0 && Date.now() - startedAt < 10000) await sleep(50);
    assert.strictEqual((<any>native.store).maxDay, 0);
    assert.deepStrictEqual(await native.getFromIntervalTime(0, Date.now() + DAY), []);
    assert.deepStrictEqual(await native.getCurrent(), { date: NaN, value: NaN });
  });
});
