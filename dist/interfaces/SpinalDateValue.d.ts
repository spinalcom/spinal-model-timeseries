/**
 * @property {number} date
 * @property {number} value a number; a boolean or a text in a series of booleans or texts (kept by the hub)
 * @interface SpinalDateValue
 */
export interface SpinalDateValue<V = number> {
    date: number;
    value: V;
}
/**
 * How long a value held over a range (getDurations)
 * @property value
 * @property {number} duration in ms
 */
export interface SpinalDateDuration<V = number> {
    value: V;
    duration: number;
}
