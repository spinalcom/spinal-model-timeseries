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
