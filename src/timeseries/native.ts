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

import * as connector from 'spinal-core-connectorjs';
import { FileSystem, Lst, Val } from 'spinal-core-connectorjs';
import type { SpinalDateValue } from '../interfaces/SpinalDateValue';
import { SpinalTimeSeriesConfig } from '../SpinalTimeSeriesConfig';
import { SpinalTimeSeriesArchiveDay } from './SpinalTimeSeriesArchiveDay';

/*
 * Series kept by the hub (SpinalHub 4.5.0 "timeseries", docs/feature-timeseries.md): the SpinalTimeSeries holds a
 * `store` (the TimeSeries model of spinal-core-connectorjs 2.7) in place of the archive of days. The functions below
 * read the series through it, with the results the archive gave. They only use model fields: the series may be an
 * instance of an older copy of SpinalTimeSeries (connectorjs keeps the first class registered under a name).
 */

export const DAY = 86400000;
/** the last date a Date can hold: the start of a range that gives the last value */
const MAX_DATE = 8.64e15;

/** the part of the TimeSeries model of spinal-core-connectorjs this library uses */
export interface NativeStore {
  maxDay: number;
  count: number;
  firstDate: number;
  lastDate: number;
  lastValue: number;
  insert(value: number, date?: number | string | Date): Promise<void>;
  add(values: SpinalDateValue[]): Promise<void>;
  range(
    start?: number | string | Date,
    end?: number | string | Date,
    options?: { lastBeforeStart?: boolean; limit?: number; startExcluded?: boolean }
  ): Promise<{ values: SpinalDateValue[]; more: boolean }>;
  rangeGen(
    start?: number | string | Date,
    end?: number | string | Date,
    lastBeforeStart?: boolean
  ): AsyncIterableIterator<SpinalDateValue>;
  figures(start: number | string | Date, end: number | string | Date, which: string[]): Promise<Record<string, number>>;
  days(start?: number | string | Date, end?: number | string | Date): Promise<{ day: number; count: number }[]>;
  setMaxDay(maxDay: number): void;
}

function connectorTimeSeries(): (new (maxDay?: number) => NativeStore) | undefined {
  return (<any>connector).TimeSeries;
}

/**
 * The store of a series kept by the hub, undefined for a series of days (1.x). Throws when the series has a store
 * this connector cannot use (spinal-core-connectorjs before 2.7).
 */
export function storeOf(timeSeries: unknown): NativeStore | undefined {
  const store = (<any>timeSeries)?.store;
  if (store === undefined || store === null) return undefined;
  if (typeof store.range !== 'function') {
    throw new Error('this time series is kept by the hub: spinal-core-connectorjs 2.7 or later is needed to read it');
  }
  return store;
}

/**
 * Whether the new series are created in the hub: the connector has the TimeSeries model and the hub names
 * "timeseries-native" (its series were converted, or it was started with --timeseries-native). Elsewhere the new
 * series stay series of days, which the programs not updated yet read.
 */
export function hubCreatesNative(): boolean {
  if (!connectorTimeSeries()) return false;
  const fs: any = (<any>FileSystem).get_inst?.();
  return !!fs && typeof fs._hub_has === 'function' && fs._hub_has('timeseries-native');
}

export function newStore(maxDay: number): NativeStore {
  const TimeSeries = connectorTimeSeries();
  if (!TimeSeries) throw new Error('spinal-core-connectorjs 2.7 or later is needed for a series kept by the hub');
  return new TimeSeries(maxDay);
}

export function timeOf(date: number | string | Date, what: string): number {
  const time = typeof date === 'number' ? date : new Date(date).getTime();
  if (isNaN(time)) throw `the value '${what}' [${date}] is not a valid date`;
  return time;
}

export function dayOf(time: number): number {
  return new Date(time).setUTCHours(0, 0, 0, 0);
}

/** the retention of the series (its maxDay, the source of truth as in 1.x) given to the store before a write */
export function syncMaxDay(timeSeries: any, store: NativeStore): number {
  const maxDay = typeof timeSeries.maxDay?.get === 'function' ? timeSeries.maxDay.get() : SpinalTimeSeriesConfig.MAX_DAY;
  if (store.maxDay !== maxDay) store.setMaxDay(maxDay);
  return maxDay;
}

/**
 * push and insert: the hub puts the value at its place (a date it has gets the new value). Resolves once the value is
 * queued, as 1.x once the model was changed: the values of a few ms go in one command, sent before any read of the
 * series, so a program pushing to many series one after the other does not wait for each.
 */
export async function nativeAdd(timeSeries: any, store: NativeStore, value: number, date: number): Promise<void> {
  if (syncMaxDay(timeSeries, store) === 0) return; // 1.x keeps nothing either
  void store.insert(value, date);
}

export async function* nativeIntervalGen(
  store: NativeStore,
  start: number | string | Date,
  end: number | string | Date,
  includeLastBeforeStart: boolean
): AsyncIterableIterator<SpinalDateValue> {
  const s = timeOf(start, 'start');
  const e = timeOf(end, 'end');
  for await (const value of store.rangeGen(s, e, includeLastBeforeStart)) yield value;
}

