"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.lastDateValue = void 0;
/**
 * The last value of a day, dated at or before atOrBefore when it is given.
 * The empty slots (date 0, value 0) are skipped. undefined if there is none.
 *
 * A function, not a method of the day : the day may come from an older copy
 * of the class, so only length and get(index) are used.
 */
function lastDateValue(day, atOrBefore) {
    for (let idx = day.length.get() - 1; idx >= 0; idx -= 1) {
        const dateValue = day.get(idx);
        if (dateValue.date === 0)
            continue;
        if (atOrBefore === undefined || dateValue.date <= atOrBefore)
            return dateValue;
    }
    return undefined;
}
exports.lastDateValue = lastDateValue;
//# sourceMappingURL=lastDateValue.js.map