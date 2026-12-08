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
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __asyncValues = (this && this.__asyncValues) || function (o) {
    if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
    var m = o[Symbol.asyncIterator], i;
    return m ? m.call(o) : (o = typeof __values === "function" ? __values(o) : o[Symbol.iterator](), i = {}, verb("next"), verb("throw"), verb("return"), i[Symbol.asyncIterator] = function () { return this; }, i);
    function verb(n) { i[n] = o[n] && function (v) { return new Promise(function (resolve, reject) { v = o[n](v), settle(resolve, reject, v.done, v.value); }); }; }
    function settle(resolve, reject, d, v) { Promise.resolve(v).then(function(v) { resolve({ value: v, done: d }); }, reject); }
};
var __await = (this && this.__await) || function (v) { return this instanceof __await ? (this.v = v, this) : new __await(v); }
var __asyncGenerator = (this && this.__asyncGenerator) || function (thisArg, _arguments, generator) {
    if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
    var g = generator.apply(thisArg, _arguments || []), i, q = [];
    return i = {}, verb("next"), verb("throw"), verb("return"), i[Symbol.asyncIterator] = function () { return this; }, i;
    function verb(n) { if (g[n]) i[n] = function (v) { return new Promise(function (a, b) { q.push([n, v, a, b]) > 1 || resume(n, v); }); }; }
    function resume(n, v) { try { step(g[n](v)); } catch (e) { settle(q[0][3], e); } }
    function step(r) { r.value instanceof __await ? Promise.resolve(r.value.v).then(fulfill, reject) : settle(q[0][2], r); }
    function fulfill(value) { resume("next", value); }
    function reject(value) { resume("throw", value); }
    function settle(f, v) { if (f(v), q.shift(), q.length) resume(q[0][0], q[0][1]); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NativeArchiveView = exports.durationsOf = exports.nativeDurations = exports.nativeDays = exports.nativeDay = exports.nativeCurrent = exports.nativeLastAt = exports.nativeInterval = exports.nativeIntervalGen = exports.nativeAdd = exports.syncMaxDay = exports.dayOf = exports.timeOf = exports.valueAs = exports.valueTypeFor = exports.valueTypeOf = exports.newStore = exports.hubHasTypes = exports.hubCreatesNative = exports.storeOf = exports.roundForSeries = exports.setSeriesDecimals = exports.roundTo = exports.DAY = void 0;
const connector = require("spinal-core-connectorjs");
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
exports.roundTo = roundTo;
/** the decimals of each series, set from the endpoint before each write (not a field of the model: not shared) */
const decimalsOfSeries = new WeakMap();
/** the decimals the numbers written to the series keep from now on; given to its store on a hub that rounds */
function setSeriesDecimals(timeSeries, decimals) {
    decimalsOfSeries.set(timeSeries, decimals);
    const store = storeOf(timeSeries);
    if (store)
        syncDecimals(store, decimals);
}
exports.setSeriesDecimals = setSeriesDecimals;
/** a number written to the series, rounded to its decimals (other values, or a series with none set: as they are) */
function roundForSeries(timeSeries, value) {
    const decimals = decimalsOfSeries.get(timeSeries);
    if (decimals === undefined || typeof value !== 'number')
        return value;
    return roundTo(value, decimals);
}
exports.roundForSeries = roundForSeries;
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
exports.storeOf = storeOf;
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
exports.hubCreatesNative = hubCreatesNative;
/** whether the hub keeps booleans and texts in its series, and the time each value held (feature timeseries-types) */
function hubHasTypes() {
    var _a, _b;
    if (!connectorTimeSeries())
        return false;
    const fs = (_b = (_a = spinal_core_connectorjs_1.FileSystem).get_inst) === null || _b === void 0 ? void 0 : _b.call(_a);
    return !!fs && typeof fs._hub_has === 'function' && fs._hub_has('timeseries-types');
}
exports.hubHasTypes = hubHasTypes;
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
exports.newStore = newStore;
/** the type of the values of a series: numbers for a series of days (1.x) */
function valueTypeOf(timeSeries) {
    var _a, _b;
    return (_b = (_a = storeOf(timeSeries)) === null || _a === void 0 ? void 0 : _a.kind) !== null && _b !== void 0 ? _b : 'number';
}
exports.valueTypeOf = valueTypeOf;
/** the type of series a value asks for */
function valueTypeFor(value) {
    if (typeof value === 'string')
        return 'text';
    if (typeof value === 'boolean')
        return 'boolean';
    return 'number';
}
exports.valueTypeFor = valueTypeFor;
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
exports.valueAs = valueAs;
function timeOf(date, what) {
    const time = typeof date === 'number' ? date : new Date(date).getTime();
    if (isNaN(time))
        throw `the value '${what}' [${date}] is not a valid date`;
    return time;
}
exports.timeOf = timeOf;
function dayOf(time) {
    return new Date(time).setUTCHours(0, 0, 0, 0);
}
exports.dayOf = dayOf;
/** the retention of the series (its maxDay, the source of truth as in 1.x) given to the store before a write */
function syncMaxDay(timeSeries, store) {
    var _a;
    const maxDay = typeof ((_a = timeSeries.maxDay) === null || _a === void 0 ? void 0 : _a.get) === 'function' ? timeSeries.maxDay.get() : SpinalTimeSeriesConfig_1.SpinalTimeSeriesConfig.MAX_DAY;
    if (store.maxDay !== maxDay)
        store.setMaxDay(maxDay);
    return maxDay;
}
exports.syncMaxDay = syncMaxDay;
/**
 * push and insert: the hub puts the value at its place (a date it has gets the new value). Resolves once the value is
 * queued, as 1.x once the model was changed: the values of a few ms go in one command, sent before any read of the
 * series, so a program pushing to many series one after the other does not wait for each.
 */
function nativeAdd(timeSeries, store, value, date) {
    var _a;
    return __awaiter(this, void 0, void 0, function* () {
        if (syncMaxDay(timeSeries, store) === 0)
            return; // 1.x keeps nothing either
        void store.insert(roundForSeries(timeSeries, valueAs(value, (_a = store.kind) !== null && _a !== void 0 ? _a : 'number')), date);
    });
}
exports.nativeAdd = nativeAdd;
function nativeIntervalGen(store, start, end, includeLastBeforeStart) {
    return __asyncGenerator(this, arguments, function* nativeIntervalGen_1() {
        var _a, e_1, _b, _c;
        const s = timeOf(start, 'start');
        const e = timeOf(end, 'end');
        try {
            for (var _d = true, _e = __asyncValues(store.rangeGen(s, e, includeLastBeforeStart)), _f; _f = yield __await(_e.next()), _a = _f.done, !_a;) {
                _c = _f.value;
                _d = false;
                try {
                    const value = _c;
                    yield yield __await(value);
                }
                finally {
                    _d = true;
                }
            }
        }
        catch (e_1_1) { e_1 = { error: e_1_1 }; }
        finally {
            try {
                if (!_d && !_a && (_b = _e.return)) yield __await(_b.call(_e));
            }
            finally { if (e_1) throw e_1.error; }
        }
    });
}
exports.nativeIntervalGen = nativeIntervalGen;
function nativeInterval(store, start, end, includeLastBeforeStart) {
    var _a, e_2, _b, _c;
    return __awaiter(this, void 0, void 0, function* () {
        const out = [];
        try {
            for (var _d = true, _e = __asyncValues(nativeIntervalGen(store, start, end, includeLastBeforeStart)), _f; _f = yield _e.next(), _a = _f.done, !_a;) {
                _c = _f.value;
                _d = false;
                try {
                    const value = _c;
                    out.push(value);
                }
                finally {
                    _d = true;
                }
            }
        }
        catch (e_2_1) { e_2 = { error: e_2_1 }; }
        finally {
            try {
                if (!_d && !_a && (_b = _e.return)) yield _b.call(_e);
            }
            finally { if (e_2) throw e_2.error; }
        }
        return out;
    });
}
exports.nativeInterval = nativeInterval;
/** the last value at or before a date, null if none (getLastTimeSeriesAtDate of 1.x) */
function nativeLastAt(store, date) {
    return __awaiter(this, void 0, void 0, function* () {
        const time = timeOf(date, 'date');
        const page = yield store.range(time, time, { lastBeforeStart: true, limit: 1 });
        return page.values.length > 0 ? page.values[page.values.length - 1] : null;
    });
}
exports.nativeLastAt = nativeLastAt;
/** the last value of today (UTC), as 1.x getCurrent gave it: undefined if today has none */
function nativeCurrent(timeSeries, store) {
    var _a;
    return __awaiter(this, void 0, void 0, function* () {
        if (((_a = timeSeries.maxDay) === null || _a === void 0 ? void 0 : _a.get()) === 0)
            return { date: NaN, value: NaN };
        const today = dayOf(Date.now());
        const last = yield nativeLastAt(store, today + exports.DAY - 1);
        return last && dayOf(last.date) === today ? last : undefined;
    });
}
exports.nativeCurrent = nativeCurrent;
/**
 * The values of a UTC day in a SpinalTimeSeriesArchiveDay of their own (not in the hub: changing it changes nothing),
 * for the code reading days as 1.x gave them. Rejects as 1.x when the day has no value.
 */
function nativeDay(store, date) {
    return __awaiter(this, void 0, void 0, function* () {
        if (store.kind === 'text') {
            throw new Error('a text series has no archive of days: read its values with getFromIntervalTime');
        }
        const day = dayOf(timeOf(date, 'date'));
        const values = yield nativeInterval(store, day, day + exports.DAY - 1, false);
        if (values.length === 0)
            throw new Error(`Date '${date}' not found.`);
        const archive = new SpinalTimeSeriesArchiveDay_1.SpinalTimeSeriesArchiveDay(values.length);
        archive.dateDay.set(day);
        for (const v of values)
            archive.push(Number(v.value), v.date); // a boolean: 1 / 0
        return archive;
    });
}
exports.nativeDay = nativeDay;
/** the UTC days with values, start of each, from start to end */
function nativeDays(store, start = 0, end = MAX_DATE) {
    return __awaiter(this, void 0, void 0, function* () {
        return (yield store.days(timeOf(start, 'start'), timeOf(end, 'end'))).map((d) => d.day);
    });
}
exports.nativeDays = nativeDays;
/** how long each value held from start to end, computed by the hub */
function nativeDurations(store, start, end) {
    return __awaiter(this, void 0, void 0, function* () {
        if (typeof store.durations !== 'function') {
            throw new Error('spinal-core-connectorjs with the time series of booleans and texts is needed for the time per value');
        }
        return store.durations(timeOf(start, 'start'), timeOf(end, 'end'));
    });
}
exports.nativeDurations = nativeDurations;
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
exports.durationsOf = durationsOf;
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
    static of(store) {
        return __awaiter(this, void 0, void 0, function* () {
            return new NativeArchiveView(store, yield nativeDays(store));
        });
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
//# sourceMappingURL=native.js.map