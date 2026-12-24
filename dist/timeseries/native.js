"use strict";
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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.BUCKET_WIDTH = exports.NativeArchiveView = exports.DAY = void 0;
exports.roundTo = roundTo;
exports.setSeriesDecimals = setSeriesDecimals;
exports.roundForSeries = roundForSeries;
exports.storeOf = storeOf;
exports.hubCreatesNative = hubCreatesNative;
exports.hubHasTypes = hubHasTypes;
exports.newStore = newStore;
exports.valueTypeOf = valueTypeOf;
exports.valueTypeFor = valueTypeFor;
exports.valueAs = valueAs;
exports.timeOf = timeOf;
exports.dayOf = dayOf;
exports.syncMaxDay = syncMaxDay;
exports.nativeAdd = nativeAdd;
exports.nativeIntervalGen = nativeIntervalGen;
exports.nativeInterval = nativeInterval;
exports.nativeLastAt = nativeLastAt;
exports.nativeCurrent = nativeCurrent;
exports.nativeDay = nativeDay;
exports.nativeDays = nativeDays;
exports.nativeDurations = nativeDurations;
exports.durationsOf = durationsOf;
exports.hubHasLongRetention = hubHasLongRetention;
exports.widthOf = widthOf;
exports.foldBuckets = foldBuckets;
exports.nativeBuckets = nativeBuckets;
exports.nativeReducedRead = nativeReducedRead;
exports.nativeReducedSpans = nativeReducedSpans;
exports.nativeGetRule = nativeGetRule;
exports.nativeSetRule = nativeSetRule;
exports.nativeClearRule = nativeClearRule;
exports.nativeInfo = nativeInfo;
exports.hubTimeSeriesCounters = hubTimeSeriesCounters;
exports.nativeAddMany = nativeAddMany;
const connector = __importStar(require("spinal-core-connectorjs"));
const spinal_core_connectorjs_1 = require("spinal-core-connectorjs");
const SpinalTimeSeriesConfig_1 = require("../SpinalTimeSeriesConfig");
const SpinalTimeSeriesArchiveDay_1 = require("./SpinalTimeSeriesArchiveDay");
/*
 * Series kept by the hub (SpinalHub 4.5.0 "timeseries", docs/feature-timeseries.md): the SpinalTimeSeries holds a
 * `store` (the TimeSeries model of spinal-core-connectorjs 2.7) in place of the archive of days. The functions below
 * read the series through it, with the results the archive gave. They only use model fields: the series may be an
 * instance of an older copy of SpinalTimeSeries (connectorjs keeps the first class registered under a name).
 */
exports.DAY = 86400000;
/** the last date a Date can hold: the start of a range that gives the last value */
const MAX_DATE = 8.64e15;
const SCALE = [1, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9];
/**
 * value rounded to decimals as the hub does (SpinalHub TimeSeries::round_to): half away from zero; -1, NaN, the
 * infinities and numbers too large to have decimals as they are; never -0
 */
function roundTo(value, decimals) {
    if (decimals < 0 || !Number.isFinite(value))
        return value;
    const p = SCALE[Math.min(decimals, SCALE.length - 1)];
    const scaled = value * p;
    if (!(Math.abs(scaled) < 4503599627370496))
        return value;
    const r = (scaled < 0 ? -Math.round(-scaled) : Math.round(scaled)) / p;
    return r === 0 ? 0 : r;
}
/** the decimals of each series, set from the endpoint before each write (not a field of the model: not shared) */
const decimalsOfSeries = new WeakMap();
/** the decimals the numbers written to the series keep from now on; given to its store on a hub that rounds */
function setSeriesDecimals(timeSeries, decimals) {
    decimalsOfSeries.set(timeSeries, decimals);
    const store = storeOf(timeSeries);
    if (store)
        syncDecimals(store, decimals);
}
/** a number written to the series, rounded to its decimals (other values, or a series with none set: as they are) */
function roundForSeries(timeSeries, value) {
    const decimals = decimalsOfSeries.get(timeSeries);
    if (decimals === undefined || typeof value !== 'number')
        return value;
    return roundTo(value, decimals);
}
/** the store rounds too (and keeps the setting for a compressed storage), on a hub naming timeseries-decimals */
function syncDecimals(store, decimals) {
    if (typeof store.setDecimals !== 'function' || store.decimals === decimals)
        return;
    const hasDecimals = store.constructor.hasDecimals;
    if (typeof hasDecimals === 'function' && hasDecimals())
        store.setDecimals(decimals);
}
function connectorTimeSeries() {
    return connector.TimeSeries;
}
/**
 * The store of a series kept by the hub, undefined for a series of days (1.x). Throws when the series has a store
 * this connector cannot use (spinal-core-connectorjs before 2.7).
 */
