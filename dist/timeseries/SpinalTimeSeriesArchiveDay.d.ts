import { Model, type Val } from 'spinal-core-connectorjs';
import type { SpinalDateValue } from '../interfaces/SpinalDateValue';
import type { SpinalDateValueArray } from '../interfaces/SpinalDateValueArray';
/**
 * @property {Lst<Val>} lstDate
 * @property {Lst<Val>} lstValue
 * @property {Val} length
 * @property {Val} dateDay
 * @class SpinalTimeSeriesArchiveDay
 * @extends {Model}
 */
export declare class SpinalTimeSeriesArchiveDay extends Model {
    /**
     * @private
     * @type {Lst<Val>}
     * @memberof SpinalTimeSeriesArchiveDay
     */
    private lstDate;
    /**
     * @private
     * @type {Lst<Val>}
     * @memberof SpinalTimeSeriesArchiveDay
     */
    private lstValue;
    length: Val;
    dateDay: Val;
    /**
     * the entries dated 0 were looked for since this day was loaded (not
     * stored : once per process)
     * @private
     */
    private zeroDatesChecked?;
    constructor(initialBlockSize?: number);
    /**
     * @param {number} data
     * @param {number} [date=Date.now()] the time of the measure
     * @memberof SpinalTimeSeriesArchiveDay
     */
    push(data: number, date?: number): void;
    /**
     * @param {number} data
     * @param {(number|string|Date)} date
     * @returns {boolean}
     * @memberof SpinalTimeSeriesArchiveDay
     */
    insert(data: number, date: number | string | Date): boolean;
    private setLstVal;
    /**
     * @param {number} index
     * @returns {SpinalDateValue}
     * @memberof SpinalTimeSeriesArchiveDay
     */
    get(index: number): SpinalDateValue;
    /**
     * @returns {SpinalDateValueArray}
     * @memberof SpinalTimeSeriesArchiveDay
     */
    get(): SpinalDateValueArray;
    /**
     * A date read in this day: not an empty slot (0), not before the day. A day
     * reused for a new date keeps the old day's values past its length
     * (reuseFor): older than the day, they are skipped even by a read past
     * length.
     * @param {number} date
     * @param {number} [dateDay=this.dateDay.get()]
     * @returns {boolean}
     * @memberof SpinalTimeSeriesArchiveDay
     */
    isDateOfDay(date: number, dateDay?: number): boolean;
    /**
     * alias of 'get' method with index : the slot as stored, an empty slot
     * included (date 0, value 0)
     * @param {number} index
     * @returns {SpinalDateValue}
     * @memberof SpinalTimeSeriesArchiveDay
     */
    at(index: number): SpinalDateValue;
    /**
     * For Tests - returns the TypedArrays' size
     * @memberof SpinalTimeSeriesArchiveDay
     */
    getActualBufferSize(): number;
    /**
     * @private
     * @memberof SpinalTimeSeriesArchiveDay
     */
    private addBufferSizeLength;
    /**
     * Removes the entries dated 0 of the day (data lost by old hubs : a date 0
     * in the middle of a day is never a measure), the values moved with their
     * dates; the slots freed at the end are emptied (date 0, value 0).
     * @returns {number} the number of entries removed
     * @memberof SpinalTimeSeriesArchiveDay
     */
    removeZeroDates(): number;
    /** removeZeroDates, the first time this day is written since it was loaded */
    private removeZeroDatesOnce;
    /**
     * Makes this day (one leaving the archive : older than maxDay) the day of
     * another date, empty (length 0), instead of a new day : its slots are kept
     * as they are and the hub creates no new models for them. Its buffer is cut down to
     * maxSize when larger (a day of a burst of values does not stay that big).
     * @param {number} dateDay the day it now holds (00:00 UTC)
     * @param {number} maxSize the slots kept at most
     * @memberof SpinalTimeSeriesArchiveDay
     */
    reuseFor(dateDay: number, maxSize: number): void;
    private isEmptyTimeseries;
    private removeTrailingEmptyTimeseries;
    private upgradeFromOldTimeSeries;
}
