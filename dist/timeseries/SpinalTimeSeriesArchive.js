"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SpinalTimeSeriesArchive = void 0;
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
const spinal_core_connectorjs_1 = require("spinal-core-connectorjs");
const loadPtr_1 = require("../utils/loadPtr");
const lastDateValue_1 = require("../utils/lastDateValue");
const SpinalTimeSeriesArchiveDay_1 = require("./SpinalTimeSeriesArchiveDay");
const SpinalTimeSeriesConfig_1 = require("../SpinalTimeSeriesConfig");
/**
 * @class SpinalTimeSeriesArchive
 * @extends {Model}
 */
class SpinalTimeSeriesArchive extends spinal_core_connectorjs_1.Model {
    /**
     *Creates an instance of SpinalTimeSeriesArchive.
     * @param {number} [initialBlockSize=SpinalTimeSeriesConfig.INIT_BLOCK_SIZE]
     * @memberof SpinalTimeSeriesArchive
     */
    constructor(initialBlockSize = SpinalTimeSeriesConfig_1.SpinalTimeSeriesConfig.INIT_BLOCK_SIZE) {
        super({
            initialBlockSize,
            lstDate: [],
            lstItem: [],
        });
        this.itemLoadedDictionary = new Map();
        this.loadPtrDictionary = new Map();
        this.realigning = null;
    }
    /**
     * @static
     * @param {(number | string | Date)} date
     * @returns {number}
     * @memberof SpinalTimeSeriesArchive
     */
    static normalizeDate(date) {
        return new Date(date).setUTCHours(0, 0, 0, 0);
    }
    /**
     * @returns {Promise<SpinalTimeSeriesArchiveDay>}
     * @memberof SpinalTimeSeriesArchive
     */
    getTodayArchive() {
        return this.getOrCreateArchiveAtDate(Date.now());
    }
    /**
     * @returns {Promise<SpinalTimeSeriesArchiveDay>}
     * @memberof SpinalTimeSeriesArchive
     */
    getOrCreateArchiveAtDate(atDate, maxDay) {
        const date = SpinalTimeSeriesArchive.normalizeDate(atDate);
        if (isNaN(date)) {
            throw `the value [${atDate}] is not a valid date`;
        }
        return this.getOrCreateDay(date, true, maxDay);
    }
    /**
     * @param {number} [maxDay] the days the series keeps : a new day takes the
     * place of the oldest one leaving the archive, see takeLeavingDay
     */
    getOrCreateDay(date, mayRealign, maxDay) {
        if (!this.isAligned()) {
            return mayRealign
                ? this.realign().then(() => this.getOrCreateDay(date, false, maxDay))
                : Promise.reject(new MisalignedError(this));
        }
        this.cleanUpNaNDates();
        const spinalTimeSeriesArchiveDay = this.itemLoadedDictionary.get(date);
        if (spinalTimeSeriesArchiveDay !== undefined) {
            return spinalTimeSeriesArchiveDay;
        }
        for (let index = 0; index < this.lstDate.length; index += 1) {
            const element = this.lstDate[index];
            const ptr = this.lstItem[index];
            if (element.get() === date) {
                const promise = (0, loadPtr_1.loadPtr)(this.loadPtrDictionary, ptr).then((day) => {
                    if (isDayOf(day, date))
                        return day;
                    // the list said this archive is another day : rebuilt, then looked for again
                    if (!mayRealign)
                        throw new MisalignedError(this, date, day);
                    return this.realign().then(() => this.getOrCreateDay(date, false, maxDay));
                });
                return this.keepLoaded(date, promise);
            }
        }
        if (!(maxDay > 0)) {
            const prom = Promise.resolve(this.addDay(date, new SpinalTimeSeriesArchiveDay_1.SpinalTimeSeriesArchiveDay(this.initialBlockSize.get())));
            this.itemLoadedDictionary.set(date, prom);
            return prom;
        }
        // the oldest day leaving the archive becomes this one (loaded first : set
        // at once, so that a second write of the same day waits for it)
        const prom = this.takeLeavingDay(date, maxDay)
            .catch(() => undefined)
            .then((reused) => this.addDay(date, reused !== null && reused !== void 0 ? reused : new SpinalTimeSeriesArchiveDay_1.SpinalTimeSeriesArchiveDay(this.initialBlockSize.get())));
        this.itemLoadedDictionary.set(date, prom);
        return prom;
    }
    /** a day put in the archive at its place (the dates stay sorted) */
    addDay(date, value) {
        value.dateDay.set(date);
        let index = 0;
        for (let idx = 0; idx < this.lstDate.length; idx += 1) {
            if (this.lstDate[idx].get() > date)
                break;
            index += 1;
        }
        this.lstDate.insert(index, [date]);
        this.lstItem.insert(index, [new spinal_core_connectorjs_1.Ptr(value)]);
        return value;
    }
    /**
     * The oldest day that the purge (maxDay) removes, taken out of the archive
     * and emptied for the day of date (SpinalTimeSeriesArchiveDay.reuseFor) :
     * the hub keeps its models instead of freeing them and creating the same
     * number for the new day. undefined when none leaves (or date leaves too).
     */
    async takeLeavingDay(date, maxDay) {
        var _a, _b;
        const minDateMS = Date.now() - maxDay * 86400000;
        if (date <= minDateMS || !this.isAligned() || this.lstDate.length === 0)
            return undefined;
        const oldDate = this.lstDate[0].get();
        if (!(oldDate <= minDateMS))
            return undefined;
        const ptr = this.lstItem[0];
        const day = await (0, loadPtr_1.loadPtr)(this.loadPtrDictionary, ptr);
        // the lists may have changed while it loaded : only the same day at the same place
        if (!this.isAligned() || this.lstDate.length === 0 || this.lstDate[0].get() !== oldDate || this.lstItem[0] !== ptr)
            return undefined;
        if (!isDayOf(day, oldDate) || typeof (day === null || day === void 0 ? void 0 : day.reuseFor) !== 'function')
            return undefined;
        this.lstDate.splice(0, 1);
        this.lstItem.splice(0, 1);
        this.itemLoadedDictionary.delete(oldDate);
        const used = Math.min((_b = (_a = day.length) === null || _a === void 0 ? void 0 : _a.get()) !== null && _b !== void 0 ? _b : 0, day.getActualBufferSize());
        day.reuseFor(date, Math.max(this.initialBlockSize.get(), Math.ceil(used * 1.25)));
        return day;
    }
    /**
     * @memberof SpinalTimeSeriesArchive
     */
    cleanUpNaNDates() {
        // it removes a date and the archive at the same index : only when they match
        if (!this.isAligned())
            return;
        let idx = 0;
        while (idx < this.lstDate.length) {
            const date = this.lstDate[idx];
            if (date && isNaN(date.get())) {
                this.lstDate.splice(idx, 1);
                this.lstItem.splice(idx, 1);
            }
            else {
                ++idx;
            }
        }
    }
    /**
     * @param {(number|string)} [start=0]
     * @param {(number|string)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {AsyncIterableIterator<SpinalDateValue>}
     * @memberof SpinalTimeSeriesArchive
     */
    async *getFromIntervalTimeGen(start = 0, end = Date.now(), includeLastBeforeStart = false) {
        if (!this.isAligned())
            await this.realign();
        const interval = this.intervalOf(start, end);
        if (includeLastBeforeStart) {
            const lastTs = await this.getLastTimeSeriesAtDate(interval.startEpoch);
            if (lastTs && lastTs.date < interval.startEpoch) { // only yield if before start date because if equal it will be yielded in the main loop
                yield lastTs;
            }
        }
        try {
            for await (const values of this.valuesByDay(interval)) {
                for (const value of values)
                    yield value;
            }
        }
        catch (error) {
            // the values already given cannot be taken back : this read fails, the
            // next ones read the rebuilt archive
            if (error instanceof MisalignedError)
                await this.realign();
            throw error;
        }
    }
    /**
     * The interval asked, checked, and the days that may hold it, in the order
     * of the list : the readers go through them in that order.
     */
    intervalOf(start, end) {
        this.cleanUpNaNDates();
        const normalizedStart = SpinalTimeSeriesArchive.normalizeDate(start); // Get the date at start of the day
        const endEpoch = typeof end === 'number' || typeof end === 'string'
            ? new Date(end).getTime()
            : end.getTime();
        const startEpoch = typeof start === 'number' || typeof start === 'string'
            ? new Date(start).getTime()
            : start.getTime();
        if (isNaN(normalizedStart)) {
            throw `the value 'start' [${start}] is not a valid date`;
        }
        if (isNaN(endEpoch)) {
            throw `the value 'end' [${end}] is not a valid date`;
        }
        // a date listed twice reads its first archive, like getArchiveAtDate
        const firstPtr = new Map();
        const dates = [];
        for (let idx = 0; idx < this.lstDate.length; idx += 1) {
            const date = this.lstDate[idx].get();
            if (!firstPtr.has(date))
                firstPtr.set(date, this.lstItem[idx]);
            if (normalizedStart > date)
                continue; // Skip until correct day.
            dates.push(date);
        }
        const days = dates.map((date) => ({ date, ptr: firstPtr.get(date) }));
        return { normalizedStart, startEpoch, endEpoch, days };
    }
    /**
     * The values of an interval, a day at a time. The next days load while one
     * is read : SpinalTimeSeriesArchive.loadAhead days at once, not one round
     * trip to the hub per day, nor one answer big enough to block the program.
     */
    async *valuesByDay(interval) {
        const { days } = interval;
        // the days after the first one past the interval are only read if it is
        // empty : they load when needed, not ahead
        const firstAfter = days.findIndex((day) => day.date > interval.endEpoch);
        const aheadLimit = firstAfter < 0 ? days.length : firstAfter + 1;
        const ahead = [];
        let next = 0;
        for (let i = 0; i < days.length; i += 1) {
            while (next < days.length &&
                (next === i ||
                    (next < aheadLimit && next - i < SpinalTimeSeriesArchive.loadAhead))) {
                ahead.push(this.loadDay(days[next].date, days[next].ptr));
                next += 1;
            }
            const archive = await ahead.shift();
            const values = [];
            const goOn = readDay(archive, days[i].date, interval, values);
            if (values.length > 0)
                yield values;
            if (!goOn)
                return;
        }
    }
    /**
     * This function is used to get the last timeseries at a specific date.
     * It will fetch the last timeseries before or at the given date.
     * @param date
     */
    async getLastTimeSeriesAtDate(date) {
        var _a;
        const normalizedDate = SpinalTimeSeriesArchive.normalizeDate(date);
        if (isNaN(normalizedDate)) {
            throw `the value [${date}] is not a valid date`;
        }
        if (!this.isAligned())
            await this.realign();
        let validArchiveDate = null;
        let idx;
        for (idx = 0; idx < this.lstDate.length; idx += 1) {
            const element = this.lstDate[idx].get();
            if (element > normalizedDate)
                break; // Skip until correct day.
            validArchiveDate = element;
        }
        if (validArchiveDate === null)
            return null;
        const archive = await this.getArchiveAtDate(validArchiveDate);
        const startEpoch = typeof date === 'number' || typeof date === 'string'
            ? new Date(date).getTime()
            : date.getTime();
        const last = (0, lastDateValue_1.lastDateValue)(archive, startEpoch);
        if (last !== undefined)
            return last;
        // if no data found in the current archive, return last data from previous archive
        idx -= 2; // move to previous archive
        if (idx < 0)
            return null; // no previous archive
        const previousArchiveDate = this.lstDate[idx].get();
        const previousArchive = await this.getArchiveAtDate(previousArchiveDate);
        return (_a = (0, lastDateValue_1.lastDateValue)(previousArchive)) !== null && _a !== void 0 ? _a : null;
    }
    /**
     * getFromIntervalTimeGen is prefered.
     * @param {number} start
     * @param {(number|string)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<SpinalDateValue[]>}
     * @memberof SpinalTimeSeriesArchive
     */
    async getFromIntervalTime(start, end = Date.now(), includeLastBeforeStart = false) {
        if (!this.isAligned())
            await this.realign();
        try {
            return await this.readInterval(start, end, includeLastBeforeStart);
        }
        catch (error) {
            if (!(error instanceof MisalignedError))
                throw error;
            // a day was not the one its date said : rebuilt, then read again
            await this.realign();
            return this.readInterval(start, end, includeLastBeforeStart);
        }
    }
    async readInterval(start, end, includeLastBeforeStart) {
        const interval = this.intervalOf(start, end);
        const result = [];
        if (includeLastBeforeStart) {
            const lastTs = await this.getLastTimeSeriesAtDate(interval.startEpoch);
            if (lastTs && lastTs.date < interval.startEpoch)
                result.push(lastTs);
        }
        // a day at a time, not a value at a time through the generator
        for await (const values of this.valuesByDay(interval)) {
            for (const value of values)
                result.push(value);
        }
        return result;
    }
    /**
     * @param {(number | string | Date)} date
     * @returns {Promise<SpinalTimeSeriesArchiveDay>}
     * @memberof SpinalTimeSeriesArchive
     */
    getArchiveAtDate(date, offsetArchive = 0) {
        const normalizedDate = SpinalTimeSeriesArchive.normalizeDate(date);
        if (isNaN(normalizedDate)) {
            throw `the value [${date}] is not a valid date`;
        }
        return this.findDay(date, normalizedDate, offsetArchive, true);
    }
    findDay(date, normalizedDate, offsetArchive, mayRealign) {
        const again = (error) => {
            if (!(error instanceof MisalignedError) || !mayRealign)
                return Promise.reject(error);
            return this.realign().then(() => this.findDay(date, normalizedDate, offsetArchive, false));
        };
        if (!this.isAligned())
            return again(new MisalignedError(this));
        this.cleanUpNaNDates();
        if (offsetArchive === 0 && this.itemLoadedDictionary.has(normalizedDate)) {
            return this.itemLoadedDictionary.get(normalizedDate);
        }
        let idx = this.lstDate.indexOf(normalizedDate);
        if (idx < 0)
            return Promise.reject(new Error(`Date '${date}' not found.`));
        idx += offsetArchive;
        if (idx < 0 || idx >= this.lstDate.length) {
            return Promise.reject(new Error(`Offset '${offsetArchive}' is out of bounds for date '${date}'.`));
        }
        // the day loaded, which is not the one asked with an offset
        const archiveDate = this.lstDate[idx].get();
        if (this.itemLoadedDictionary.has(archiveDate)) {
            return this.itemLoadedDictionary.get(archiveDate);
        }
        return this.loadDay(archiveDate, this.lstItem[idx]).catch(again);
    }
    /** the archive of a day, loaded once ; a failed load is tried again on the next call */
    loadDay(date, ptr) {
        const loaded = this.itemLoadedDictionary.get(date);
        if (loaded !== undefined)
            return loaded;
        // a date without archive : lstDate is longer than lstItem
        if (ptr === undefined)
            return Promise.reject(new MisalignedError(this, date));
        const promise = new Promise((resolve, reject) => {
            if (typeof ptr.data.model !== 'undefined') {
                resolve(ptr.data.model);
            }
            else {
                ptr.load((element, error) => {
                    if (element && !error)
                        resolve(element);
                    else
                        reject(new Error(`the archive of the day ${new Date(date).toISOString()} could not be loaded`));
                });
            }
        }).then((day) => {
            if (!isDayOf(day, date))
                throw new MisalignedError(this, date, day);
            return day;
        });
        return this.keepLoaded(date, promise);
    }
    /** whether there is an archive for every date, the same number of each */
    isAligned() {
        return this.lstDate.length === this.lstItem.length;
    }
    /**
     * lstDate and lstItem are two lists that the hub stores apart : a write of
     * one that does not reach it (a program that stops between the two, a hub
     * that restarts), or two programs writing the archive at once, leave them
     * misaligned, the date of a day pointing to another day or to nothing.
     *
     * Rebuilds lstDate from the day each archive of lstItem holds, in the same
     * order, the way it is fixed by hand. An empty pointer of lstItem is dropped.
     * Nothing changes if an archive can not be loaded. Loads every archive once.
     * One rebuild at a time ; the calls made meanwhile wait for it.
     */
    realign() {
        if (this.realigning === null) {
            const done = () => {
                this.realigning = null;
            };
            this.realigning = this.rebuildDates().then(done, (error) => {
                done();
                throw error;
            });
        }
        return this.realigning;
    }
    async rebuildDates() {
        for (let attempt = 0; attempt < 3; attempt += 1) {
            const ptrs = [];
            for (let idx = 0; idx < this.lstItem.length; idx += 1)
                ptrs.push(this.lstItem[idx]);
            // a few archives at a time, not every day in one answer of the hub
            const dates = [];
            for (let idx = 0; idx < ptrs.length; idx += SpinalTimeSeriesArchive.loadAhead) {
                const chunk = ptrs.slice(idx, idx + SpinalTimeSeriesArchive.loadAhead);
                dates.push(...(await Promise.all(chunk.map(dayOfPtr))));
            }
            // the list changed while the archives loaded (the hub, another program)
            if (ptrs.length !== this.lstItem.length || ptrs.some((ptr, idx) => this.lstItem[idx] !== ptr)) {
                continue;
            }
            const before = this.lstDate.length;
            this.lstDate.set(dates);
            // found through the misaligned lists
            this.itemLoadedDictionary.clear();
            // the empty pointers have a NaN date
            const dropped = dates.filter((date) => isNaN(date)).length;
            this.cleanUpNaNDates();
            console.warn(`[spinal-model-timeseries] timeseries archive ${this._server_id}: ${before} dates for ${ptrs.length} days, the dates were rebuilt from the days` +
                (dropped > 0 ? `, ${dropped} empty pointers removed` : ''));
            return;
        }
        throw new Error('the archive kept changing while its dates were rebuilt');
    }
    /** keeps a day loading, forgets it if the load fails : the next call tries again */
    keepLoaded(date, promise) {
        this.itemLoadedDictionary.set(date, promise);
        promise.catch(() => {
            if (this.itemLoadedDictionary.get(date) === promise) {
                this.itemLoadedDictionary.delete(date);
            }
        });
        return promise;
    }
    /**
     * @returns {Lst<Val>}
     * @memberof SpinalTimeSeriesArchive
     */
    getDates() {
        return this.lstDate;
    }
    /**
     * @param {(number | string | Date)} date
     * @returns {boolean}
     * @memberof SpinalTimeSeriesArchive
     */
    dateExist(date) {
        const normalizedDate = SpinalTimeSeriesArchive.normalizeDate(date);
        for (let idx = this.lstDate.length - 1; idx >= 0; idx -= 1) {
            if (this.lstDate[idx].get() === normalizedDate)
                return true;
        }
        return false;
    }
    purgeArchive(maxDay) {
        // it removes a date and the archive at the same index : only when they match
        if (maxDay > 0 && !this.isAligned())
            return;
        if (maxDay > 0) {
            let lstDateToDelete = [];
            const maxDayMS = maxDay * 86400000;
            const minDateMS = new Date().valueOf() - maxDayMS;
            for (let index = 0; index < this.lstDate.length; index += 1) {
                if (this.lstDate[index].get() <= minDateMS) {
                    lstDateToDelete.push(this.lstDate[index].get());
                }
            }
            for (let elt of lstDateToDelete) {
                let id = this.lstDate.indexOf(elt);
                this.lstDate.splice(id, 1);
                this.lstItem.splice(id, 1);
                // a value inserted later at this date goes to a new archive, not the purged one
                this.itemLoadedDictionary.delete(elt);
            }
        }
        else if (maxDay === 0) {
            this.lstDate.clear();
            this.lstItem.clear();
            this.itemLoadedDictionary.clear();
        }
    }
}
exports.SpinalTimeSeriesArchive = SpinalTimeSeriesArchive;
/**
 * number of days a read loads ahead : more is faster on long intervals, but
 * the hub sends them in one answer, that the program handles at once
 */