function storeOf(timeSeries) {
    const store = timeSeries === null || timeSeries === void 0 ? void 0 : timeSeries.store;
    if (store === undefined || store === null)
        return undefined;
    if (typeof store.range !== 'function') {
        throw new Error('this time series is kept by the hub: spinal-core-connectorjs 2.7 or later is needed to read it');
    }
    return store;
}
/**
 * Whether the new series are created in the hub: the connector has the TimeSeries model and the hub names
 * "timeseries-native" (its series were converted, or it was started with --timeseries-native). Elsewhere the new
 * series stay series of days, which the programs not updated yet read.
 */
function hubCreatesNative() {
    var _a, _b;
    if (!connectorTimeSeries())
        return false;
    const fs = (_b = (_a = spinal_core_connectorjs_1.FileSystem).get_inst) === null || _b === void 0 ? void 0 : _b.call(_a);
    return !!fs && typeof fs._hub_has === 'function' && fs._hub_has('timeseries-native');
}
/** whether the hub keeps booleans and texts in its series, and the time each value held (feature timeseries-types) */
function hubHasTypes() {
    var _a, _b;
    if (!connectorTimeSeries())
        return false;
    const fs = (_b = (_a = spinal_core_connectorjs_1.FileSystem).get_inst) === null || _b === void 0 ? void 0 : _b.call(_a);
    return !!fs && typeof fs._hub_has === 'function' && fs._hub_has('timeseries-types');
}
function newStore(maxDay, valueType = 'number') {
    const TimeSeries = connectorTimeSeries();
    if (!TimeSeries)
        throw new Error('spinal-core-connectorjs 2.7 or later is needed for a series kept by the hub');
    if (valueType === 'number')
        return new TimeSeries(maxDay);
    const store = new TimeSeries(maxDay, valueType);
    if (store.kind !== valueType) {
        throw new Error(`spinal-core-connectorjs with the time series of booleans and texts is needed for a ${valueType} series`);
    }
    return store;
}
/** the type of the values of a series: numbers for a series of days (1.x) */
function valueTypeOf(timeSeries) {
    var _a, _b;
    return (_b = (_a = storeOf(timeSeries)) === null || _a === void 0 ? void 0 : _a.kind) !== null && _b !== void 0 ? _b : 'number';
}
/** the type of series a value asks for */
function valueTypeFor(value) {
    if (typeof value === 'string')
        return 'text';
    if (typeof value === 'boolean')
        return 'boolean';
    return 'number';
}
/**
 * A value given to a series of another type: a number series takes a boolean as 1 / 0 and a text as its number (NaN
 * if it is not one), a boolean series takes a number as true but 0 and the texts "true" / "false" (or a number), a
 * text series takes anything as its text.
 */
