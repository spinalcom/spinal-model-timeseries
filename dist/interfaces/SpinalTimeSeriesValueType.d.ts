/**
 * The values a series holds: numbers (every series of days, 1.x), or, for a series kept by the hub (SpinalHub 4.5.0
 * with timeseries-types), booleans or texts.
 */
export type SpinalTimeSeriesValueType = 'number' | 'boolean' | 'text';
/** a value of a series of either type */
export type SpinalTimeSeriesValue = number | boolean | string;
/** the value of each type */
export type SpinalTimeSeriesValueOf<T extends SpinalTimeSeriesValueType> = T extends 'text' ? string : T extends 'boolean' ? boolean : number;
