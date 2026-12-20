/*
 * Copyright 2026 SpinalCom - www.spinalcom.com
 *
 * This file is part of SpinalCore.
 *
 * Please read all of the following terms and conditions
 * of the Free Software license Agreement ("Agreement")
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

import * as tk from 'timekeeper';
import * as assert from 'assert';
import { SpinalTimeSeries, SpinalTimeSeriesArchiveDay, type SpinalDateValue } from '../../src';

const T0 = 1546532599592;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const D0 = new Date(T0).setUTCHours(0, 0, 0, 0);

/** the slots of a day as found on a deployment, counted in its length */
function writeSlots(day: SpinalTimeSeriesArchiveDay, slots: [number, number][]): void {
  const raw = <any>day;
  while (raw.lstDate.length < slots.length) {
    raw.lstDate.push(0);
    raw.lstValue.push(0);
  }
  slots.forEach(([date, value], idx) => raw.setLstVal(idx, date, value));
  day.length.set(slots.length);
}
const pairs = (points: SpinalDateValue[]) => points.map((p) => [p.date, p.value]);
const slots = (day: SpinalTimeSeriesArchiveDay) => Array.from({ length: day.getActualBufferSize() }, (_, i) => [(<any>day).lstDate[i].get(), (<any>day).lstValue[i].get()]);

describe('SpinalTimeSeriesArchiveDay entries dated 0', () => {
  after(() => tk.freeze(T0));

  it('are removed the first time the day is written, the values staying with their dates', () => {
    tk.freeze(D0 + 6 * HOUR);
    const day = new SpinalTimeSeriesArchiveDay(8);
    day.dateDay.set(D0);
    writeSlots(day, [
      [D0 + 1 * HOUR, 10],
      [0, 7],
      [D0 + 2 * HOUR, 20],
      [0, 0],
      [0, 3],
      [D0 + 3 * HOUR, 30],
    ]);
    day.push(40, D0 + 4 * HOUR);
    assert.deepStrictEqual(pairs(<any>[0, 1, 2, 3].map((i) => day.at(i))), [
      [D0 + 1 * HOUR, 10],
      [D0 + 2 * HOUR, 20],
      [D0 + 3 * HOUR, 30],
      [D0 + 4 * HOUR, 40],
    ]);
    assert.strictEqual(day.length.get(), 4);
    // the slots freed are empty
    assert.deepStrictEqual(slots(day).slice(4, 6), [[0, 0], [0, 0]]);
  });

  it('removeZeroDates tells how many it removed, insert removes them too', () => {
    const day = new SpinalTimeSeriesArchiveDay(8);
    day.dateDay.set(D0);
    writeSlots(day, [
      [0, 1],
      [D0 + 2 * HOUR, 20],
    ]);
    assert.strictEqual(day.insert(10, D0 + 1 * HOUR), true);
    assert.deepStrictEqual(pairs(<any>[0, 1].map((i) => day.at(i))), [
      [D0 + 1 * HOUR, 10],
      [D0 + 2 * HOUR, 20],
    ]);
    writeSlots(day, [[D0 + HOUR, 1], [0, 2], [0, 3]]);
    assert.strictEqual(day.removeZeroDates(), 2);
    assert.strictEqual(day.removeZeroDates(), 0);
  });
});