function valueAs(value, valueType) {
    if (valueType === 'text')
        return typeof value === 'string' ? value : String(value);
    if (valueType === 'boolean') {
        if (typeof value === 'boolean')
            return value;
        if (typeof value === 'string') {
            const text = value.trim().toLowerCase();
            if (text === 'true')
                return true;
            if (text === 'false')
                return false;
            value = text === '' ? NaN : Number(text);
        }
        const n = Number(value);
        return isNaN(n) ? NaN : n !== 0;
    }
    if (typeof value === 'boolean')
        return value ? 1 : 0;
    if (typeof value === 'string' && value.trim() === '')
        return NaN; // Number('') is 0
    return Number(value);
}
function timeOf(date, what) {
    const time = typeof date === 'number' ? date : new Date(date).getTime();
    if (isNaN(time))
        throw `the value '${what}' [${date}] is not a valid date`;
    return time;
}
function dayOf(time) {
    return new Date(time).setUTCHours(0, 0, 0, 0);
}
/** the retention of the series (its maxDay, the source of truth as in 1.x) given to the store before a write */
function syncMaxDay(timeSeries, store) {
    var _a;
    const maxDay = typeof ((_a = timeSeries.maxDay) === null || _a === void 0 ? void 0 : _a.get) === 'function' ? timeSeries.maxDay.get() : SpinalTimeSeriesConfig_1.SpinalTimeSeriesConfig.MAX_DAY;
    if (store.maxDay !== maxDay)
        store.setMaxDay(maxDay);
    return maxDay;
}
/**
 * push and insert: the hub puts the value at its place (a date it has gets the new value). Resolves once the value is
 * queued, as 1.x once the model was changed: the values of a few ms go in one command, sent before any read of the
 * series, so a program pushing to many series one after the other does not wait for each.
 */
async function nativeAdd(timeSeries, store, value, date) {
    var _a;
    if (syncMaxDay(timeSeries, store) === 0)
        return; // 1.x keeps nothing either
    void store.insert(roundForSeries(timeSeries, valueAs(value, (_a = store.kind) !== null && _a !== void 0 ? _a : 'number')), date);
}
async function* nativeIntervalGen(store, start, end, includeLastBeforeStart) {
    const s = timeOf(start, 'start');
    const e = timeOf(end, 'end');
    for await (const value of store.rangeGen(s, e, includeLastBeforeStart))
        yield value;
}
async function nativeInterval(store, start, end, includeLastBeforeStart) {
    const out = [];
    for await (const value of nativeIntervalGen(store, start, end, includeLastBeforeStart))
        out.push(value);
    return out;
}
/** the last value at or before a date, null if none (getLastTimeSeriesAtDate of 1.x) */
async function nativeLastAt(store, date) {
    const time = timeOf(date, 'date');
    const page = await store.range(time, time, { lastBeforeStart: true, limit: 1 });
    return page.values.length > 0 ? page.values[page.values.length - 1] : null;
}
/** the last value of today (UTC), as 1.x getCurrent gave it: undefined if today has none */
async function nativeCurrent(timeSeries, store) {
    var _a;
    if (((_a = timeSeries.maxDay) === null || _a === void 0 ? void 0 : _a.get()) === 0)
        return { date: NaN, value: NaN };
    const today = dayOf(Date.now());
    const last = await nativeLastAt(store, today + exports.DAY - 1);
    return last && dayOf(last.date) === today ? last : undefined;
}
/**
 * The values of a UTC day in a SpinalTimeSeriesArchiveDay of their own (not in the hub: changing it changes nothing),
 * for the code reading days as 1.x gave them. Rejects as 1.x when the day has no value.
 */
async function nativeDay(store, date) {
    if (store.kind === 'text') {
        throw new Error('a text series has no archive of days: read its values with getFromIntervalTime');
    }
    const day = dayOf(timeOf(date, 'date'));
    const values = await nativeInterval(store, day, day + exports.DAY - 1, false);
    if (values.length === 0)
        throw new Error(`Date '${date}' not found.`);
    const archive = new SpinalTimeSeriesArchiveDay_1.SpinalTimeSeriesArchiveDay(values.length);
    archive.dateDay.set(day);
    for (const v of values)
        archive.push(Number(v.value), v.date); // a boolean: 1 / 0
    return archive;
}
/** the UTC days with values, start of each, from start to end */
async function nativeDays(store, start = 0, end = MAX_DATE) {
    return (await store.days(timeOf(start, 'start'), timeOf(end, 'end'))).map((d) => d.day);
}
/** how long each value held from start to end, computed by the hub */
async function nativeDurations(store, start, end) {
    if (typeof store.durations !== 'function') {
        throw new Error('spinal-core-connectorjs with the time series of booleans and texts is needed for the time per value');
    }
    return store.durations(timeOf(start, 'start'), timeOf(end, 'end'));
}
/**
 * How long each value held from start to end, as the hub computes it, from the values of the range with the last one
 * before start (getFromIntervalTime(start, end, true)): the value before start counts from start, the last one holds
 * up to end, or now if earlier (a value dated after now: up to it); a value that held no time is left out. Sorted by
 * value (NaN last), false before true, texts in their order.
 */
