"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SpinalTimeSeries = void 0;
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
const genUID_1 = require("../utils/genUID");
const loadPtr_1 = require("../utils/loadPtr");
const lastDateValue_1 = require("../utils/lastDateValue");
const SpinalTimeSeriesArchive_1 = require("./SpinalTimeSeriesArchive");
const SpinalTimeSeriesConfig_1 = require("../SpinalTimeSeriesConfig");
const native_1 = require("./native");
/**
 * @class SpinalTimeSeries
 * @property {Str} id
 * @property {Val} maxDay
 * @property {Ptr<SpinalTimeSeriesArchive>} archive
 * @property {Ptr<SpinalTimeSeriesArchiveDay>} currentArchive
 * @property {TimeSeries} store the values kept by the hub (2.0): in place of archive and currentArchive
 * @template V the values: numbers, or booleans or texts for a series kept by the hub (getValueType)
 * @extends {Model}
 */
class SpinalTimeSeries extends spinal_core_connectorjs_1.Model {
    /**
     * Creates an instance of SpinalTimeSeries.
     * @param {number} [initialBlockSize=SpinalTimeSeriesConfig.INIT_BLOCK_SIZE]
     * @param {number} [maxDay=SpinalTimeSeriesConfig.MAX_DAY] number of days to keep, default 2 days
     * ```
     * < 0 = keep infinitly
     * 0 = no timeseries
     * > 0 = nbr of day to keep
     * ```
     * @param {boolean} [native] kept by the hub (a `store`, no archive of days); by default when the hub names
     * "timeseries-native" (its series were converted, or it runs with --timeseries-native)
     * @param {SpinalTimeSeriesValueType} [valueType='number'] 'boolean' or 'text': a series kept by the hub (only the
     * hub keeps them), by default when the hub names "timeseries-types"; throws if it does not
     * @memberof SpinalTimeSeries
     */
    constructor(initialBlockSize = SpinalTimeSeriesConfig_1.SpinalTimeSeriesConfig.INIT_BLOCK_SIZE, maxDay = SpinalTimeSeriesConfig_1.SpinalTimeSeriesConfig.MAX_DAY, native, valueType = 'number') {
        super();
        // the archive of the last day pushed to, at hand for the next pushes
        this.dayCache = null;
        this.archiveProm = null;
        this.dayCache = null;
        this.loadPtrDictionary = new Map();
        if (spinal_core_connectorjs_1.FileSystem._sig_server === false)
            return;
        const typed = valueType !== 'number';
        if (typed && (native === false || (native === undefined && !(0, native_1.hubHasTypes)()))) {
            throw new Error(`a ${valueType} series is kept by the hub: SpinalHub 4.5.0 with timeseries-types is needed`);
        }
        if (native !== null && native !== void 0 ? native : (typed || (0, native_1.hubCreatesNative)())) {
            this.add_attr({
                id: (0, genUID_1.genUID)(),
                maxDay,
                store: (0, native_1.newStore)(maxDay, valueType),
            });
            return;
        }
        const archive = new SpinalTimeSeriesArchive_1.SpinalTimeSeriesArchive(initialBlockSize);
        this.archiveProm = Promise.resolve(archive);
        this.add_attr({
            id: (0, genUID_1.genUID)(),
            maxDay,
            archive: new spinal_core_connectorjs_1.Ptr(archive),
            currentArchive: new spinal_core_connectorjs_1.Ptr(0),
            currentData: 0,
        });
    }
    /**
     * @param {(number|string|Date)} [start=0]
     * @param {(number|string|Date)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue<V>>>}
     * @memberof SpinalTimeSeries
     */
    async getFromIntervalTimeGen(start = 0, end = Date.now(), includeLastBeforeStart = false) {
        const store = (0, native_1.storeOf)(this);
        if (store)
            return (0, native_1.nativeIntervalGen)(store, start, end, includeLastBeforeStart);
        const archive = await this.getArchive();
        // a series of days holds numbers
        return archive.getFromIntervalTimeGen(start, end, includeLastBeforeStart);
    }
    /**
     * @param {(number|string|Date)} [start=0]
     * @param {(number|string|Date)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<SpinalDateValue<V>[]>}
     * @memberof SpinalTimeSeries
     */
    async getFromIntervalTime(start = 0, end = Date.now(), includeLastBeforeStart = false) {
        const store = (0, native_1.storeOf)(this);
        if (store)
            return (0, native_1.nativeInterval)(store, start, end, includeLastBeforeStart);
        const archive = await this.getArchive();
        return archive.getFromIntervalTime(start, end, includeLastBeforeStart);
    }
    /**
     * @returns {Promise<SpinalDateValue>}
     * @memberof SpinalTimeSeries
     */
    async getCurrent() {
        const store = (0, native_1.storeOf)(this);
        if (store)
            return (0, native_1.nativeCurrent)(this, store);
        if (this.maxDay.get() === 0) {
            return Promise.resolve({
                date: NaN,
                value: NaN,
            });
        }
        const currentDay = await this.getCurrentDay();
        return (0, lastDateValue_1.lastDateValue)(currentDay);
    }
    async setConfig(initialBlockSize, maxDay) {
        const store = (0, native_1.storeOf)(this);
        // a series kept by the hub has no blocks
        if (!store) {
            const archive = await this.getArchive();
            archive.initialBlockSize.set(initialBlockSize);
        }
        if (typeof this.maxDay === 'undefined') {
            this.add_attr('maxDay', maxDay);
        }
        else
            this.maxDay.set(maxDay);
        if (store)
            (0, native_1.syncMaxDay)(this, store);
    }
    /**
     * Adds a value at the end of the timeseries.
     *
     * The date defaults to the moment push is called, not to the moment the
     * value is stored : when the archive of the day has to be loaded first, the
     * hub may take long to answer (or be down), and the value keeps its time.
     * A value of another type than the series' is converted (see getValueType): a number series takes a boolean as
     * 1 / 0 and a text as its number, a boolean series a number as true but 0, a text series anything as its text.
     * @param {V} value
     * @param {(number|string|Date)} [date=Date.now()] the time of the measure
     * @return {*}  {Promise<void>}
     * @memberof SpinalTimeSeries
     */
    async push(value, date = Date.now()) {
        const time = new Date(date).getTime();
        if (isNaN(time))
            throw new Error(`the value [${date}] is not a valid date`);
        const store = (0, native_1.storeOf)(this);
        if (store)
            return (0, native_1.nativeAdd)(this, store, value, time);
        const archive = await this.getArchive();
        if (this.maxDay.get() !== 0) {
            const day = await this.getDayArchive(time);
            day.push((0, native_1.roundForSeries)(this, (0, native_1.valueAs)(value, 'number')), time);
        }
        archive.purgeArchive(this.maxDay.get());
    }
    /**
     * @param {V} value converted as push does
     * @returns {Promise<void>}
     * @memberof SpinalTimeSeries
     */
    async insert(value, date) {
        const store = (0, native_1.storeOf)(this);
        if (store) {
            const time = new Date(date).getTime();
            if (isNaN(time))
                throw new Error(`the value [${date}] is not a valid date`);
            return (0, native_1.nativeAdd)(this, store, value, time);
        }
        let currentDay;
        const archive = await this.getArchive();
        if (this.maxDay.get() !== 0) {
            currentDay = await archive.getOrCreateArchiveAtDate(date, this.maxDay.get());
            currentDay.insert((0, native_1.roundForSeries)(this, (0, native_1.valueAs)(value, 'number')), date);
        }
        archive.purgeArchive(this.maxDay.get());
    }
    /**
     * @param {(number | string | Date)} date
     * @returns {Promise<SpinalTimeSeriesArchiveDay>}
     * @memberof SpinalTimeSeries
     */
    async getDataOfDay(date) {
        const store = (0, native_1.storeOf)(this);
        // kept by the hub: the values of the day in a day of their own (changing it changes nothing)
        if (store)
            return (0, native_1.nativeDay)(store, date);
        const archive = await this.getArchive();
        return archive.getArchiveAtDate(date);
    }
    /** whether the series is kept by the hub (a `store`), not as days of models */
    isNative() {
        return (0, native_1.storeOf)(this) !== undefined;
    }
    /** what the series holds: numbers (always for a series of days), booleans or texts */
    getValueType() {
        return (0, native_1.valueTypeOf)(this);
    }
    /**
     * How long each value held from start to end, in ms, sorted by value: the time in each state of a boolean or text
     * series (or of a number series holding a few values). The value before start counts from start; the last one holds
     * up to end, or now if earlier.
     */
    async getDurations(start, end = Date.now()) {
        const store = (0, native_1.storeOf)(this);
        if (store)
            return (0, native_1.nativeDurations)(store, start, end);
        const s = (0, native_1.timeOf)(start, 'start');
        const e = (0, native_1.timeOf)(end, 'end');
        return (0, native_1.durationsOf)(await this.getFromIntervalTime(s, e, true), s, e);
    }
    /**
     * Buckets of `width` ms (default 15 minutes; '15m', '1h' or ms, dividing a day) from start to end: count, min, max,
     * first, last, mean of the values of each. On a hub keeping the past reduced, folded by the hub, its buckets where
     * it reduced (never narrower than them); for a series of days or on an older hub, folded here from the values. A
     * text series has none.
     */
    getBuckets(start, end = Date.now(), width = native_1.BUCKET_WIDTH) {
        return (0, native_1.nativeBuckets)(this, start, end, width);
    }
    /**
     * The range as the hub keeps it, said as such: the values where it has them, the buckets where it reduced the past
     * (numbers), the changes where it kept them (booleans, texts: given as values), and the parts reduced. resolution
     * 'raw': the values at full resolution only; 'buckets': buckets over the whole range (step: their width). A series
     * of days or a hub that reduces nothing: every value, no part reduced. getFromIntervalTime is unchanged: on a
     * reduced range it gives one point per bucket (the last value, at its date), and getReducedSpans says where.
     */
    getFromIntervalTimeReduced(start, end = Date.now(), options = {}) {
        return (0, native_1.nativeReducedRead)(this, start, end, options);
    }
    /** the parts of the range the hub keeps reduced, in date order (none for a series of days or on an older hub) */
    getReducedSpans(start = 0, end = Date.now()) {
        return (0, native_1.nativeReducedSpans)(this, start, end);
    }
    /** the rule of the series kept by the hub, the levels it follows, the days kept */
    getRule() {
        return (0, native_1.nativeGetRule)(this);
    }
    /**
     * Gives the series kept by the hub its own rule (e.g. `{ fullDays: 1, width1: '1m' }`, `{ neverReduced: true }`);
     * resolves once the hub follows it, rejects when it refused it (the series keeps its rule). The maxDay of the series
     * is not part of it.
     */
    setRule(rule) {
        return (0, native_1.nativeSetRule)(this, rule);
    }
    /** the hub's rule again */
    clearRule() {
        return (0, native_1.nativeClearRule)(this);
    }
    /** the rule, the levels followed and the counters of the series (values added, refused, segments by width) */
    getInfo() {
        return (0, native_1.nativeInfo)(this);
    }
    /**
     * The UTC days with values (the start of each), sorted, from start to end: what `getArchive().getDates()` listed,
     * for both kinds of series.
     */
    async getDays(start = 0, end = 8.64e15) {
        const store = (0, native_1.storeOf)(this);
        if (store)
            return (0, native_1.nativeDays)(store, start, end);
        const s = SpinalTimeSeriesArchive_1.SpinalTimeSeriesArchive.normalizeDate(start);
        const e = new Date(end).getTime();
        const dates = (await this.getArchive()).getDates();
        const days = new Set();
        for (let idx = 0; idx < dates.length; idx += 1) {
            const day = dates[idx].get();
            if (day >= s && day <= e)
                days.add(day);
        }
        return [...days].sort((a, b) => a - b);
    }
    /**
     * @returns {Promise<SpinalTimeSeriesArchive>}
     * @memberof SpinalTimeSeries
     */
    getArchive() {
        const store = (0, native_1.storeOf)(this);
        // kept by the hub: the reading methods of an archive, through the hub
        if (store)
            return native_1.NativeArchiveView.of(store);
        if (this.archiveProm !== null)
            return this.archiveProm;
        const promise = ((0, loadPtr_1.loadPtr)(this.loadPtrDictionary, this.archive));
        this.archiveProm = promise;
        // a failed load is tried again on the next call, instead of failing forever
        promise.catch(() => {
            if (this.archiveProm === promise)
                this.archiveProm = null;
        });
        return promise;
    }
    /**
     * @returns {Promise<SpinalTimeSeriesArchiveDay>}
     * @memberof SpinalTimeSeries
     */
    getCurrentDay() {
        const store = (0, native_1.storeOf)(this);
        if (store)
            return (0, native_1.nativeDay)(store, Date.now());
        return this.getDayArchive(Date.now());
    }
    /**
     * The archive of the day of a date, created if needed. The last one is kept
     * at hand : consecutive pushes do not look for it again.
     */
    getDayArchive(date) {
        const day = SpinalTimeSeriesArchive_1.SpinalTimeSeriesArchive.normalizeDate(date);
        if (this.dayCache !== null && this.dayCache.day === day) {
            return this.dayCache.promise;
        }
        const promise = this.getArchive().then((archive) => archive.getOrCreateArchiveAtDate(day, this.maxDay.get()));
        this.dayCache = { day, promise };
        // a failed load is tried again on the next call
        promise.catch(() => {
            if (this.dayCache !== null && this.dayCache.promise === promise) {
                this.dayCache = null;
            }
        });
        return promise;
    }
    /**
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue<V>>>}
     * @memberof SpinalTimeSeries
     */
    async getDataFromYesterday() {
        const end = new Date().setUTCHours(0, 0, 0, -1);
        const start = new Date(end).setUTCHours(0, 0, 0, 0);
        return this.getFromIntervalTimeGen(start, end);
    }
    /**
     * @alias getDataFromLastDays(1)
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue<V>>>}
     * @memberof SpinalTimeSeries
     */
    getDataFromLast24Hours() {
        return this.getDataFromLastDays(1);
    }
    /**
     * @param {number} [numberOfHours=1]
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue<V>>>}
     * @memberof SpinalTimeSeries
     */
    async getDataFromLastHours(numberOfHours = 1) {
        const end = Date.now();
        const start = new Date();
        start.setUTCHours(start.getUTCHours() - numberOfHours);
        return this.getFromIntervalTimeGen(start, end);
    }
    /**
     * @param {number} [numberOfDays=1]
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue<V>>>}
     * @memberof SpinalTimeSeries
     */
    async getDataFromLastDays(numberOfDays = 1) {
        const end = Date.now();
        const start = new Date();
        start.setDate(start.getDate() - numberOfDays);
        return this.getFromIntervalTimeGen(start, end);
    }
}
exports.SpinalTimeSeries = SpinalTimeSeries;
/**
 * @static
 * @type {string}
 * @memberof SpinalTimeSeries
 */
SpinalTimeSeries.relationName = 'hasTimeSeries';
/**
 * @static
 * @type {string}
 * @memberof SpinalTimeSeries
 */
SpinalTimeSeries.nodeTypeName = 'TimeSeries';
spinal_core_connectorjs_1.spinalCore.register_models(SpinalTimeSeries);
//# sourceMappingURL=SpinalTimeSeries.js.map