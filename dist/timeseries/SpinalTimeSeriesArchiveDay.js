"use strict";
/*
 * Copyright 2018 SpinalCom - www.spinalcom.com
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.SpinalTimeSeriesArchiveDay = void 0;
const spinal_core_connectorjs_1 = require("spinal-core-connectorjs");
/**
 * @property {Lst<Val>} lstDate
 * @property {Lst<Val>} lstValue
 * @property {Val} length
 * @property {Val} dateDay
 * @class SpinalTimeSeriesArchiveDay
 * @extends {Model}
 */
class SpinalTimeSeriesArchiveDay extends spinal_core_connectorjs_1.Model {
    constructor(initialBlockSize = 50) {
        super();
        if (spinal_core_connectorjs_1.FileSystem._sig_server === false)
            return;
        this.add_attr({
            lstDate: new spinal_core_connectorjs_1.Lst(Array(initialBlockSize).fill(0)),
            lstValue: new spinal_core_connectorjs_1.Lst(Array(initialBlockSize).fill(0)),
            dateDay: new Date().setUTCHours(0, 0, 0, 0),
            length: 0,
        });
    }
    /**
     * @param {number} data
     * @param {number} [date=Date.now()] the time of the measure
     * @memberof SpinalTimeSeriesArchiveDay
     */
    push(data, date = Date.now()) {
        this.upgradeFromOldTimeSeries();
        this.removeTrailingEmptyTimeseries();
        const length = this.length.get();
        // older than the last value stored (its push waited longer, for the hub) :
        // inserted at its place, so that the day stays sorted
        if (length > 0 && this.lstDate[length - 1].get() > date) {
            this.insert(data, date);
            return;
        }
        if (this.lstDate.length <= length)
            this.addBufferSizeLength();
        this.setLstVal(length, date, data);
        this.length.set(length + 1);
    }
    /**
     * @param {number} data
     * @param {(number|string|Date)} date
     * @returns {boolean}
     * @memberof SpinalTimeSeriesArchiveDay
     */
    insert(data, date) {
        this.upgradeFromOldTimeSeries();
        const targetDate = new Date(date).getTime(); //the date to insert to
        const maxDate = new Date(this.dateDay.get()).setUTCHours(23, 59, 59, 999); // max date allowed to insert in this day
        if (!(this.dateDay.get() <= targetDate && targetDate <= maxDate)) // if date is out of range we refuse to insert
            return false;
        this.removeTrailingEmptyTimeseries(); // clean trailing empty timeseries before insert
        if (this.lstDate.length <= this.length.get())
            this.addBufferSizeLength(); // resize if needed
        let index = 0;
        for (; index < this.length.get(); index += 1) { // we try to find a timeseries with the same date
            const element = this.lstDate[index].get();
            if (element === targetDate) { // we already have this date, we update the value
                this.lstValue[index].set(data);
                return true;
            }
            if (element > targetDate)
                break; // we stop looking when we passed the target date
        }
        if (index === this.length.get()) { //  the new date is the biggest, we add it to the end
            this.setLstVal(this.length.get(), targetDate, data);
            this.length.set(this.length.get() + 1);
        }
        else {
            for (let idx = this.length.get() - 1; idx >= index; idx -= 1) {
                this.setLstVal(idx + 1, this.lstDate[idx].get(), this.lstValue[idx].get());
            }
            this.setLstVal(index, targetDate, data);
            this.length.set(this.length.get() + 1);
        }
        return true;
    }
    setLstVal(idx, date, value) {
        this.lstDate[idx].set(date);
        this.lstValue[idx].set(value);
    }
    /**
     * @param {number} [index]
     * @returns {(SpinalDateValue | SpinalDateValueArray)}
     * @memberof SpinalTimeSeriesArchiveDay
     */
    get(index) {
        if (typeof index === 'number')
            return this.at(index);
        const length = this.length.get();
        // the empty slots (date 0) are left out
        if (this.lstDate instanceof spinal_core_connectorjs_1.TypedArray) {
            // @ts-ignore
            const date = this.lstDate.get().subarray(0, length);
            // @ts-ignore
            const value = this.lstValue.get().subarray(0, length);
            if (date.indexOf(0) === -1)
                return { dateDay: this.dateDay.get(), date, value };
            return {
                dateDay: this.dateDay.get(),
                date: date.filter((d) => d !== 0),
                value: value.filter((_, idx) => date[idx] !== 0),
            };
        }
        const date = [], value = [];
        for (let idx = 0; idx < length; idx++) {
            const d = this.lstDate[idx].get();
            if (d === 0)
                continue;
            date.push(d);
            value.push(this.lstValue[idx].get());
        }
        return {
            dateDay: this.dateDay.get(),
            date,
            value,
        };
    }
    /**
     * The last value of the day dated at or before atOrBefore, the empty slots
     * (date 0) skipped.
     * @param {number} [atOrBefore=Infinity]
     * @returns {SpinalDateValue} undefined if there is none
     * @memberof SpinalTimeSeriesArchiveDay
     */
    getLast(atOrBefore = Infinity) {
        for (let idx = this.length.get() - 1; idx >= 0; idx -= 1) {
            const dateValue = this.at(idx);
            if (dateValue.date !== 0 && dateValue.date <= atOrBefore)
                return dateValue;
        }
        return undefined;
    }
    /**
     * alias of 'get' method with index : the slot as stored, an empty slot
     * included (date 0, value 0)
     * @param {number} index
     * @returns {SpinalDateValue}
     * @memberof SpinalTimeSeriesArchiveDay
     */
    at(index) {
        if (index >= this.length.get() || index < 0) {
            return undefined;
        }
        if (this.lstDate instanceof spinal_core_connectorjs_1.TypedArray) {
            return {
                date: this.lstDate.get(index),
                // @ts-ignore
                value: this.lstValue.get(index),
            };
        }
        return {
            date: this.lstDate[index].get(),
            value: this.lstValue[index].get(),
        };
    }
    /**
     * For Tests - returns the TypedArrays' size
     * @memberof SpinalTimeSeriesArchiveDay
     */
    getActualBufferSize() {
        return this.lstDate.length;
    }
    /**
     * @private
     * @memberof SpinalTimeSeriesArchiveDay
     */
    addBufferSizeLength() {
        this.upgradeFromOldTimeSeries();
        for (let idx = this.length.get(); idx < this.length.get() * 2; idx++) {
            this.lstDate.push(0);
            this.lstValue.push(0);
        }
    }
    isEmptyTimeseries(index) {
        return this.lstDate[index].get() === 0 && this.lstValue[index].get() === 0;
    }
    removeTrailingEmptyTimeseries() {
        while (this.length.get() > 0 && this.isEmptyTimeseries(this.length.get() - 1)) {
            this.length.set(this.length.get() - 1);
        }
    }
    upgradeFromOldTimeSeries() {
        var _a;
        if (this.lstDate instanceof spinal_core_connectorjs_1.TypedArray) {
            const tmpDate = this.lstDate;
            const tmpValue = this.lstValue;
            this.mod_attr('lstDate', tmpDate.get());
            this.mod_attr('lstValue', tmpValue.get());
        }
        if (!((_a = this.length) === null || _a === void 0 ? void 0 : _a.get())) {
            // capture weird case where length is missing
            const incorrectlyNamedAttr = this._attribute_names.find((attrName) => {
                return !['lstDate', 'lstValue', 'length', 'dateDay'].includes(attrName);
            });
            if (incorrectlyNamedAttr) {
                const lengthValue = this[incorrectlyNamedAttr].get();
                this.add_attr('length', lengthValue);
                this.rem_attr(incorrectlyNamedAttr);
            }
        }
    }
}
exports.SpinalTimeSeriesArchiveDay = SpinalTimeSeriesArchiveDay;
spinal_core_connectorjs_1.spinalCore.register_models(SpinalTimeSeriesArchiveDay);
//# sourceMappingURL=SpinalTimeSeriesArchiveDay.js.map