function durationsOf(values, start, end, now = Date.now()) {
    var _a;
    if (values.length === 0 || end < start)
        return [];
    let stop = Math.min(end, now);
    const last = values[values.length - 1].date;
    if (last >= start && last > stop)
        stop = Math.min(end, last);
    const held = new Map(); // NaN is one key, 0 and -0 too
    for (let i = 0; i < values.length; i += 1) {
        const from = Math.max(values[i].date, start);
        const to = i + 1 < values.length ? values[i + 1].date : stop;
        if (to - from > 0)
            held.set(values[i].value, ((_a = held.get(values[i].value)) !== null && _a !== void 0 ? _a : 0) + to - from);
    }
    const order = (a, b) => {
        if (typeof a === 'number' && isNaN(a))
            return typeof b === 'number' && isNaN(b) ? 0 : 1;
        if (typeof b === 'number' && isNaN(b))
            return -1;
        return a < b ? -1 : a > b ? 1 : 0;
    };
    return [...held.keys()].sort(order).map((value) => ({ value, duration: held.get(value) }));
}
/**
 * What getArchive gives for a series kept by the hub: the reading methods of SpinalTimeSeriesArchive, through the
 * hub. getDates is the days at the time of getArchive (it was a list of the models). Writing goes through the series
 * (push, insert): the methods that created days refuse.
 */
class NativeArchiveView {
    constructor(store, days) {
        this.store = store;
        this.initialBlockSize = new spinal_core_connectorjs_1.Val(SpinalTimeSeriesConfig_1.SpinalTimeSeriesConfig.INIT_BLOCK_SIZE);
        this.dates = new spinal_core_connectorjs_1.Lst(days);
    }
    static async of(store) {
        return new NativeArchiveView(store, await nativeDays(store));
    }
    getDates() {
        return this.dates;
    }
    dateExist(date) {
        const day = dayOf(timeOf(date, 'date'));
        for (let idx = 0; idx < this.dates.length; idx += 1) {
            if (this.dates[idx].get() === day)
                return true;
        }
        return false;
    }
    getFromIntervalTimeGen(start = 0, end = Date.now(), includeLastBeforeStart = false) {
        return nativeIntervalGen(this.store, start, end, includeLastBeforeStart);
    }
    getFromIntervalTime(start, end = Date.now(), includeLastBeforeStart = false) {
        return nativeInterval(this.store, start, end, includeLastBeforeStart);
    }
    getLastTimeSeriesAtDate(date) {
        return nativeLastAt(this.store, date);
    }
    getArchiveAtDate(date) {
        return nativeDay(this.store, date);
    }
    getTodayArchive() {
        return nativeDay(this.store, Date.now());
    }
    getOrCreateArchiveAtDate() {
        return Promise.reject(new Error('this time series is kept by the hub: add values with push or insert'));
    }
    isAligned() {
        return true;
    }
    realign() {
        return Promise.resolve();
    }
    /** the hub drops the days older than maxDay itself */
    purgeArchive() { }
}
exports.NativeArchiveView = NativeArchiveView;
// ---------------------------------------------------------------- the long retention (SpinalHub stage 2)
/** the default width of the buckets: 15 minutes */
exports.BUCKET_WIDTH = 900000;
/**
 * Whether the hub keeps the past of its series reduced and takes their rules and B (it names "timeseries-batch") and
 * the connector reads it (TimeSeries.hasLongRetention).
 */