SpinalTimeSeriesArchive.loadAhead = 8;
/** an archive whose dates do not match its days, see SpinalTimeSeriesArchive.realign */
class MisalignedError extends Error {
    constructor(archive, date, day) {
        super(day !== undefined
            ? `the date ${new Date(date).toISOString()} of the timeseries archive ${archive._server_id} holds the day ${new Date(day.dateDay.get()).toISOString()}`
            : `the timeseries archive ${archive._server_id} has ${archive.getDates().length} dates for another number of days`);
        this.name = 'MisalignedError';
    }
}
/** true when the archive holds the day of date, or does not say which day it holds */
function isDayOf(day, date) {
    const dateDay = day === null || day === void 0 ? void 0 : day.dateDay;
    if (dateDay === undefined || typeof dateDay.get !== 'function')
        return true;
    return dateDay.get() === date;
}
/** the day an archive holds, NaN for an empty pointer */
async function dayOfPtr(ptr) {
    if (!ptr || (ptr.data.model === undefined && !ptr.data.value))
        return NaN;
    const day = await new Promise((resolve, reject) => {
        if (ptr.data.model !== undefined)
            resolve(ptr.data.model);
        else
            ptr.load((element, error) => {
                // maybe the hub that does not answer : nothing is changed, tried again on the next call
                if (element && !error)
                    resolve(element);
                else
                    reject(new Error(`the timeseries day archive ${ptr.data.value} could not be loaded`));
            });
    });
    const dateDay = day.dateDay;
    if (dateDay === undefined || typeof dateDay.get !== 'function') {
        // no way to tell its day : nothing is changed
        throw new Error(`the timeseries day archive ${day._server_id} does not say which day it holds`);
    }
    return dateDay.get();
}
/**
 * Pushes the values of a day that are in the interval, the way the reading
 * always went : the day of the start skips the values before it, and the
 * interval is over at the first value after its end. Returns false then.
 */
