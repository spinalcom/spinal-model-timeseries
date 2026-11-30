/**
 * Strict conversion of an attribute value (attributes store strings) to an integer.
 *
 * Only an optionally signed integer, surrounded or not by spaces, is accepted.
 * Anything else returns `undefined`, so that the caller keeps its current value:
 * `Number('')` and `Val.set('')` give 0, and a `maxDay` of 0 clears the whole archive.
 * @export
 * @param {unknown} raw the attribute value, usually a string
 * @return {(number | undefined)} the integer, or undefined if the value is not one
 */
export declare function parseIntegerAttribute(raw: unknown): number | undefined;
