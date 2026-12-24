import { Model, Ptr, type Val, type Str } from 'spinal-core-connectorjs';
import type { SpinalDateDuration, SpinalDateValue } from '../interfaces/SpinalDateValue';
import type { SpinalTimeSeriesValue, SpinalTimeSeriesValueType } from '../interfaces/SpinalTimeSeriesValueType';
import { SpinalTimeSeriesArchive } from './SpinalTimeSeriesArchive';
import { SpinalTimeSeriesArchiveDay } from './SpinalTimeSeriesArchiveDay';
import { type NativeStore } from './native';
import type { SpinalTimeSeriesBucket, SpinalTimeSeriesReducedRead, SpinalTimeSeriesReducedSpan, SpinalTimeSeriesRule, SpinalTimeSeriesRuleState } from '../interfaces/SpinalTimeSeriesLong';
/**
 * @class SpinalTimeSeries
 * @property {Str} id
 * @property {Val} maxDay
 * @property {Ptr<SpinalTimeSeriesArchive>} archive
 * @property {Ptr<SpinalTimeSeriesArchiveDay>} currentArchive
 * @property {TimeSeries} store the values kept by the hub (2.0): in place of archive and currentArchive
 * @template V the values: numbers, or booleans or texts for a series kept by the hub (getValueType)
 * @extends {Model}
 */