function readDay(archive, dayDate, interval, out) {
    repairLength(archive);
    const archiveLen = archive.length.get();
    let index = 0;
    if (interval.normalizedStart === dayDate) {
        for (; index < archiveLen; index += 1) {
            if (archive.get(index).date >= interval.startEpoch)
                break;
        }
    }
    for (; index < archiveLen; index += 1) {
        const dateValue = archive.get(index);
        // skip empty timeseries, and the dates before the day (the values a reused day had)
        if (typeof archive.isDateOfDay === 'function' ? !archive.isDateOfDay(dateValue.date) : dateValue.date === 0)
            continue;
        if (dateValue.date > interval.endEpoch || dateValue.date < interval.normalizedStart)
            return false;
        out.push(dateValue);
    }
    return true;
}
/** Fix added for weird case where archive.length has been corrupted. */
function repairLength(archive) {
    var _a;
    if ((_a = archive.length) === null || _a === void 0 ? void 0 : _a.get())
        return;
    const incorrectlyNamedAttr = archive._attribute_names.find((attrName) => {
        return !['lstDate', 'lstValue', 'length', 'dateDay'].includes(attrName);
    });
    if (incorrectlyNamedAttr) {
        const lengthValue = archive[incorrectlyNamedAttr].get();
        archive.add_attr('length', lengthValue);
        archive.rem_attr(incorrectlyNamedAttr);
    }
}
spinal_core_connectorjs_1.spinalCore.register_models(SpinalTimeSeriesArchive);
//# sourceMappingURL=SpinalTimeSeriesArchive.js.map