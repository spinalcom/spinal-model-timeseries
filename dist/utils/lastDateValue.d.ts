import type { SpinalDateValue } from '../interfaces/SpinalDateValue';
import type { SpinalTimeSeriesArchiveDay } from '../timeseries/SpinalTimeSeriesArchiveDay';
/**
 * The last value of a day, dated at or before atOrBefore when it is given.
 * The empty slots (date 0, value 0) are skipped. undefined if there is none.
 *
 * A function, not a method of the day : the day may come from an older copy
 * of the class, so only length and get(index) are used.
 */
export declare function lastDateValue(day: SpinalTimeSeriesArchiveDay, atOrBefore?: number): SpinalDateValue;
