import { Lst, Val } from 'spinal-core-connectorjs';
import type { SpinalDateValue } from '../interfaces/SpinalDateValue';
import { SpinalTimeSeriesArchiveDay } from './SpinalTimeSeriesArchiveDay';
export declare const DAY = 86400000;
/** the part of the TimeSeries model of spinal-core-connectorjs this library uses */
export interface NativeStore {
    maxDay: number;
    count: number;
    firstDate: number;
    lastDate: number;
    lastValue: number;
    insert(value: number, date?: number | string | Date): Promise<void>;
    add(values: SpinalDateValue[]): Promise<void>;
    range(start?: number | string | Date, end?: number | string | Date, options?: {
        lastBeforeStart?: boolean;
        limit?: number;
        startExcluded?: boolean;
    }): Promise<{
        values: SpinalDateValue[];
        more: boolean;
    }>;
    rangeGen(start?: number | string | Date, end?: number | string | Date, lastBeforeStart?: boolean): AsyncIterableIterator<SpinalDateValue>;
    figures(start: number | string | Date, end: number | string | Date, which: string[]): Promise<Record<string, number>>;
    days(start?: number | string | Date, end?: number | string | Date): Promise<{
        day: number;
        count: number;
    }[]>;
    setMaxDay(maxDay: number): void;
}
/**
 * The store of a series kept by the hub, undefined for a series of days (1.x). Throws when the series has a store
 * this connector cannot use (spinal-core-connectorjs before 2.7).
 */
export declare function storeOf(timeSeries: unknown): NativeStore | undefined;
/**
 * Whether the new series are created in the hub: the connector has the TimeSeries model and the hub names
 * "timeseries-native" (its series were converted, or it was started with --timeseries-native). Elsewhere the new
 * series stay series of days, which the programs not updated yet read.
 */
export declare function hubCreatesNative(): boolean;
export declare function newStore(maxDay: number): NativeStore;
export declare function timeOf(date: number | string | Date, what: string): number;
export declare function dayOf(time: number): number;
/** the retention of the series (its maxDay, the source of truth as in 1.x) given to the store before a write */
export declare function syncMaxDay(timeSeries: any, store: NativeStore): number;
/**
 * push and insert: the hub puts the value at its place (a date it has gets the new value). Resolves once the value is
 * queued, as 1.x once the model was changed: the values of a few ms go in one command, sent before any read of the
 * series, so a program pushing to many series one after the other does not wait for each.
 */
export declare function nativeAdd(timeSeries: any, store: NativeStore, value: number, date: number): Promise<void>;
export declare function nativeIntervalGen(store: NativeStore, start: number | string | Date, end: number | string | Date, includeLastBeforeStart: boolean): AsyncIterableIterator<SpinalDateValue>;
export declare function nativeInterval(store: NativeStore, start: number | string | Date, end: number | string | Date, includeLastBeforeStart: boolean): Promise<SpinalDateValue[]>;
/** the last value at or before a date, null if none (getLastTimeSeriesAtDate of 1.x) */
export declare function nativeLastAt(store: NativeStore, date: number | string | Date): Promise<SpinalDateValue>;
/** the last value of today (UTC), as 1.x getCurrent gave it: undefined if today has none */
export declare function nativeCurrent(timeSeries: any, store: NativeStore): Promise<SpinalDateValue>;
/**
 * The values of a UTC day in a SpinalTimeSeriesArchiveDay of their own (not in the hub: changing it changes nothing),
 * for the code reading days as 1.x gave them. Rejects as 1.x when the day has no value.
 */
export declare function nativeDay(store: NativeStore, date: number | string | Date): Promise<SpinalTimeSeriesArchiveDay>;
/** the UTC days with values, start of each, from start to end */
export declare function nativeDays(store: NativeStore, start?: number | string | Date, end?: number | string | Date): Promise<number[]>;
/**
 * What getArchive gives for a series kept by the hub: the reading methods of SpinalTimeSeriesArchive, through the
 * hub. getDates is the days at the time of getArchive (it was a list of the models). Writing goes through the series
 * (push, insert): the methods that created days refuse.
 */
export declare class NativeArchiveView {
    private store;
    initialBlockSize: Val;
    private dates;
    constructor(store: NativeStore, days: number[]);
    static of(store: NativeStore): Promise<NativeArchiveView>;
    getDates(): Lst<Val>;
    dateExist(date: number | string | Date): boolean;
    getFromIntervalTimeGen(start?: number | string | Date, end?: number | string | Date, includeLastBeforeStart?: boolean): AsyncIterableIterator<SpinalDateValue>;
    getFromIntervalTime(start: number | string | Date, end?: number | string | Date, includeLastBeforeStart?: boolean): Promise<SpinalDateValue[]>;
    getLastTimeSeriesAtDate(date: number | string | Date): Promise<SpinalDateValue>;
    getArchiveAtDate(date: number | string | Date): Promise<SpinalTimeSeriesArchiveDay>;
    getTodayArchive(): Promise<SpinalTimeSeriesArchiveDay>;
    getOrCreateArchiveAtDate(): Promise<SpinalTimeSeriesArchiveDay>;
    isAligned(): boolean;
    realign(): Promise<void>;
    /** the hub drops the days older than maxDay itself */
    purgeArchive(): void;
}