function hubHasLongRetention() {
    const TimeSeries = connectorTimeSeries();
    return !!TimeSeries && typeof TimeSeries.hasLongRetention === 'function' && TimeSeries.hasLongRetention();
}
/** the store reads the reduced past: a series kept by the hub, a connector that has it, a hub that does it */
function longStore(store) {
    return !!store && typeof store.read === 'function' && typeof store.rowsGen === 'function' && hubHasLongRetention();
}
/** a width of buckets in ms ('15m', '1h', '900s', '500ms' or ms), dividing a day */
function widthOf(width) {
    var _a;
    let ms;
    if (typeof width === 'number')
        ms = width;
    else {
        const m = /^(\d{1,9})(ms|s|m|h)?$/.exec(width.trim());
        ms = m ? Number(m[1]) * ({ ms: 1, s: 1000, m: 60000, h: 3600000 }[(_a = m[2]) !== null && _a !== void 0 ? _a : 'ms']) : NaN;
    }
    if (!Number.isInteger(ms) || ms <= 0 || exports.DAY % ms !== 0)
        throw new RangeError(`a width of buckets must divide a day (${width})`);
    return ms;
}
/**
 * The values folded into buckets of `width` ms as the hub folds them (count with the NaN, min / max / first / last /
 * mean of the others; a boolean 1 / 0), in date order: for a series of days (1.x) and a hub without the long retention.
 */
function foldBuckets(values, width) {
    const out = [];
    let b = null;
    for (const v of values) {
        const start = Math.floor(v.date / width) * width;
        if (!b || b.start !== start) {
            if (b)
                out.push(closeBucket(b));
            b = { start, width, count: 0, min: NaN, max: NaN, first: NaN, last: NaN, mean: NaN, sum: 0, valid: 0 };
        }
        b.count++;
        const n = typeof v.value === 'boolean' ? (v.value ? 1 : 0) : Number(v.value);
        if (isNaN(n))
            continue;
        if (b.valid++ === 0) {
            b.min = b.max = b.first = n;
        }
        else {
            if (n < b.min)
                b.min = n;
            if (n > b.max)
                b.max = n;
        }
        b.last = n;
        b.sum += n;
    }
    if (b)
        out.push(closeBucket(b));
    return out;
}
function closeBucket(b) {
    const { sum, valid, ...out } = b;
    out.mean = valid > 0 ? sum / valid : NaN;
    return out;
}
/**
 * The buckets of `width` ms from start to end: folded by the hub (its buckets where it reduced, never narrower than
 * them) on a hub with the long retention, folded here from the values elsewhere (a series of days, an older hub or
 * connector). A text series has none.
 */
async function nativeBuckets(timeSeries, start, end, width = exports.BUCKET_WIDTH) {
    const w = widthOf(width);
    const s = timeOf(start, 'start');
    const e = timeOf(end, 'end');
    const store = storeOf(timeSeries);
    if ((store === null || store === void 0 ? void 0 : store.kind) === 'text')
        throw new Error('a text series has no buckets: read its values');
    if (longStore(store)) {
        const out = [];
        for await (const row of store.rowsGen(s, e, { step: w }))
            out.push(row);
        return out;
    }
    const values = [];
    if (store)
        for await (const v of nativeIntervalGen(store, s, e, false))
            values.push(v);
    else
        values.push(...(await timeSeries.getFromIntervalTime(s, e, false)));
    return foldBuckets(values, w);
}
/**
 * The range as the hub keeps it: the values where it has them, the buckets where it reduced, the parts reduced
 * (resolution 'raw': the values at full resolution only; 'buckets': buckets over the whole range, of `step` ms). A
 * series of days or an older hub: every value (no part reduced), or the values folded here for 'buckets'.
 */