export declare class SpinalTimeSeries<V extends SpinalTimeSeriesValue = number> extends Model {
    /**
     * @static
     * @type {string}
     * @memberof SpinalTimeSeries
     */
    static relationName: string;
    /**
     * @static
     * @type {string}
     * @memberof SpinalTimeSeries
     */
    static nodeTypeName: string;
    id: Str;
    currentArchive: Ptr<SpinalTimeSeriesArchiveDay>;
    archive: Ptr<SpinalTimeSeriesArchive>;
    /** a series kept by the hub (SpinalHub 4.5.0 timeseries): its values, with no archive of days */
    store?: NativeStore;
    archiveProm: Promise<SpinalTimeSeriesArchive>;
    private dayCache;
    private loadPtrDictionary;
    /**
     * @type {Val} number of days to keep, default 2 days
     * ```
     * < 0 = keep infinitly
     * 0 = no timeseries
     * > 0 = nbr of day to keep
     * ```
     * @memberof SpinalTimeSeries
     */
    maxDay: Val;
    /**
     * Creates an instance of SpinalTimeSeries.
     * @param {number} [initialBlockSize=SpinalTimeSeriesConfig.INIT_BLOCK_SIZE]
     * @param {number} [maxDay=SpinalTimeSeriesConfig.MAX_DAY] number of days to keep, default 2 days
     * ```
     * < 0 = keep infinitly
     * 0 = no timeseries
     * > 0 = nbr of day to keep
     * ```
     * @param {boolean} [native] kept by the hub (a `store`, no archive of days); by default when the hub names
     * "timeseries-native" (its series were converted, or it runs with --timeseries-native)
     * @param {SpinalTimeSeriesValueType} [valueType='number'] 'boolean' or 'text': a series kept by the hub (only the
     * hub keeps them), by default when the hub names "timeseries-types"; throws if it does not
     * @memberof SpinalTimeSeries
     */
    constructor(initialBlockSize?: number, maxDay?: number, native?: boolean, valueType?: SpinalTimeSeriesValueType);
    /**
     * @param {(number|string|Date)} [start=0]
     * @param {(number|string|Date)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue<V>>>}
     * @memberof SpinalTimeSeries
     */
    getFromIntervalTimeGen(start?: number | string | Date, end?: number | string | Date, includeLastBeforeStart?: boolean): Promise<AsyncIterableIterator<SpinalDateValue<V>>>;
    /**
     * @param {(number|string|Date)} [start=0]
     * @param {(number|string|Date)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<SpinalDateValue<V>[]>}
     * @memberof SpinalTimeSeries
     */
    getFromIntervalTime(start?: number | string | Date, end?: number | string | Date, includeLastBeforeStart?: boolean): Promise<SpinalDateValue<V>[]>;
    /**
     * @returns {Promise<SpinalDateValue>}
     * @memberof SpinalTimeSeries
     */
    getCurrent(): Promise<SpinalDateValue<V>>;
    setConfig(initialBlockSize: number, maxDay: number): Promise<void>;
    /**
     * Adds a value at the end of the timeseries.
     *
     * The date defaults to the moment push is called, not to the moment the
     * value is stored : when the archive of the day has to be loaded first, the
     * hub may take long to answer (or be down), and the value keeps its time.
     * A value of another type than the series' is converted (see getValueType): a number series takes a boolean as
     * 1 / 0 and a text as its number, a boolean series a number as true but 0, a text series anything as its text.
     * @param {V} value
     * @param {(number|string|Date)} [date=Date.now()] the time of the measure
     * @return {*}  {Promise<void>}
     * @memberof SpinalTimeSeries
     */
    push(value: V, date?: number | string | Date): Promise<void>;
    /**
     * @param {V} value converted as push does
     * @returns {Promise<void>}
     * @memberof SpinalTimeSeries
     */
    insert(value: V, date: number | string | Date): Promise<void>;
    /**
     * @param {(number | string | Date)} date
     * @returns {Promise<SpinalTimeSeriesArchiveDay>}
     * @memberof SpinalTimeSeries
     */
    getDataOfDay(date: number | string | Date): Promise<SpinalTimeSeriesArchiveDay>;
    /** whether the series is kept by the hub (a `store`), not as days of models */
    isNative(): boolean;
    /** what the series holds: numbers (always for a series of days), booleans or texts */
    getValueType(): SpinalTimeSeriesValueType;
    /**
     * How long each value held from start to end, in ms, sorted by value: the time in each state of a boolean or text
     * series (or of a number series holding a few values). The value before start counts from start; the last one holds
     * up to end, or now if earlier.
     */
    getDurations(start: number | string | Date, end?: number | string | Date): Promise<SpinalDateDuration<V>[]>;
    /**
     * Buckets of `width` ms (default 15 minutes; '15m', '1h' or ms, dividing a day) from start to end: count, min, max,
     * first, last, mean of the values of each. On a hub keeping the past reduced, folded by the hub, its buckets where
     * it reduced (never narrower than them); for a series of days or on an older hub, folded here from the values. A
     * text series has none.
     */
    getBuckets(start: number | string | Date, end?: number | string | Date, width?: number | string): Promise<SpinalTimeSeriesBucket[]>;
    /**
     * The range as the hub keeps it, said as such: the values where it has them, the buckets where it reduced the past
     * (numbers), the changes where it kept them (booleans, texts: given as values), and the parts reduced. resolution
     * 'raw': the values at full resolution only; 'buckets': buckets over the whole range (step: their width). A series
     * of days or a hub that reduces nothing: every value, no part reduced. getFromIntervalTime is unchanged: on a
     * reduced range it gives one point per bucket (the last value, at its date), and getReducedSpans says where.
     */
    getFromIntervalTimeReduced(start: number | string | Date, end?: number | string | Date, options?: {
        resolution?: 'auto' | 'raw' | 'buckets';
        step?: number | string;
    }): Promise<SpinalTimeSeriesReducedRead<V>>;
    /** the parts of the range the hub keeps reduced, in date order (none for a series of days or on an older hub) */
    getReducedSpans(start?: number | string | Date, end?: number | string | Date): Promise<SpinalTimeSeriesReducedSpan[]>;
    /** the rule of the series kept by the hub, the levels it follows, the days kept */
    getRule(): Promise<SpinalTimeSeriesRuleState>;
    /**
     * Gives the series kept by the hub its own rule (e.g. `{ fullDays: 1, width1: '1m' }`, `{ neverReduced: true }`);
     * resolves once the hub follows it, rejects when it refused it (the series keeps its rule). The maxDay of the series
     * is not part of it.
     */
    setRule(rule: SpinalTimeSeriesRule): Promise<SpinalTimeSeriesRuleState>;
    /** the hub's rule again */
    clearRule(): Promise<SpinalTimeSeriesRuleState>;
    /** the rule, the levels followed and the counters of the series (values added, refused, segments by width) */
    getInfo(): Promise<any>;
    /**
     * The UTC days with values (the start of each), sorted, from start to end: what `getArchive().getDates()` listed,
     * for both kinds of series.
     */
    getDays(start?: number | string | Date, end?: number | string | Date): Promise<number[]>;
    /**
     * @returns {Promise<SpinalTimeSeriesArchive>}
     * @memberof SpinalTimeSeries
     */
    getArchive(): Promise<SpinalTimeSeriesArchive>;
    /**
     * @returns {Promise<SpinalTimeSeriesArchiveDay>}
     * @memberof SpinalTimeSeries
     */
    getCurrentDay(): Promise<SpinalTimeSeriesArchiveDay>;
    /**
     * The archive of the day of a date, created if needed. The last one is kept
     * at hand : consecutive pushes do not look for it again.
     */
    private getDayArchive;
    /**
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue<V>>>}
     * @memberof SpinalTimeSeries
     */
    getDataFromYesterday(): Promise<AsyncIterableIterator<SpinalDateValue<V>>>;
    /**
     * @alias getDataFromLastDays(1)
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue<V>>>}
     * @memberof SpinalTimeSeries
     */
    getDataFromLast24Hours(): Promise<AsyncIterableIterator<SpinalDateValue<V>>>;
    /**
     * @param {number} [numberOfHours=1]
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue<V>>>}
     * @memberof SpinalTimeSeries
     */
    getDataFromLastHours(numberOfHours?: number): Promise<AsyncIterableIterator<SpinalDateValue<V>>>;
    /**
     * @param {number} [numberOfDays=1]
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue<V>>>}
     * @memberof SpinalTimeSeries
     */
    getDataFromLastDays(numberOfDays?: number): Promise<AsyncIterableIterator<SpinalDateValue<V>>>;
}
