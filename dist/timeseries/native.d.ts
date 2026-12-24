import { Lst, Val } from 'spinal-core-connectorjs';
import type { SpinalDateDuration, SpinalDateValue } from '../interfaces/SpinalDateValue';
import type { SpinalTimeSeriesValue, SpinalTimeSeriesValueType } from '../interfaces/SpinalTimeSeriesValueType';
import type { SpinalTimeSeriesAddResult, SpinalTimeSeriesBucket, SpinalTimeSeriesReducedRead, SpinalTimeSeriesReducedSpan, SpinalTimeSeriesRule, SpinalTimeSeriesRuleState } from '../interfaces/SpinalTimeSeriesLong';
import { SpinalTimeSeriesArchiveDay } from './SpinalTimeSeriesArchiveDay';
export declare const DAY = 86400000;
/** the part of the TimeSeries model of spinal-core-connectorjs this library uses */
export interface NativeStore {
    maxDay: number;
    /** numbers, booleans or texts (spinal-core-connectorjs 2.7 with timeseries-types; none before: numbers) */
    kind?: SpinalTimeSeriesValueType;
    count: number;
    firstDate: number;
    lastDate: number;
    lastValue: SpinalTimeSeriesValue;
    insert(value: SpinalTimeSeriesValue, date?: number | string | Date): Promise<void>;
    add(values: SpinalDateValue<any>[]): Promise<void>;
    range(start?: number | string | Date, end?: number | string | Date, options?: {
        lastBeforeStart?: boolean;
        limit?: number;
        startExcluded?: boolean;
    }): Promise<{
        values: SpinalDateValue<any>[];
        more: boolean;
    }>;
    rangeGen(start?: number | string | Date, end?: number | string | Date, lastBeforeStart?: boolean): AsyncIterableIterator<SpinalDateValue<any>>;
    figures(start: number | string | Date, end: number | string | Date, which: string[]): Promise<Record<string, number>>;
    days(start?: number | string | Date, end?: number | string | Date): Promise<{
        day: number;
        count: number;
    }[]>;
    durations?(start: number | string | Date, end: number | string | Date): Promise<SpinalDateDuration<any>[]>;
    setMaxDay(maxDay: number): void;
    /** the decimals the hub rounds to (spinal-core-connectorjs with timeseries-decimals; none before) */
    decimals?: number;
    setDecimals?(decimals: number): void;
    read?(start: number, end: number, options?: {
        resolution?: 'auto' | 'raw' | 'buckets';
        step?: number | string;
    }): Promise<{
        values: SpinalDateValue<any>[];
        rows: SpinalTimeSeriesBucket[];
        reduced: SpinalTimeSeriesReducedSpan[];
    }>;
    rowsGen?(start: number, end: number, options?: {
        step?: number | string;
    }): AsyncIterableIterator<SpinalTimeSeriesBucket>;
    reducedSpans?(start: number, end: number): Promise<SpinalTimeSeriesReducedSpan[]>;
    getRule?(): Promise<SpinalTimeSeriesRuleState>;
    setRule?(rule: SpinalTimeSeriesRule): Promise<SpinalTimeSeriesRuleState>;
    clearRule?(): Promise<SpinalTimeSeriesRuleState>;
    info?(): Promise<any>;
}
/**
 * value rounded to decimals as the hub does (SpinalHub TimeSeries::round_to): half away from zero; -1, NaN, the
 * infinities and numbers too large to have decimals as they are; never -0
 */
export declare function roundTo(value: number, decimals: number): number;
/** the decimals the numbers written to the series keep from now on; given to its store on a hub that rounds */
export declare function setSeriesDecimals(timeSeries: object, decimals: number): void;
/** a number written to the series, rounded to its decimals (other values, or a series with none set: as they are) */
export declare function roundForSeries<T>(timeSeries: object, value: T): T;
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
/** whether the hub keeps booleans and texts in its series, and the time each value held (feature timeseries-types) */
export declare function hubHasTypes(): boolean;
export declare function newStore(maxDay: number, valueType?: SpinalTimeSeriesValueType): NativeStore;
/** the type of the values of a series: numbers for a series of days (1.x) */
export declare function valueTypeOf(timeSeries: unknown): SpinalTimeSeriesValueType;
/** the type of series a value asks for */
export declare function valueTypeFor(value: unknown): SpinalTimeSeriesValueType;
/**
 * A value given to a series of another type: a number series takes a boolean as 1 / 0 and a text as its number (NaN
 * if it is not one), a boolean series takes a number as true but 0 and the texts "true" / "false" (or a number), a
 * text series takes anything as its text.
 */
export declare function valueAs(value: unknown, valueType: SpinalTimeSeriesValueType): SpinalTimeSeriesValue;
export declare function timeOf(date: number | string | Date, what: string): number;
export declare function dayOf(time: number): number;
/** the retention of the series (its maxDay, the source of truth as in 1.x) given to the store before a write */
export declare function syncMaxDay(timeSeries: any, store: NativeStore): number;
/**
 * push and insert: the hub puts the value at its place (a date it has gets the new value). Resolves once the value is
 * queued, as 1.x once the model was changed: the values of a few ms go in one command, sent before any read of the
 * series, so a program pushing to many series one after the other does not wait for each.
 */
