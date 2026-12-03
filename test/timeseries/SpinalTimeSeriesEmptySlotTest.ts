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
import { TypedArray_Float64 } from 'spinal-core-connectorjs';
import {
  SpinalTimeSeries,
  SpinalTimeSeriesArchiveDay,
  type SpinalDateValue,
} from '../../src';

// the time the other test files freeze at
const T0 = 1546532599592;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const D0 = new Date(T0).setUTCHours(0, 0, 0, 0);
const PREV = D0 - DAY;

/**
 * Writes the slots of a day as found on a deployment : an empty slot is a
 * date 0 with a value 0, counted in the length of the day.
 */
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

/** yesterday ends on an empty slot, today has one in the middle and one at the end */
async function timeSeriesWithEmptySlots(): Promise<SpinalTimeSeries> {
  const ts = new SpinalTimeSeries(50, -1);
  const archive = await ts.getArchive();
  writeSlots(await archive.getOrCreateArchiveAtDate(PREV), [
    [PREV + 20 * HOUR, 5],
    [0, 0],
  ]);
  writeSlots(await archive.getOrCreateArchiveAtDate(D0), [
    [D0 + 1 * HOUR, 10],
    [D0 + 2 * HOUR, 20],
    [D0 + 3 * HOUR, 30],
    [0, 0],
    [D0 + 4 * HOUR, 40],
    [D0 + 5 * HOUR, 50],
    [0, 0],
  ]);
  return ts;
}

describe('SpinalTimeSeries empty slots (date 0, value 0)', () => {
  let ts: SpinalTimeSeries;
  beforeEach(async () => {
    tk.freeze(D0 + 6 * HOUR);
    ts = await timeSeriesWithEmptySlots();
  });
  after(() => tk.freeze(T0));

  it('getFromIntervalTime leaves them out', async () => {
    const points = await ts.getFromIntervalTime(PREV, D0 + 6 * HOUR);
    assert.deepStrictEqual(pairs(points), [
      [PREV + 20 * HOUR, 5],
      [D0 + 1 * HOUR, 10],
      [D0 + 2 * HOUR, 20],
      [D0 + 3 * HOUR, 30],
      [D0 + 4 * HOUR, 40],
      [D0 + 5 * HOUR, 50],
    ]);
  });

  it('includeLastBeforeStart gives the last real value, not the empty slot before start', async () => {
    const start = D0 + 3.5 * HOUR;
    const points = await ts.getFromIntervalTime(start, D0 + 6 * HOUR, true);
    assert.deepStrictEqual(pairs(points), [
      [D0 + 3 * HOUR, 30],
      [D0 + 4 * HOUR, 40],
      [D0 + 5 * HOUR, 50],
    ]);
  });

  it('includeLastBeforeStart gives the last real value of the previous day', async () => {
    const start = D0 + 0.5 * HOUR;
    const points = await ts.getFromIntervalTime(start, D0 + 1.5 * HOUR, true);
    assert.deepStrictEqual(pairs(points), [
      [PREV + 20 * HOUR, 5],
      [D0 + 1 * HOUR, 10],
    ]);
  });

  it('includeLastBeforeStart through the generator', async () => {
    const gen = await ts.getFromIntervalTimeGen(D0 + 3.5 * HOUR, D0 + 4.5 * HOUR, true);
    const points: SpinalDateValue[] = [];
    for await (const point of gen) points.push(point);
    assert.deepStrictEqual(pairs(points), [
      [D0 + 3 * HOUR, 30],
      [D0 + 4 * HOUR, 40],
    ]);
  });

  it('getLastTimeSeriesAtDate skips them', async () => {
    const archive = await ts.getArchive();
    assert.deepStrictEqual(
      await archive.getLastTimeSeriesAtDate(D0 + 3.5 * HOUR),
      { date: D0 + 3 * HOUR, value: 30 }
    );
    assert.deepStrictEqual(
      await archive.getLastTimeSeriesAtDate(D0 + 6 * HOUR),
      { date: D0 + 5 * HOUR, value: 50 }
    );
  });

  it('getCurrent gives the last real value', async () => {
    assert.deepStrictEqual(await ts.getCurrent(), { date: D0 + 5 * HOUR, value: 50 });
  });

  it('the arrays of a day leave them out', async () => {
    const day = await ts.getDataOfDay(D0);
    assert.deepStrictEqual(day.get(), {
      dateDay: D0,
      date: [1, 2, 3, 4, 5].map((h) => D0 + h * HOUR),
      value: [10, 20, 30, 40, 50],
    });
  });

  it('the arrays of a day in the old format (TypedArray) leave them out', () => {
    const day = new SpinalTimeSeriesArchiveDay();
    day.dateDay.set(D0);
    const old = (data: number[]) => new TypedArray_Float64(data.length, Float64Array.from(data));
    day.mod_attr('lstDate', old([D0 + HOUR, 0, D0 + 2 * HOUR, 0, 0]));
    day.mod_attr('lstValue', old([10, 0, 20, 0, 0]));
    day.length.set(4);
    const arrays = day.get();
    assert.deepStrictEqual(Array.from(arrays.date), [D0 + HOUR, D0 + 2 * HOUR]);
    assert.deepStrictEqual(Array.from(arrays.value), [10, 20]);
  });

  it('reads a day of an older copy of the class, with only length and get(index)', async () => {
    const archive = await ts.getArchive();
    const day = await archive.getArchiveAtDate(D0);
    // what an older class has : no method added since
    const older = { length: day.length, get: (idx: number) => day.get(idx) };
    (<any>archive).itemLoadedDictionary.set(D0, Promise.resolve(older));
    assert.deepStrictEqual(
      await archive.getLastTimeSeriesAtDate(D0 + 3.5 * HOUR),
      { date: D0 + 3 * HOUR, value: 30 }
    );
  });

  it('a push after them is read with the others', async () => {
    tk.freeze(D0 + 6 * HOUR);
    await ts.push(60);
    const points = await ts.getFromIntervalTime(D0, D0 + 7 * HOUR);
    assert.deepStrictEqual(points.map((p) => p.value), [10, 20, 30, 40, 50, 60]);
  });
});