describe('SpinalTimeSeries day leaving the archive reused for the new day', () => {
  after(() => tk.freeze(T0));

  it('the oldest day becomes the new one, emptied, its buffer cut near what it used', async () => {
    const ts = new SpinalTimeSeries(50, 2);
    tk.freeze(D0 - 2 * DAY + HOUR);
    for (let i = 0; i < 120; i++) await ts.push(i, D0 - 2 * DAY + HOUR + i * 1000);
    const archive = await ts.getArchive();
    const old = await archive.getOrCreateArchiveAtDate(D0 - 2 * DAY);
    assert.strictEqual(old.getActualBufferSize(), 200);
    tk.freeze(D0 - DAY + HOUR);
    await ts.push(1, D0 - DAY + HOUR);
    // two days later: the first day leaves, the new day is it
    tk.freeze(D0 + 2 * HOUR);
    await ts.push(5, D0 + 2 * HOUR);
    const today = await archive.getOrCreateArchiveAtDate(D0);
    assert.strictEqual(today, old);
    assert.strictEqual(today.dateDay.get(), D0);
    assert.deepStrictEqual(pairs(<any>[today.at(0)]), [[D0 + 2 * HOUR, 5]]);
    assert.strictEqual(today.length.get(), 1);
    assert.strictEqual(today.getActualBufferSize(), 150);
    // the slots past length keep the old day's values (not sent again), never read
    assert.deepStrictEqual(slots(today)[1], [D0 - 2 * DAY + HOUR + 1000, 1]);
    assert.strictEqual(today.at(1), undefined);
    assert.deepStrictEqual(archive.getDates().get(), [D0 - DAY, D0]);
    const points = await ts.getFromIntervalTime(D0 - 3 * DAY, D0 + 3 * HOUR);
    assert.deepStrictEqual(pairs(points), [
      [D0 - DAY + HOUR, 1],
      [D0 + 2 * HOUR, 5],
    ]);
  });

  it('a reused day written out of order reads only its own values', async () => {
    const ts = new SpinalTimeSeries(50, 1);
    tk.freeze(D0 - DAY + HOUR);
    for (let i = 0; i < 30; i++) await ts.push(100 + i, D0 - DAY + HOUR + i * 1000);
    tk.freeze(D0 + 5 * HOUR);
    await ts.insert(3, D0 + 3 * HOUR);
    await ts.insert(1, D0 + 1 * HOUR);
    await ts.push(5, D0 + 5 * HOUR);
    await ts.insert(2, D0 + 2 * HOUR);
    const archive = await ts.getArchive();
    const day = await archive.getOrCreateArchiveAtDate(D0);
    const got = day.get();
    assert.deepStrictEqual([Array.from(got.date), Array.from(got.value)], [
      [D0 + HOUR, D0 + 2 * HOUR, D0 + 3 * HOUR, D0 + 5 * HOUR],
      [1, 2, 3, 5],
    ]);
    const points = await ts.getFromIntervalTime(D0 - 2 * DAY, D0 + 6 * HOUR);
    assert.deepStrictEqual(pairs(points), [[D0 + HOUR, 1], [D0 + 2 * HOUR, 2], [D0 + 3 * HOUR, 3], [D0 + 5 * HOUR, 5]]);
  });

  it('a day whose length goes past what was written skips the dates before the day', async () => {
    const ts = new SpinalTimeSeries(50, 1);
    tk.freeze(D0 - DAY + HOUR);
    for (let i = 0; i < 10; i++) await ts.push(100 + i, D0 - DAY + HOUR + i * 1000);
    tk.freeze(D0 + 3 * HOUR);
    await ts.push(1, D0 + HOUR);
    await ts.push(2, D0 + 2 * HOUR);
    const archive = await ts.getArchive();
    const day = await archive.getOrCreateArchiveAtDate(D0);
    // a length wrong by 5 (a reader that would not stop at length): the old values are not read
    day.length.set(7);
    // a value of the day after them is still read (skipped, not a stop)
    (<any>day).setLstVal(5, D0 + 2 * HOUR + 1000, 3);
    const got = day.get();
    assert.deepStrictEqual([Array.from(got.date), Array.from(got.value)], [[D0 + HOUR, D0 + 2 * HOUR, D0 + 2 * HOUR + 1000], [1, 2, 3]]);
    const points = await ts.getFromIntervalTime(D0 - 2 * DAY, D0 + 3 * HOUR);
    assert.deepStrictEqual(pairs(points), [[D0 + HOUR, 1], [D0 + 2 * HOUR, 2], [D0 + 2 * HOUR + 1000, 3]]);
  });

  it('two writes of the same new day at once: one day, the leaving one', async () => {
    const ts = new SpinalTimeSeries(50, 1);
    tk.freeze(D0 - DAY + HOUR);
    await ts.push(1, D0 - DAY + HOUR);
    const archive = await ts.getArchive();
    const old = await archive.getOrCreateArchiveAtDate(D0 - DAY);
    tk.freeze(D0 + 2 * HOUR);
    await Promise.all([ts.insert(2, D0 + HOUR), ts.insert(3, D0 + 2 * HOUR)]);
    assert.deepStrictEqual(archive.getDates().get(), [D0]);
    assert.strictEqual(await archive.getOrCreateArchiveAtDate(D0), old);
    const got = (await archive.getOrCreateArchiveAtDate(D0)).get();
    assert.deepStrictEqual([Array.from(got.date), Array.from(got.value)], [[D0 + HOUR, D0 + 2 * HOUR], [2, 3]]);
  });

  it('a series without a limit of days (maxDay -1) creates new days', async () => {
    const ts = new SpinalTimeSeries(50, -1);
    tk.freeze(D0 - 5 * DAY);
    await ts.push(1);
    const archive = await ts.getArchive();
    const old = await archive.getOrCreateArchiveAtDate(D0 - 5 * DAY);
    tk.freeze(D0 + HOUR);
    await ts.push(2);
    assert.notStrictEqual(await archive.getOrCreateArchiveAtDate(D0), old);
    assert.strictEqual(archive.getDates().length, 2);
  });
});
