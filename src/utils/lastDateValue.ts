/*
 * Copyright 2026 SpinalCom - www.spinalcom.com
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
import type { SpinalDateValue } from '../interfaces/SpinalDateValue';
import type { SpinalTimeSeriesArchiveDay } from '../timeseries/SpinalTimeSeriesArchiveDay';

/**
 * The last value of a day, dated at or before atOrBefore when it is given.
 * The empty slots (date 0, value 0) are skipped. undefined if there is none.
 *
 * A function, not a method of the day : the day may come from an older copy
 * of the class, so only length and get(index) are used.
 */
export function lastDateValue(
  day: SpinalTimeSeriesArchiveDay,
  atOrBefore?: number
): SpinalDateValue {
  for (let idx = day.length.get() - 1; idx >= 0; idx -= 1) {
    const dateValue = day.get(idx);
    if (dateValue.date === 0) continue;
    if (atOrBefore === undefined || dateValue.date <= atOrBefore) return dateValue;
  }
  return undefined;
}
