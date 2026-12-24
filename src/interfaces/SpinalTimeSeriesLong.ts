/*
 * Copyright 2026 SpinalCom - www.spinalcom.com
 *
 * This file is part of SpinalCore.
 *
 * Please read all of the following terms and conditions
 * of the Software license Agreement ("Agreement")
 * carefully.
 *
 * This Agreement is a legally binding contract between
 * the Licensee (as defined below) and SpinalCom that
 * sets forth the terms and conditions that govern your
 * use of the Program. By installing and/or using the
 * Program, you agree to abide by all the terms and
 * conditions stated or referenced herein.
 *
 * If you do not agree to abide by these terms and
 * conditions, do not demonstrate your acceptance and do
 * not install or use the Program.
 * You should have received a copy of the license along
 * with this file. If not, see
 * <http://resources.spinalcom.com/licenses.pdf>.
 */

// The long retention of the series kept by the hub (SpinalHub naming "timeseries-batch", spinal-core-connectorjs
// with TimeSeries.read / rows / addMany): the same shapes as the connector's, under the names of this library, so
// that the library builds with an older connector too.

import type { SpinalDateValue } from './SpinalDateValue';

/** a bucket of values: `width` ms from `start`, `count` values (NaN included), their min, max, first, last, mean */
export interface SpinalTimeSeriesBucket {
  start: number;
  width: number;
  count: number;
  min: number;
  max: number;
  first: number;
  last: number;
  /** sum / values that are not NaN */
  mean: number;
}

/** a part of a range the hub keeps reduced: buckets of `width` ms, the changes (width -1), or a form not known */
export interface SpinalTimeSeriesReducedSpan {
  from: number;
  to: number;
  width: number;
  form: 'buckets' | 'changes' | 'unknown';
}

/** the values where the hub has them, the buckets where it reduced, the parts reduced */
export interface SpinalTimeSeriesReducedRead<V = number> {
  values: SpinalDateValue<V>[];
  buckets: SpinalTimeSeriesBucket[];
  reduced: SpinalTimeSeriesReducedSpan[];
}

/** the rule of a series (fields left out: the hub's); widths in ms or as '15m', '1h', '900s' */
export interface SpinalTimeSeriesRule {
  fullDays?: number;
  width1?: number | string;
  until1Days?: number;
  width2?: number | string;
  sealHours?: number;
  neverReduced?: boolean;
}

/** the rule of a series, what the hub follows for it, the days kept */
export interface SpinalTimeSeriesRuleState {
  rule: SpinalTimeSeriesRule | null;
  neverReduced: boolean;
  followed: {
    reduced: boolean;
    fullDays?: number;
    width1?: number | 'changes';
    until1Days?: number;
    width2?: number;
    sealHours?: number;
  };
  keptDays: number;
}

/** what the hub did with the values of one item of insertManyFromEndpoints / insertMany */
export interface SpinalTimeSeriesAddResult {
  taken: number;
  refused: number;
  /** 0 taken, 1 not a series, 2 malformed, 3 wrong kind, 4 over rate, 5 over disk budget, 6 reduced day; -1 failed here */
  code: number;
  reason: string;
  error?: Error;
}