export declare function nativeAdd(timeSeries: any, store: NativeStore, value: unknown, date: number): Promise<void>;
export declare function nativeIntervalGen(store: NativeStore, start: number | string | Date, end: number | string | Date, includeLastBeforeStart: boolean): AsyncIterableIterator<SpinalDateValue<any>>;
export declare function nativeInterval(store: NativeStore, start: number | string | Date, end: number | string | Date, includeLastBeforeStart: boolean): Promise<SpinalDateValue<any>[]>;
/** the last value at or before a date, null if none (getLastTimeSeriesAtDate of 1.x) */
export declare function nativeLastAt(store: NativeStore, date: number | string | Date): Promise<SpinalDateValue<any>>;
/** the last value of today (UTC), as 1.x getCurrent gave it: undefined if today has none */
export declare function nativeCurrent(timeSeries: any, store: NativeStore): Promise<SpinalDateValue<any>>;
/**
 * The values of a UTC day in a SpinalTimeSeriesArchiveDay of their own (not in the hub: changing it changes nothing),
 * for the code reading days as 1.x gave them. Rejects as 1.x when the day has no value.
 */
export declare function nativeDay(store: NativeStore, date: number | string | Date): Promise<SpinalTimeSeriesArchiveDay>;
/** the UTC days with values, start of each, from start to end */
export declare function nativeDays(store: NativeStore, start?: number | string | Date, end?: number | string | Date): Promise<number[]>;
/** how long each value held from start to end, computed by the hub */
export declare function nativeDurations(store: NativeStore, start: number | string | Date, end: number | string | Date): Promise<SpinalDateDuration<any>[]>;
/**
 * How long each value held from start to end, as the hub computes it, from the values of the range with the last one
 * before start (getFromIntervalTime(start, end, true)): the value before start counts from start, the last one holds
 * up to end, or now if earlier (a value dated after now: up to it); a value that held no time is left out. Sorted by
 * value (NaN last), false before true, texts in their order.
 */
export declare function durationsOf<V extends SpinalTimeSeriesValue>(values: SpinalDateValue<V>[], start: number, end: number, now?: number): SpinalDateDuration<V>[];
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
    getFromIntervalTimeGen(start?: number | string | Date, end?: number | string | Date, includeLastBeforeStart?: boolean): AsyncIterableIterator<SpinalDateValue<any>>;
    getFromIntervalTime(start: number | string | Date, end?: number | string | Date, includeLastBeforeStart?: boolean): Promise<SpinalDateValue<any>[]>;
    getLastTimeSeriesAtDate(date: number | string | Date): Promise<SpinalDateValue<any>>;
    getArchiveAtDate(date: number | string | Date): Promise<SpinalTimeSeriesArchiveDay>;
    getTodayArchive(): Promise<SpinalTimeSeriesArchiveDay>;
    getOrCreateArchiveAtDate(): Promise<SpinalTimeSeriesArchiveDay>;
    isAligned(): boolean;
    realign(): Promise<void>;
    /** the hub drops the days older than maxDay itself */
    purgeArchive(): void;
}
/** the default width of the buckets: 15 minutes */
export declare const BUCKET_WIDTH = 900000;
/**
 * Whether the hub keeps the past of its series reduced and takes their rules and B (it names "timeseries-batch") and
 * the connector reads it (TimeSeries.hasLongRetention).
 */
export declare function hubHasLongRetention(): boolean;
/** a width of buckets in ms ('15m', '1h', '900s', '500ms' or ms), dividing a day */
export declare function widthOf(width: number | string): number;
/**
 * The values folded into buckets of `width` ms as the hub folds them (count with the NaN, min / max / first / last /
 * mean of the others; a boolean 1 / 0), in date order: for a series of days (1.x) and a hub without the long retention.
 */
export declare function foldBuckets(values: SpinalDateValue<any>[], width: number): SpinalTimeSeriesBucket[];
/**
 * The buckets of `width` ms from start to end: folded by the hub (its buckets where it reduced, never narrower than
 * them) on a hub with the long retention, folded here from the values elsewhere (a series of days, an older hub or
 * connector). A text series has none.
 */
export declare function nativeBuckets(timeSeries: unknown, start: number | string | Date, end: number | string | Date, width?: number | string): Promise<SpinalTimeSeriesBucket[]>;
/**
 * The range as the hub keeps it: the values where it has them, the buckets where it reduced, the parts reduced
 * (resolution 'raw': the values at full resolution only; 'buckets': buckets over the whole range, of `step` ms). A
 * series of days or an older hub: every value (no part reduced), or the values folded here for 'buckets'.
 */
export declare function nativeReducedRead(timeSeries: unknown, start: number | string | Date, end: number | string | Date, options?: {
    resolution?: 'auto' | 'raw' | 'buckets';
    step?: number | string;
}): Promise<SpinalTimeSeriesReducedRead<any>>;
/** the parts of the range the hub keeps reduced; none for a series of days or on an older hub (it reduces nothing) */
export declare function nativeReducedSpans(timeSeries: unknown, start?: number | string | Date, end?: number | string | Date): Promise<SpinalTimeSeriesReducedSpan[]>;
export declare function nativeGetRule(timeSeries: unknown): Promise<SpinalTimeSeriesRuleState>;
export declare function nativeSetRule(timeSeries: unknown, rule: SpinalTimeSeriesRule): Promise<SpinalTimeSeriesRuleState>;
export declare function nativeClearRule(timeSeries: unknown): Promise<SpinalTimeSeriesRuleState>;
export declare function nativeInfo(timeSeries: unknown): Promise<any>;
/** the counters of the time series of the hub (null until written; the connector's error on an older hub) */
export declare function hubTimeSeriesCounters(): Promise<any>;
/**
 * Adds the values of many series: one command B a group on a hub with the long retention (the values converted and
 * rounded as push does), the result of each item; elsewhere each value inserted as insert does (taken: all of them).
 * The series of days (1.x) are written as insert does too.
 */
export declare function nativeAddMany(items: {
    timeSeries: any;
    values: SpinalDateValue<any>[];
}[]): Promise<SpinalTimeSeriesAddResult[]>;
