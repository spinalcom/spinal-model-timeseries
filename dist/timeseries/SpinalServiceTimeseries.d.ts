import { SpinalTimeSeries } from './SpinalTimeSeries';
import type { TimeSeriesIntervalDate } from '../interfaces/TimeSeriesIntervalDate';
import type { SpinalDateValue } from '../interfaces/SpinalDateValue';
type EndpointId = string;
/**
 * @class SpinalServiceTimeseries
 */
export declare class SpinalServiceTimeseries {
    private timeSeriesDictionnary;
    private maxDayAppliers;
    /**
     *Creates an instance of SpinalServiceTimeseries.
     * @memberof SpinalServiceTimeseries
     */
    constructor();
    /**
     * @param {EndpointId} endpointNodeId
     * @param {(number|boolean)} value
     * @returns {Promise<boolean>}
     * @memberof SpinalServiceTimeseries
     */
    pushFromEndpoint(endpointNodeId: EndpointId, value: number | boolean): Promise<boolean>;
    /**
     * @param {EndpointId} endpointNodeId
     * @param {(number|boolean)} value
     * @param {(number|string|Date)} date
     * @returns {Promise<boolean>}
     * @memberof SpinalServiceTimeseries
     */
    insertFromEndpoint(endpointNodeId: EndpointId, value: number | boolean, date: number | string | Date): Promise<boolean>;
    /**
     * @param {EndpointId} endpointNodeId
     * @returns {Promise<boolean>}
     * @memberof SpinalServiceTimeseries
     */
    hasTimeSeries(endpointNodeId: EndpointId): Promise<boolean>;
    /**
     * Also sets the time series `maxDay` from the endpoint attribute
     * "timeSeries maxDay" on each call (see getMaxDayApplier), whoever loaded the
     * time series first.
     * @param {EndpointId} endpointNodeId
     * @returns {Promise<SpinalTimeSeries>}
     * @memberof SpinalServiceTimeseries
     */
    getOrCreateTimeSeries(endpointNodeId: EndpointId): Promise<SpinalTimeSeries>;
    private loadOrCreateTimeSeries;
    /** keeps a timeseries loading, forgets it if it fails : the next call tries again */
    private keep;
    /**
     * Reads the config from the endpoint attributes of the category "default".
     * A missing attribute is created with its default value. A value present but
     * invalid is left untouched, reported and returned as undefined: a new time
     * series then gets the default, an existing one keeps its own value.
     * @private
     * @param {EndpointId} endpointNodeId
     * @return {*}  {Promise<Partial<TimeSeriesEndpointCfg>>}
     * @memberof SpinalServiceTimeseries
     */
    private getConfigFormEndpoint;
    /**
     * The function that sets `timeSeries.maxDay` from the endpoint attribute
     * "timeSeries maxDay" (a string), which is the source of truth. It looks the
     * attribute up by label on each call, so it follows a value edited or
     * replaced, and an attribute deleted then created again. A value that is not
     * an integer is ignored and the current one kept (`Number('')` is 0, and a
     * `maxDay` of 0 clears the archive); it is reported once, not on each call.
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
    private getMaxDayApplier;
    private createMaxDayApplier;
    /**
     * @param {SpinalTimeSeries} timeseries
     * @return {Promise<SpinalDateValue>}
     * @memberof SpinalServiceTimeseries
     */
    getCurrent(timeseries: SpinalTimeSeries): Promise<SpinalDateValue>;
    /**
     * @param {SpinalTimeSeries} timeseries
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalServiceTimeseries
     */
    getDataFromLast24Hours(timeseries: SpinalTimeSeries): Promise<AsyncIterableIterator<SpinalDateValue>>;
    /**
     * @param {SpinalTimeSeries} timeseries
     * @param {number} [numberOfHours=1]
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalServiceTimeseries
     */
    getDataFromLastHours(timeseries: SpinalTimeSeries, numberOfHours?: number): Promise<AsyncIterableIterator<SpinalDateValue>>;
    /**
     * @param {SpinalTimeSeries} timeseries
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalServiceTimeseries
     */
    getDataFromYesterday(timeseries: SpinalTimeSeries): Promise<AsyncIterableIterator<SpinalDateValue>>;
    /**
     * @param {SpinalTimeSeries} timeseries
     * @param {(string|number|Date)} [start=0]
     * @param {(string|number|Date)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<SpinalDateValue[]>}
     * @memberof SpinalServiceTimeseries
     */
    getFromIntervalTime(timeseries: SpinalTimeSeries, start?: string | number | Date, end?: string | number | Date, includeLastBeforeStart?: boolean): Promise<SpinalDateValue[]>;
    /**
     * @param {SpinalTimeSeries} timeseries
     * @param {(string|number|Date)} [start=0]
     * @param {(string|number|Date)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalServiceTimeseries
     */
    getFromIntervalTimeGen(timeseries: SpinalTimeSeries, start?: string | number | Date, end?: string | number | Date, includeLastBeforeStart?: boolean): Promise<AsyncIterableIterator<SpinalDateValue>>;
    /**
     * @param {EndpointId} endpointNodeId
     * @return {Promise<SpinalTimeSeries>}
     * @memberof SpinalServiceTimeseries
     */
    getTimeSeries(endpointNodeId: EndpointId): Promise<SpinalTimeSeries>;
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
    getData(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate, includeLastBeforeStart?: boolean): Promise<SpinalDateValue[]>;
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