async function nativeReducedRead(timeSeries, start, end, options = {}) {
    var _a, _b;
    const s = timeOf(start, 'start');
    const e = timeOf(end, 'end');
    const store = storeOf(timeSeries);
    const resolution = (_a = options.resolution) !== null && _a !== void 0 ? _a : 'auto';
    if (longStore(store)) {
        const got = await store.read(s, e, { resolution, step: options.step });
        return { values: got.values, buckets: got.rows, reduced: got.reduced };
    }
    if (resolution === 'buckets') {
        return { values: [], buckets: await nativeBuckets(timeSeries, s, e, (_b = options.step) !== null && _b !== void 0 ? _b : exports.BUCKET_WIDTH), reduced: [] };
    }
    const values = store ? await nativeInterval(store, s, e, false) : await timeSeries.getFromIntervalTime(s, e, false);
    return { values, buckets: [], reduced: [] };
}
/** the parts of the range the hub keeps reduced; none for a series of days or on an older hub (it reduces nothing) */
async function nativeReducedSpans(timeSeries, start = 0, end = Date.now()) {
    const store = storeOf(timeSeries);
    if (!longStore(store) || typeof store.reducedSpans !== 'function')
        return [];
    return store.reducedSpans(timeOf(start, 'start'), timeOf(end, 'end'));
}
/** the store of a series that can have a rule; throws a clear error otherwise (the connector's own on an older hub) */
function ruleStore(timeSeries, what) {
    const store = storeOf(timeSeries);
    if (!store)
        throw new Error(`${what}: a series of days (1.x) has no rule: only a series kept by the hub has one`);
    if (typeof store.getRule !== 'function') {
        throw new Error(`${what}: spinal-core-connectorjs with the long retention of the time series is needed`);
    }
    return store;
}
async function nativeGetRule(timeSeries) {
    return ruleStore(timeSeries, 'getRule').getRule();
}
async function nativeSetRule(timeSeries, rule) {
    return ruleStore(timeSeries, 'setRule').setRule(rule);
}
async function nativeClearRule(timeSeries) {
    return ruleStore(timeSeries, 'clearRule').clearRule();
}
async function nativeInfo(timeSeries) {
    return ruleStore(timeSeries, 'getInfo').info();
}
/** the counters of the time series of the hub (null until written; the connector's error on an older hub) */
async function hubTimeSeriesCounters() {
    const TimeSeries = connectorTimeSeries();
    if (!TimeSeries || typeof TimeSeries.hubCounters !== 'function') {
        throw new Error('spinal-core-connectorjs with the long retention of the time series is needed');
    }
    return TimeSeries.hubCounters();
}
/**
 * Adds the values of many series: one command B a group on a hub with the long retention (the values converted and
 * rounded as push does), the result of each item; elsewhere each value inserted as insert does (taken: all of them).
 * The series of days (1.x) are written as insert does too.
 */
async function nativeAddMany(items) {
    var _a;
    const results = items.map(() => undefined);
    const batched = [];
    const TimeSeries = connectorTimeSeries();
    const canBatch = !!TimeSeries && typeof TimeSeries.addMany === 'function' && hubHasLongRetention();
    for (let index = 0; index < items.length; index++) {
        const { timeSeries, values } = items[index];
        const store = storeOf(timeSeries);
        if (store && canBatch) {
            if (syncMaxDay(timeSeries, store) === 0) {
                results[index] = { taken: 0, refused: 0, code: 0, reason: 'taken' };
                continue;
            }
            const kind = (_a = store.kind) !== null && _a !== void 0 ? _a : 'number';
            const converted = values.map((v) => ({
                date: timeOf(v.date, 'date'),
                value: roundForSeries(timeSeries, valueAs(v.value, kind)),
            }));
            batched.push({ index, series: store, values: converted });
            continue;
        }
        // one value at a time, as insert
        let taken = 0;
        try {
            for (const v of values) {
                await timeSeries.insert(store ? v.value : roundForSeries(timeSeries, valueAs(v.value, 'number')), v.date);
                taken++;
            }
            results[index] = { taken, refused: 0, code: 0, reason: 'taken' };
        }
        catch (error) {
            results[index] = { taken, refused: values.length - taken, code: -1, reason: 'failed', error: error };
        }
    }
    if (batched.length > 0) {
        const got = await TimeSeries.addMany(batched.map((b) => ({ series: b.series, values: b.values })));
        got.forEach((r, k) => {
            const out = { taken: r.taken, refused: r.refused, code: r.code, reason: r.reason };
            if (r.error)
                out.error = r.error;
            results[batched[k].index] = out;
        });
    }
    return results;
}
//# sourceMappingURL=native.js.map