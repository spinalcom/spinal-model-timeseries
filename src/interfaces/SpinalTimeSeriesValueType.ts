/*
 * Copyright 2021 SpinalCom - www.spinalcom.com
 *
 * This file is part of SpinalCore.
 *
 * Please read all of the following terms and conditions
 * of the Free Software license Agreement ("Agreement")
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

/**
 * The values a series holds: numbers (every series of days, 1.x), or, for a series kept by the hub (SpinalHub 4.5.0
 * with timeseries-types), booleans or texts.
 */
export type SpinalTimeSeriesValueType = 'number' | 'boolean' | 'text';

/** a value of a series of either type */
export type SpinalTimeSeriesValue = number | boolean | string;

/** the value of each type */
export type SpinalTimeSeriesValueOf<T extends SpinalTimeSeriesValueType> = T extends 'text'
  ? string
  : T extends 'boolean'
    ? boolean
    : number;
