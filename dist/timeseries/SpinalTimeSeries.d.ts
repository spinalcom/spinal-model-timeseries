import { Model, Ptr, type Val, type Str } from 'spinal-core-connectorjs';
import { SpinalDateValue } from '../interfaces/SpinalDateValue';
import { SpinalTimeSeriesArchive } from './SpinalTimeSeriesArchive';
import { SpinalTimeSeriesArchiveDay } from './SpinalTimeSeriesArchiveDay';
import { type NativeStore } from './native';
/**
 * @class SpinalTimeSeries
 * @property {Str} id
 * @property {Val} maxDay
 * @property {Ptr<SpinalTimeSeriesArchive>} archive
 * @property {Ptr<SpinalTimeSeriesArchiveDay>} currentArchive
 * @property {TimeSeries} store the values kept by the hub (2.0): in place of archive and currentArchive
 * @extends {Model}
 */
export declare class SpinalTimeSeries extends Model {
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
     * @memberof SpinalTimeSeries
     */
    constructor(initialBlockSize?: number, maxDay?: number, native?: boolean);
    /**
     * @param {(number|string|Date)} [start=0]
     * @param {(number|string|Date)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalTimeSeries
     */
    getFromIntervalTimeGen(start?: number | string | Date, end?: number | string | Date, includeLastBeforeStart?: boolean): Promise<AsyncIterableIterator<SpinalDateValue>>;
    /**
     * @param {(number|string|Date)} [start=0]
     * @param {(number|string|Date)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<SpinalDateValue[]>}
     * @memberof SpinalTimeSeries
     */
    getFromIntervalTime(start?: number | string | Date, end?: number | string | Date, includeLastBeforeStart?: boolean): Promise<SpinalDateValue[]>;
    /**
     * @returns {Promise<SpinalDateValue>}
     * @memberof SpinalTimeSeries
     */
    getCurrent(): Promise<SpinalDateValue>;
    setConfig(initialBlockSize: number, maxDay: number): Promise<void>;
    /**
     * Adds a value at the end of the timeseries.
     *
     * The date defaults to the moment push is called, not to the moment the
     * value is stored : when the archive of the day has to be loaded first, the
     * hub may take long to answer (or be down), and the value keeps its time.
     * @param {number} value
     * @param {(number|string|Date)} [date=Date.now()] the time of the measure
     * @return {*}  {Promise<void>}
     * @memberof SpinalTimeSeries
     */
    push(value: number, date?: number | string | Date): Promise<void>;
    /**
     * @param {number} value
     * @returns {Promise<void>}
     * @memberof SpinalTimeSeries
     */
    insert(value: number, date: number | string | Date): Promise<void>;
    /**
     * @param {(number | string | Date)} date
     * @returns {Promise<SpinalTimeSeriesArchiveDay>}
     * @memberof SpinalTimeSeries
     */
    getDataOfDay(date: number | string | Date): Promise<SpinalTimeSeriesArchiveDay>;
    /** whether the series is kept by the hub (a `store`), not as days of models */
    isNative(): boolean;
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
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalTimeSeries
     */
    getDataFromYesterday(): Promise<AsyncIterableIterator<SpinalDateValue>>;
    /**
     * @alias getDataFromLastDays(1)
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalTimeSeries
     */
    getDataFromLast24Hours(): Promise<AsyncIterableIterator<SpinalDateValue>>;
    /**
     * @param {number} [numberOfHours=1]
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalTimeSeries
     */
    getDataFromLastHours(numberOfHours?: number): Promise<AsyncIterableIterator<SpinalDateValue>>;
    /**
     * @param {number} [numberOfDays=1]
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalTimeSeries
     */
    getDataFromLastDays(numberOfDays?: number): Promise<AsyncIterableIterator<SpinalDateValue>>;
}
