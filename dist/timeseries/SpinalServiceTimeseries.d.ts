import { SpinalTimeSeries } from './SpinalTimeSeries';
import type { TimeSeriesIntervalDate } from '../interfaces/TimeSeriesIntervalDate';
import type { SpinalDateDuration, SpinalDateValue } from '../interfaces/SpinalDateValue';
import type { SpinalTimeSeriesValue, SpinalTimeSeriesValueType } from '../interfaces/SpinalTimeSeriesValueType';
import type { SpinalTimeSeriesAddResult, SpinalTimeSeriesBucket, SpinalTimeSeriesReducedRead, SpinalTimeSeriesRule, SpinalTimeSeriesRuleState } from '../interfaces/SpinalTimeSeriesLong';
type EndpointId = string;
/**
 * @class SpinalServiceTimeseries
 */
export declare class SpinalServiceTimeseries {
    private timeSeriesDictionnary;
    private configAppliers;
    /**
     *Creates an instance of SpinalServiceTimeseries.
     * @memberof SpinalServiceTimeseries
     */
    constructor();
    /**
     * Adds the value at the time of the call, in the series of the endpoint, created if needed. On a hub that keeps the
     * series (timeseries-native), a new series takes the type of the value: a text gives a text series, a boolean a
     * boolean series. Elsewhere, and in a series that exists, the value takes the type of the series: a boolean is 1 / 0
     * in a number series, a text its number (NaN if it is not one); see SpinalTimeSeries.push.
     * @param {EndpointId} endpointNodeId
     * @param {(number|boolean|string)} value
     * @returns {Promise<boolean>}
     * @memberof SpinalServiceTimeseries
     */
    pushFromEndpoint(endpointNodeId: EndpointId, value: number | boolean | string): Promise<boolean>;
    /**
     * As pushFromEndpoint, at a given date.
     * @param {EndpointId} endpointNodeId
     * @param {(number|boolean|string)} value
     * @param {(number|string|Date)} date
     * @returns {Promise<boolean>}
     * @memberof SpinalServiceTimeseries
     */
    insertFromEndpoint(endpointNodeId: EndpointId, value: number | boolean | string, date: number | string | Date): Promise<boolean>;
    /**
     * Adds values to the series of many endpoints at once, each created if needed (its type from its first value, as
     * insertFromEndpoint). On a hub keeping the past reduced (hubHasLongRetention), the values of the series kept by
     * the hub go as one command B a group and the result of each item says what the hub took and why it refused the
     * rest (reason: 'wrong-kind', 'over-rate', 'over-disk-budget', 'reduced-day', ...). Elsewhere each value is
     * inserted as insertFromEndpoint does. An endpoint whose series cannot be had: code -1, reason 'failed'.
     */
    insertManyFromEndpoints(items: {
        endpointNodeId: EndpointId;
        values: SpinalDateValue<number | boolean | string>[];
    }[]): Promise<(SpinalTimeSeriesAddResult & {
        endpointNodeId: EndpointId;
    })[]>;
    /**
     * insertManyFromEndpoints for series at hand: the values of each series (converted and rounded as insert does), in
     * one command B a group on a hub with the long retention; the result of each item.
     */
    insertMany(items: {
        timeSeries: SpinalTimeSeries<any>;
        values: SpinalDateValue<number | boolean | string>[];
    }[]): Promise<SpinalTimeSeriesAddResult[]>;
    /** whether the hub keeps the past of its series reduced, and takes rules and batches (SpinalHub "timeseries-batch") */
    hubHasLongRetention(): boolean;
    /**
     * Buckets of the series of the endpoint over the interval (see SpinalTimeSeries.getBuckets): folded by the hub on a
     * hub with the long retention, here elsewhere.
     */
    getBuckets(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate, width?: number | string): Promise<SpinalTimeSeriesBucket[]>;
    /** the values and buckets of the series of the endpoint as the hub keeps them (SpinalTimeSeries.getFromIntervalTimeReduced) */
    getDataReduced<V extends SpinalTimeSeriesValue = number>(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate, options?: {
        resolution?: 'auto' | 'raw' | 'buckets';
        step?: number | string;
    }): Promise<SpinalTimeSeriesReducedRead<V>>;
    /** the rule of the series of the endpoint (a series kept by the hub) */
    getRule(endpointNodeId: EndpointId): Promise<SpinalTimeSeriesRuleState>;
    /** gives the series of the endpoint its own rule (SpinalTimeSeries.setRule); null: the hub's rule again */
    setRule(endpointNodeId: EndpointId, rule: SpinalTimeSeriesRule | null): Promise<SpinalTimeSeriesRuleState>;
    /** the counters of the time series of the hub (/etc/Status, written once a minute; null until then) */
    getHubCounters(): Promise<any>;
    /**
     * @param {EndpointId} endpointNodeId
     * @returns {Promise<boolean>}
     * @memberof SpinalServiceTimeseries
     */
    hasTimeSeries(endpointNodeId: EndpointId): Promise<boolean>;
    /**
     * Also sets the time series `maxDay` and decimals from the endpoint attributes
     * "timeSeries maxDay" and "timeSeries decimals" on each call (see
     * getConfigApplier), whoever loaded the time series first.
     * @param {EndpointId} endpointNodeId
     * @param {SpinalTimeSeriesValueType} [valueType='number'] the type of a series created, on a hub that keeps the
     * series (timeseries-native): elsewhere a new series holds numbers. A series that exists keeps its type.
     * @returns {Promise<SpinalTimeSeries>}
     * @memberof SpinalServiceTimeseries
     */
    getOrCreateTimeSeries(endpointNodeId: EndpointId, valueType?: SpinalTimeSeriesValueType): Promise<SpinalTimeSeries<any>>;
    private loadOrCreateTimeSeries;
    /** keeps a timeseries loading, forgets it if it fails : the next call tries again */
    private keep;
    /**
     * Reads the config from the endpoint attributes of the category "default".
     * A missing attribute is created with its default value (maxDay: the one of
     * an existing series, seriesMaxDay). A value present but invalid is left
     * untouched, reported and returned as undefined: a new time series then gets
     * the default, an existing one keeps its own value.
     * @private
     * @param {EndpointId} endpointNodeId
     * @param {number} [seriesMaxDay] the maxDay of the series of the endpoint, if it has one
     * @return {*}  {Promise<Partial<TimeSeriesEndpointCfg>>}
     * @memberof SpinalServiceTimeseries
     */
    private getConfigFormEndpoint;
    /**
     * The function that sets, from the endpoint attributes (the source of truth):
     * - `timeSeries.maxDay` from "timeSeries maxDay" (a string). A value that is
     *   not an integer is ignored and the current one kept (`Number('')` is 0,
     *   and a `maxDay` of 0 clears the archive).
     * - the decimals the numbers written next keep from "timeSeries decimals":
     *   `0` to `9`, or `none` (as they come). A missing attribute gives
     *   SpinalTimeSeriesConfig.DECIMALS (2), and is not created; an invalid one is
     *   ignored (the decimals of before, or the default the first time). On a hub
     *   naming timeseries-decimals the series kept by the hub gets them too.
     * It looks the attributes up by label on each call, so it follows a value
     * edited or replaced, and an attribute deleted then created again. An invalid
     * value is reported once, not on each call.
     *
     * Created once per endpoint. `maxDay` itself is not watched: it may differ
     * from the attribute until the next call, which is fine as the purge only
     * runs on writes.
     * @private
     * @param {EndpointId} endpointNodeId
     * @param {SpinalTimeSeries} timeSeries
     * @return {*}  {Promise<(() => void) | undefined>} undefined if the attribute
     * category cannot be read (the next call tries again). Never rejects.
     * @memberof SpinalServiceTimeseries
     */
    private getConfigApplier;
    private createConfigApplier;
    /**
     * @param {SpinalTimeSeries} timeseries
     * @return {Promise<SpinalDateValue>}
     * @memberof SpinalServiceTimeseries
     */
    getCurrent<V extends SpinalTimeSeriesValue = number>(timeseries: SpinalTimeSeries<V>): Promise<SpinalDateValue<V>>;
    /**
     * @param {SpinalTimeSeries} timeseries
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalServiceTimeseries
     */
    getDataFromLast24Hours<V extends SpinalTimeSeriesValue = number>(timeseries: SpinalTimeSeries<V>): Promise<AsyncIterableIterator<SpinalDateValue<V>>>;
    /**
     * @param {SpinalTimeSeries} timeseries
     * @param {number} [numberOfHours=1]
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalServiceTimeseries
     */
    getDataFromLastHours<V extends SpinalTimeSeriesValue = number>(timeseries: SpinalTimeSeries<V>, numberOfHours?: number): Promise<AsyncIterableIterator<SpinalDateValue<V>>>;
    /**
     * @param {SpinalTimeSeries} timeseries
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalServiceTimeseries
     */
    getDataFromYesterday<V extends SpinalTimeSeriesValue = number>(timeseries: SpinalTimeSeries<V>): Promise<AsyncIterableIterator<SpinalDateValue<V>>>;
    /**
     * @param {SpinalTimeSeries} timeseries
     * @param {(string|number|Date)} [start=0]
     * @param {(string|number|Date)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<SpinalDateValue[]>}
     * @memberof SpinalServiceTimeseries
     */
    getFromIntervalTime<V extends SpinalTimeSeriesValue = number>(timeseries: SpinalTimeSeries<V>, start?: string | number | Date, end?: string | number | Date, includeLastBeforeStart?: boolean): Promise<SpinalDateValue<V>[]>;
    /**
     * @param {SpinalTimeSeries} timeseries
     * @param {(string|number|Date)} [start=0]
     * @param {(string|number|Date)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalServiceTimeseries
     */
    getFromIntervalTimeGen<V extends SpinalTimeSeriesValue = number>(timeseries: SpinalTimeSeries<V>, start?: string | number | Date, end?: string | number | Date, includeLastBeforeStart?: boolean): Promise<AsyncIterableIterator<SpinalDateValue<V>>>;
    /**
     * @param {EndpointId} endpointNodeId
     * @return {Promise<SpinalTimeSeries>}
     * @memberof SpinalServiceTimeseries
     */
    getTimeSeries(endpointNodeId: EndpointId): Promise<SpinalTimeSeries<any>>;
    /**
     * What the series of the endpoint holds: numbers, booleans or texts (undefined when the endpoint has no series)
     * @param {EndpointId} endpointNodeId
     * @return {Promise<SpinalTimeSeriesValueType>}
     * @memberof SpinalServiceTimeseries
     */
    getValueType(endpointNodeId: EndpointId): Promise<SpinalTimeSeriesValueType | undefined>;
    /**
     * How long each value held over the interval, in ms, sorted by value: the time in each state of a boolean or text
     * series, or of a number series. The value before start counts from start; the last one holds up to end, or now if
     * earlier. Computed by the hub for a series it keeps.
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return {Promise<SpinalDateDuration<any>[]>}
     * @memberof SpinalServiceTimeseries
     */
    getDurations<V extends SpinalTimeSeriesValue = any>(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate): Promise<SpinalDateDuration<V>[]>;
    /**
     * @param {number} [numberOfHours=1]
     * @return {TimeSeriesIntervalDate}
     * @memberof SpinalServiceTimeseries
     */
    getDateFromLastHours(numberOfHours?: number): TimeSeriesIntervalDate;
    /**
     * @param {number} [numberOfDays=1]
     * @return {TimeSeriesIntervalDate}
     * @memberof SpinalServiceTimeseries
     */
    getDateFromLastDays(numberOfDays?: number): TimeSeriesIntervalDate;
    /**
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @return {Promise<SpinalDateValue[]>}
     * @memberof SpinalServiceTimeseries
     */
    getData<V extends SpinalTimeSeriesValue = number>(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate, includeLastBeforeStart?: boolean): Promise<SpinalDateValue<V>[]>;
    /** a figure computed by the hub, for a series it keeps; undefined for a series of days (computed here) */
    private figureOfHub;
    /**
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return {Promise<number>}
     * @memberof SpinalServiceTimeseries
     */
    getMean(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate): Promise<number>;
    /**
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return {Promise<number>}
     * @memberof SpinalServiceTimeseries
     */
    getMeanWithoutNegativeValues(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate): Promise<number>;
    /**
     * getIntegral | time in ms
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return {Promise<number>}
     * @memberof SpinalServiceTimeseries
     */
    getIntegral(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate): Promise<number>;
    /**
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return  {Promise<number>}
     * @memberof SpinalServiceTimeseries
     */
    getMax(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate): Promise<number>;
    /**
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return {Promise<number>}
     * @memberof SpinalServiceTimeseries
     */
    getMin(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate): Promise<number>;
    /**
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return {Promise<number>}
     * @memberof SpinalServiceTimeseries
     */
    getSum(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate): Promise<number>;
}
export {};
