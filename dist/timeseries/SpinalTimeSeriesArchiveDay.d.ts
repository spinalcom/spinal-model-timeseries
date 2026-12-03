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
     * The last value of the day dated at or before atOrBefore, the empty slots
     * (date 0) skipped.
     * @param {number} [atOrBefore=Infinity]
     * @returns {SpinalDateValue} undefined if there is none
     * @memberof SpinalTimeSeriesArchiveDay
     */
    getLast(atOrBefore?: number): SpinalDateValue;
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
    private isEmptyTimeseries;
    private removeTrailingEmptyTimeseries;
    private upgradeFromOldTimeSeries;
}