export async function nativeInterval(
  store: NativeStore,
  start: number | string | Date,
  end: number | string | Date,
  includeLastBeforeStart: boolean
): Promise<SpinalDateValue[]> {
  const out: SpinalDateValue[] = [];
  for await (const value of nativeIntervalGen(store, start, end, includeLastBeforeStart)) out.push(value);
  return out;
}

/** the last value at or before a date, null if none (getLastTimeSeriesAtDate of 1.x) */
export async function nativeLastAt(store: NativeStore, date: number | string | Date): Promise<SpinalDateValue> {
  const time = timeOf(date, 'date');
  const page = await store.range(time, time, { lastBeforeStart: true, limit: 1 });
  return page.values.length > 0 ? page.values[page.values.length - 1] : null;
}

/** the last value of today (UTC), as 1.x getCurrent gave it: undefined if today has none */
export async function nativeCurrent(timeSeries: any, store: NativeStore): Promise<SpinalDateValue> {
  if (timeSeries.maxDay?.get() === 0) return { date: NaN, value: NaN };
  const today = dayOf(Date.now());
  const last = await nativeLastAt(store, today + DAY - 1);
  return last && dayOf(last.date) === today ? last : undefined;
}

/**
 * The values of a UTC day in a SpinalTimeSeriesArchiveDay of their own (not in the hub: changing it changes nothing),
 * for the code reading days as 1.x gave them. Rejects as 1.x when the day has no value.
 */
export async function nativeDay(store: NativeStore, date: number | string | Date): Promise<SpinalTimeSeriesArchiveDay> {
  const day = dayOf(timeOf(date, 'date'));
  const values = await nativeInterval(store, day, day + DAY - 1, false);
  if (values.length === 0) throw new Error(`Date '${date}' not found.`);
  const archive = new SpinalTimeSeriesArchiveDay(values.length);
  archive.dateDay.set(day);
  for (const v of values) archive.push(v.value, v.date);
  return archive;
}

/** the UTC days with values, start of each, from start to end */
export async function nativeDays(
  store: NativeStore,
  start: number | string | Date = 0,
  end: number | string | Date = MAX_DATE
): Promise<number[]> {
  return (await store.days(timeOf(start, 'start'), timeOf(end, 'end'))).map((d) => d.day);
}

/**
 * What getArchive gives for a series kept by the hub: the reading methods of SpinalTimeSeriesArchive, through the
 * hub. getDates is the days at the time of getArchive (it was a list of the models). Writing goes through the series
 * (push, insert): the methods that created days refuse.
 */
export class NativeArchiveView {
  public initialBlockSize: Val;
  private dates: Lst<Val>;

  constructor(private store: NativeStore, days: number[]) {
    this.initialBlockSize = new Val(SpinalTimeSeriesConfig.INIT_BLOCK_SIZE);
    this.dates = new Lst(days);
  }

  public static async of(store: NativeStore): Promise<NativeArchiveView> {
    return new NativeArchiveView(store, await nativeDays(store));
  }

  public getDates(): Lst<Val> {
    return this.dates;
  }

  public dateExist(date: number | string | Date): boolean {
    const day = dayOf(timeOf(date, 'date'));
    for (let idx = 0; idx < this.dates.length; idx += 1) {
      if (this.dates[idx].get() === day) return true;
    }
    return false;
  }

  public getFromIntervalTimeGen(
    start: number | string | Date = 0,
    end: number | string | Date = Date.now(),
    includeLastBeforeStart: boolean = false
  ): AsyncIterableIterator<SpinalDateValue> {
    return nativeIntervalGen(this.store, start, end, includeLastBeforeStart);
  }

  public getFromIntervalTime(
    start: number | string | Date,
    end: number | string | Date = Date.now(),
    includeLastBeforeStart: boolean = false
  ): Promise<SpinalDateValue[]> {
    return nativeInterval(this.store, start, end, includeLastBeforeStart);
  }

  public getLastTimeSeriesAtDate(date: number | string | Date): Promise<SpinalDateValue> {
    return nativeLastAt(this.store, date);
  }

  public getArchiveAtDate(date: number | string | Date): Promise<SpinalTimeSeriesArchiveDay> {
    return nativeDay(this.store, date);
  }

  public getTodayArchive(): Promise<SpinalTimeSeriesArchiveDay> {
    return nativeDay(this.store, Date.now());
  }

  public getOrCreateArchiveAtDate(): Promise<SpinalTimeSeriesArchiveDay> {
    return Promise.reject(new Error('this time series is kept by the hub: add values with push or insert'));
  }

  public isAligned(): boolean {
    return true;
  }

  public realign(): Promise<void> {
    return Promise.resolve();
  }

  /** the hub drops the days older than maxDay itself */
  public purgeArchive(): void {}
}
