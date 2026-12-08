/** the decimals of an endpoint attribute "timeSeries decimals" keep at most (the hub's range) */
export declare const MAX_DECIMALS = 9;
/**
 * The value of the endpoint attribute "timeSeries decimals": `0` to `9` (a text or a number), or `none` (any case;
 * also `-1`) for values kept as they come, which gives -1. Anything else gives undefined.
 */
export declare function parseDecimalsAttribute(raw: unknown): number | undefined;
