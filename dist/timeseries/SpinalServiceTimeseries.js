"use strict";
/*
 * Copyright 2023 SpinalCom - www.spinalcom.com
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
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SpinalServiceTimeseries = void 0;
const spinal_env_viewer_graph_service_1 = require("spinal-env-viewer-graph-service");
const spinal_env_viewer_plugin_documentation_service_1 = require("spinal-env-viewer-plugin-documentation-service");
const SpinalTimeSeries_1 = require("./SpinalTimeSeries");
const SpinalTimeSeriesConfig_1 = require("../SpinalTimeSeriesConfig");
const parseIntegerAttribute_1 = require("../utils/parseIntegerAttribute");
const parseDecimalsAttribute_1 = require("../utils/parseDecimalsAttribute");
const native_1 = require("./native");
const CONFIG_CATEGORY = 'default';
const MAX_DAY_ATTRIBUTE = 'timeSeries maxDay';
const DECIMALS_ATTRIBUTE = 'timeSeries decimals';
const INITIAL_BLOCK_SIZE_ATTRIBUTE = 'timeSeries initialBlockSize';
/**
 * First attribute with this label, as updated by the documentation service.
 * Works on an array or on the Lst of a category.
 */
function findAttributeByLabel(attributes, label) {
    var _a;
    const list = attributes;
    for (let index = 0; index < list.length; index += 1) {
        const attr = list[index];
        if (((_a = attr === null || attr === void 0 ? void 0 : attr.label) === null || _a === void 0 ? void 0 : _a.get().toString().trim()) === label)
            return attr;
    }
    return undefined;
}
/*
 * The two functions below only use model fields that every version of
 * SpinalTimeSeries has. connectorjs keeps the first class registered under a
 * name: when an older copy of this library is loaded first, the time series
 * loaded from the hub are instances of that older class.
 */
function setTimeSeriesMaxDay(timeSeries, maxDay) {
    if (typeof timeSeries.maxDay === 'undefined') {
        timeSeries.add_attr('maxDay', maxDay);
    }
    else
        timeSeries.maxDay.set(maxDay); // no-op if equal
    // a series kept by the hub: the hub drops the days older than the maxDay of its store
    const store = (0, native_1.storeOf)(timeSeries);
    if (store)
        (0, native_1.syncMaxDay)(timeSeries, store);
}
/*
 * The functions below read and write a series of either kind, through the fields of the model: kept by the hub (a
 * `store`, 2.0) or as days of models (1.x), whichever copy of the class it is an instance of.
 */
/** a value of another type than the series' is converted: see valueAs */
function addValue(timeSeries, value, date, push) {
    return __awaiter(this, void 0, void 0, function* () {
        const store = (0, native_1.storeOf)(timeSeries);
        if (!store) {
            // a series of days holds numbers (an older copy of the class only takes them, and does not round)
            const n = (0, native_1.roundForSeries)(timeSeries, (0, native_1.valueAs)(value, 'number'));
            if (push)
                yield timeSeries.push(n, date);
            else
                yield timeSeries.insert(n, date);
            return;
        }
        const time = new Date(date).getTime();
        if (isNaN(time))
            throw new Error(`the value [${date}] is not a valid date`);
        yield (0, native_1.nativeAdd)(timeSeries, store, value, time);
    });
}
function readInterval(timeSeries, start, end, includeLastBeforeStart) {
    const store = (0, native_1.storeOf)(timeSeries);
    if (store)
        return (0, native_1.nativeInterval)(store, start, end, includeLastBeforeStart);
    return timeSeries.getFromIntervalTime(start, end, includeLastBeforeStart);
}
function readIntervalGen(timeSeries, start, end, includeLastBeforeStart) {
    return __awaiter(this, void 0, void 0, function* () {
        const store = (0, native_1.storeOf)(timeSeries);
        if (store)
            return (0, native_1.nativeIntervalGen)(store, start, end, includeLastBeforeStart);
        return timeSeries.getFromIntervalTimeGen(start, end, includeLastBeforeStart);
    });
}
/** the figures computed by the hub for a series it keeps (the formulas below), undefined for a series of days */
function hubFigure(timeSeries, interval, figure) {
    return __awaiter(this, void 0, void 0, function* () {
        const store = (0, native_1.storeOf)(timeSeries);
        if (!store)
            return undefined;
        if (store.kind === 'text') {
            throw new Error(`a text series has no ${figure}: see getDurations for the time of each value, getData for the values`);
        }
        const got = yield store.figures(interval.start, interval.end, [figure]);
        return got[figure];
    });
}
/** Applies the defined values only, an undefined one is left unchanged. */
function applyTimeSeriesConfig(timeSeries, cfg) {
    return __awaiter(this, void 0, void 0, function* () {
        if (cfg.initialBlockSize !== undefined && !(0, native_1.storeOf)(timeSeries)) {
            const archive = yield timeSeries.getArchive();
            archive.initialBlockSize.set(cfg.initialBlockSize);
        }
        if (cfg.maxDay !== undefined)
            setTimeSeriesMaxDay(timeSeries, cfg.maxDay);
    });
}
function warnInvalidAttribute(endpointNodeId, label, raw, expected = 'a valid integer') {
    console.warn(`[spinal-model-timeseries] endpoint ${endpointNodeId}: "${label}" = "${raw}" is not ${expected}, ignored`);
}
/**
 * @class SpinalServiceTimeseries
 */
class SpinalServiceTimeseries {
    /**
     *Creates an instance of SpinalServiceTimeseries.
     * @memberof SpinalServiceTimeseries
     */
    constructor() {
        this.timeSeriesDictionnary = new Map();
        this.configAppliers = new Map();
    }
    /**
     * Adds the value at the time of the call, in the series of the endpoint, created if needed. On a hub that keeps the
     * series (timeseries-native), a new series takes the type of the value: a text gives a text series, a boolean a
     * boolean series. Elsewhere, and in a series that exists, the value takes the type of the series: a boolean is 1 / 0
     * in a number series, a text its number (NaN if it is not one); see SpinalTimeSeries.push.
     * @param {EndpointId} endpointNodeId
     * @param {(number|boolean|string)} value
     * @returns {Promise<boolean>}
     * @memberof SpinalServiceTimeseries
     */
    pushFromEndpoint(endpointNodeId, value) {
        return __awaiter(this, void 0, void 0, function* () {
            // the time of the measure : finding the timeseries can wait for the hub
            const date = Date.now();
            try {
                const timeseries = yield this.getOrCreateTimeSeries(endpointNodeId, (0, native_1.valueTypeFor)(value));
                yield addValue(timeseries, value, date, true);
            }
            catch (error) {
                return false;
            }
            return true;
        });
    }
    /**
     * As pushFromEndpoint, at a given date.
     * @param {EndpointId} endpointNodeId
     * @param {(number|boolean|string)} value
     * @param {(number|string|Date)} date
     * @returns {Promise<boolean>}
     * @memberof SpinalServiceTimeseries
     */
    insertFromEndpoint(endpointNodeId, value, date) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const timeseries = yield this.getOrCreateTimeSeries(endpointNodeId, (0, native_1.valueTypeFor)(value));
                yield addValue(timeseries, value, date, false);
            }
            catch (error) {
                return false;
            }
            return true;
        });
    }
    /**
     * @param {EndpointId} endpointNodeId
     * @returns {Promise<boolean>}
     * @memberof SpinalServiceTimeseries
     */
    hasTimeSeries(endpointNodeId) {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.timeSeriesDictionnary.has(endpointNodeId)) {
                return true;
            }
            const children = yield spinal_env_viewer_graph_service_1.SpinalGraphService.getChildren(endpointNodeId, [
                SpinalTimeSeries_1.SpinalTimeSeries.relationName,
            ]);
            if (children.length === 0) {
                return false;
            }
            return true;
        });
    }
    /**
     * Also sets the time series `maxDay` and decimals from the endpoint attributes
     * "timeSeries maxDay" and "timeSeries decimals" on each call (see
     * getConfigApplier), whoever loaded the time series first.
     * @param {EndpointId} endpointNodeId
     * @param {SpinalTimeSeriesValueType} [valueType='number'] the type of a series created, on a hub that keeps the
     * series (timeseries-native): elsewhere a new series holds numbers. A series that exists keeps its type.
     * @returns {Promise<SpinalTimeSeries>}
     * @memberof SpinalServiceTimeseries
     */
    getOrCreateTimeSeries(endpointNodeId, valueType = 'number') {
        return __awaiter(this, void 0, void 0, function* () {
            let timeSeriesProm = this.timeSeriesDictionnary.get(endpointNodeId);
            if (timeSeriesProm === undefined) {
                // kept before anything is awaited : the calls made meanwhile for the same
                // endpoint wait for this one, instead of creating a timeseries each
                timeSeriesProm = this.keep(endpointNodeId, this.loadOrCreateTimeSeries(endpointNodeId, valueType));
            }
            const timeSeries = yield timeSeriesProm;
            const applyConfig = yield this.getConfigApplier(endpointNodeId, timeSeries);
            // on each call, as the caller is about to write and the purge reads maxDay:
            // the attribute may have changed since the last call, or another program
            // may have written a stale maxDay
            applyConfig === null || applyConfig === void 0 ? void 0 : applyConfig();
            return timeSeries;
        });
    }
    loadOrCreateTimeSeries(endpointNodeId, valueType) {
        var _a, _b, _c;
        return __awaiter(this, void 0, void 0, function* () {
            const children = yield spinal_env_viewer_graph_service_1.SpinalGraphService.getChildren(endpointNodeId, [
                SpinalTimeSeries_1.SpinalTimeSeries.relationName,
            ]);
            if (children.length === 0) {
                const cfg = yield this.getConfigFormEndpoint(endpointNodeId);
                // create element
                // booleans and texts only where the new series are kept by the hub: elsewhere the programs not updated yet
                // read the new series, as days of numbers
                const timeSeries = new SpinalTimeSeries_1.SpinalTimeSeries((_a = cfg.initialBlockSize) !== null && _a !== void 0 ? _a : SpinalTimeSeriesConfig_1.SpinalTimeSeriesConfig.INIT_BLOCK_SIZE, (_b = cfg.maxDay) !== null && _b !== void 0 ? _b : SpinalTimeSeriesConfig_1.SpinalTimeSeriesConfig.MAX_DAY, undefined, valueType !== 'number' && (0, native_1.hubCreatesNative)() ? valueType : 'number');
                // create node
                const node = spinal_env_viewer_graph_service_1.SpinalGraphService.createNode({ timeSeriesId: timeSeries.id.get() }, timeSeries);
                // push node to parent
                yield spinal_env_viewer_graph_service_1.SpinalGraphService.addChild(endpointNodeId, node, SpinalTimeSeries_1.SpinalTimeSeries.relationName, spinal_env_viewer_graph_service_1.SPINAL_RELATION_PTR_LST_TYPE);
                return timeSeries;
            }
            const timeSeries = yield children[0].element.load();
            // a missing "timeSeries maxDay" gets the retention of the series (set by a conversion of the hub, for one), not
            // the default: the attribute is what each write applies
            const own = typeof ((_c = timeSeries.maxDay) === null || _c === void 0 ? void 0 : _c.get) === 'function' ? timeSeries.maxDay.get() : undefined;
            const cfg = yield this.getConfigFormEndpoint(endpointNodeId, own);
            // not timeSeries.setConfig: it needs both values (cfg may lack one)
            yield applyTimeSeriesConfig(timeSeries, cfg);
            return timeSeries;
        });
    }
    /** keeps a timeseries loading, forgets it if it fails : the next call tries again */
    keep(endpointNodeId, promise) {
        this.timeSeriesDictionnary.set(endpointNodeId, promise);
        promise.catch(() => {
            if (this.timeSeriesDictionnary.get(endpointNodeId) === promise) {
                this.timeSeriesDictionnary.delete(endpointNodeId);
            }
        });
        return promise;
    }
    /**
     * Reads the config from the endpoint attributes of the category "default".
     * A missing attribute is created with its default value (maxDay: the one of
     * an existing series, seriesMaxDay). A value present but invalid is left
     * untouched, reported and returned as undefined: a new time series then gets
     * the default, an existing one keeps its own value.
     * @private
     * @param {EndpointId} endpointNodeId
     * @param {number} [seriesMaxDay] the maxDay of the series of the endpoint, if it has one
     * @return {*}  {Promise<Partial<TimeSeriesEndpointCfg>>}
     * @memberof SpinalServiceTimeseries
     */
    getConfigFormEndpoint(endpointNodeId, seriesMaxDay) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const node = spinal_env_viewer_graph_service_1.SpinalGraphService.getRealNode(endpointNodeId);
                const cat = yield spinal_env_viewer_plugin_documentation_service_1.attributeService.getCategoryByName(node, CONFIG_CATEGORY);
                const attrs = yield spinal_env_viewer_plugin_documentation_service_1.attributeService.getAttributesByCategory(node, cat);
                const readOrCreate = (label, defaultValue, isValid) => __awaiter(this, void 0, void 0, function* () {
                    var _a;
                    const attr = findAttributeByLabel(attrs, label);
                    if (attr === undefined) {
                        yield spinal_env_viewer_plugin_documentation_service_1.attributeService.addAttributeByCategoryName(node, CONFIG_CATEGORY, label, defaultValue.toString());
                        return defaultValue;
                    }
                    const raw = (_a = attr.value) === null || _a === void 0 ? void 0 : _a.get();
                    const value = (0, parseIntegerAttribute_1.parseIntegerAttribute)(raw);
                    if (value !== undefined && isValid(value))
                        return value;
                    warnInvalidAttribute(endpointNodeId, label, raw);
                    return undefined;
                });
                return {
                    maxDay: yield readOrCreate(MAX_DAY_ATTRIBUTE, seriesMaxDay !== undefined && Number.isInteger(seriesMaxDay) ? seriesMaxDay : SpinalTimeSeriesConfig_1.SpinalTimeSeriesConfig.MAX_DAY, () => true),
                    initialBlockSize: yield readOrCreate(INITIAL_BLOCK_SIZE_ATTRIBUTE, SpinalTimeSeriesConfig_1.SpinalTimeSeriesConfig.INIT_BLOCK_SIZE, (value) => value > 0),
                };
            }
            catch (e) {
                // attributes unreadable: defaults for a new time series, an existing one
                // keeps its own config
                return {};
            }
        });
    }
    /**
     * The function that sets, from the endpoint attributes (the source of truth):
     * - `timeSeries.maxDay` from "timeSeries maxDay" (a string). A value that is
     *   not an integer is ignored and the current one kept (`Number('')` is 0,
     *   and a `maxDay` of 0 clears the archive).
     * - the decimals the numbers written next keep from "timeSeries decimals":
     *   `0` to `9`, or `none` (as they come). A missing attribute gives
     *   SpinalTimeSeriesConfig.DECIMALS (2), and is not created; an invalid one is
     *   ignored (the decimals of before, or the default the first time). On a hub
     *   naming timeseries-decimals the series kept by the hub gets them too.
     * It looks the attributes up by label on each call, so it follows a value
     * edited or replaced, and an attribute deleted then created again. An invalid
     * value is reported once, not on each call.
     *
     * Created once per endpoint. `maxDay` itself is not watched: it may differ
     * from the attribute until the next call, which is fine as the purge only
     * runs on writes.
     * @private
     * @param {EndpointId} endpointNodeId
     * @param {SpinalTimeSeries} timeSeries
     * @return {*}  {Promise<(() => void) | undefined>} undefined if the attribute
     * category cannot be read (the next call tries again). Never rejects.
     * @memberof SpinalServiceTimeseries
     */
    getConfigApplier(endpointNodeId, timeSeries) {
        let applier = this.configAppliers.get(endpointNodeId);
        if (applier === undefined) {
            applier = this.createConfigApplier(endpointNodeId, timeSeries).catch((error) => {
                // runs after the set below: the next call tries again
                this.configAppliers.delete(endpointNodeId);
                console.warn(`[spinal-model-timeseries] cannot read "${MAX_DAY_ATTRIBUTE}" of endpoint ${endpointNodeId}:`, error);
                return undefined;
            });
            this.configAppliers.set(endpointNodeId, applier);
        }
        return applier;
    }
    createConfigApplier(endpointNodeId, timeSeries) {
        return __awaiter(this, void 0, void 0, function* () {
            const node = spinal_env_viewer_graph_service_1.SpinalGraphService.getRealNode(endpointNodeId);
            if (node === undefined) {
                throw new Error('endpoint node not found in SpinalGraphService');
            }
            // created if missing, so that an attribute added later lands in this list
            const category = yield spinal_env_viewer_plugin_documentation_service_1.attributeService.addCategoryAttribute(node, CONFIG_CATEGORY);
            const attributes = category.element;
            let lastInvalidMaxDay;
            let lastInvalidDecimals;
            let decimals = SpinalTimeSeriesConfig_1.SpinalTimeSeriesConfig.DECIMALS;
            const applyMaxDay = () => {
                var _a;
                const attr = findAttributeByLabel(attributes, MAX_DAY_ATTRIBUTE);
                if (attr === undefined)
                    return;
                const raw = (_a = attr.value) === null || _a === void 0 ? void 0 : _a.get();
                const maxDay = (0, parseIntegerAttribute_1.parseIntegerAttribute)(raw);
                if (maxDay === undefined) {
                    // called before each write: report a value once
                    if (raw !== lastInvalidMaxDay) {
                        warnInvalidAttribute(endpointNodeId, MAX_DAY_ATTRIBUTE, raw);
                    }
                    lastInvalidMaxDay = raw;
                    return;
                }
                lastInvalidMaxDay = undefined;
                setTimeSeriesMaxDay(timeSeries, maxDay);
            };
            const applyDecimals = () => {
                var _a;
                const attr = findAttributeByLabel(attributes, DECIMALS_ATTRIBUTE);
                if (attr === undefined) {
                    decimals = SpinalTimeSeriesConfig_1.SpinalTimeSeriesConfig.DECIMALS;
                    lastInvalidDecimals = undefined;
                }
                else {
                    const raw = (_a = attr.value) === null || _a === void 0 ? void 0 : _a.get();
                    const value = (0, parseDecimalsAttribute_1.parseDecimalsAttribute)(raw);
                    if (value === undefined) {
                        if (raw !== lastInvalidDecimals) {
                            warnInvalidAttribute(endpointNodeId, DECIMALS_ATTRIBUTE, raw, '0 to 9 or none');
                        }
                        lastInvalidDecimals = raw;
                    }
                    else {
                        lastInvalidDecimals = undefined;
                        decimals = value;
                    }
                }
                (0, native_1.setSeriesDecimals)(timeSeries, decimals);
            };
            return () => {
                applyMaxDay();
                applyDecimals();
            };
        });
    }
    /**
     * @param {SpinalTimeSeries} timeseries
     * @return {Promise<SpinalDateValue>}
     * @memberof SpinalServiceTimeseries
     */
    getCurrent(timeseries) {
        const store = (0, native_1.storeOf)(timeseries);
        if (store)
            return (0, native_1.nativeCurrent)(timeseries, store);
        return timeseries.getCurrent();
    }
    /**
     * @param {SpinalTimeSeries} timeseries
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalServiceTimeseries
     */
    getDataFromLast24Hours(timeseries) {
        if (!(0, native_1.storeOf)(timeseries))
            return timeseries.getDataFromLast24Hours();
        const { start, end } = this.getDateFromLastDays(1);
        return readIntervalGen(timeseries, start, end, false);
    }
    /**
     * @param {SpinalTimeSeries} timeseries
     * @param {number} [numberOfHours=1]
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalServiceTimeseries
     */
    getDataFromLastHours(timeseries, numberOfHours = 1) {
        if (!(0, native_1.storeOf)(timeseries))
            return timeseries.getDataFromLastHours(numberOfHours);
        const { start, end } = this.getDateFromLastHours(numberOfHours);
        return readIntervalGen(timeseries, start, end, false);
    }
    /**
     * @param {SpinalTimeSeries} timeseries
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalServiceTimeseries
     */
    getDataFromYesterday(timeseries) {
        if (!(0, native_1.storeOf)(timeseries))
            return timeseries.getDataFromYesterday();
        const end = new Date().setUTCHours(0, 0, 0, -1);
        const start = new Date(end).setUTCHours(0, 0, 0, 0);
        return readIntervalGen(timeseries, start, end, false);
    }
    /**
     * @param {SpinalTimeSeries} timeseries
     * @param {(string|number|Date)} [start=0]
     * @param {(string|number|Date)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<SpinalDateValue[]>}
     * @memberof SpinalServiceTimeseries
     */
    getFromIntervalTime(timeseries, start = 0, end = Date.now(), includeLastBeforeStart = false) {
        return readInterval(timeseries, start, end, includeLastBeforeStart);
    }
    /**
     * @param {SpinalTimeSeries} timeseries
     * @param {(string|number|Date)} [start=0]
     * @param {(string|number|Date)} [end=Date.now()]
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
     * @memberof SpinalServiceTimeseries
     */
    getFromIntervalTimeGen(timeseries, start = 0, end = Date.now(), includeLastBeforeStart = false) {
        return readIntervalGen(timeseries, start, end, includeLastBeforeStart);
    }
    /**
     * @param {EndpointId} endpointNodeId
     * @return {Promise<SpinalTimeSeries>}
     * @memberof SpinalServiceTimeseries
     */
    getTimeSeries(endpointNodeId) {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.timeSeriesDictionnary.has(endpointNodeId)) {
                return this.timeSeriesDictionnary.get(endpointNodeId);
            }
            const children = yield spinal_env_viewer_graph_service_1.SpinalGraphService.getChildren(endpointNodeId, [
                SpinalTimeSeries_1.SpinalTimeSeries.relationName,
            ]);
            if (children.length === 0) {
                return undefined;
            }
            return this.keep(endpointNodeId, children[0].element.load());
        });
    }
    /**
     * What the series of the endpoint holds: numbers, booleans or texts (undefined when the endpoint has no series)
     * @param {EndpointId} endpointNodeId
     * @return {Promise<SpinalTimeSeriesValueType>}
     * @memberof SpinalServiceTimeseries
     */
    getValueType(endpointNodeId) {
        return __awaiter(this, void 0, void 0, function* () {
            const timeSeries = yield this.getTimeSeries(endpointNodeId);
            return timeSeries ? (0, native_1.valueTypeOf)(timeSeries) : undefined;
        });
    }
    /**
     * How long each value held over the interval, in ms, sorted by value: the time in each state of a boolean or text
     * series, or of a number series. The value before start counts from start; the last one holds up to end, or now if
     * earlier. Computed by the hub for a series it keeps.
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return {Promise<SpinalDateDuration<any>[]>}
     * @memberof SpinalServiceTimeseries
     */
    getDurations(endpointNodeId, timeSeriesIntervalDate) {
        return __awaiter(this, void 0, void 0, function* () {
            const timeSeries = yield this.getTimeSeries(endpointNodeId);
            if (!timeSeries)
                throw new Error('endpoint have no timeseries');
            const store = (0, native_1.storeOf)(timeSeries);
            if (store)
                return (0, native_1.nativeDurations)(store, timeSeriesIntervalDate.start, timeSeriesIntervalDate.end);
            const start = (0, native_1.timeOf)(timeSeriesIntervalDate.start, 'start');
            const end = (0, native_1.timeOf)(timeSeriesIntervalDate.end, 'end');
            return (0, native_1.durationsOf)(yield readInterval(timeSeries, start, end, true), start, end);
        });
    }
    /**
     * @param {number} [numberOfHours=1]
     * @return {TimeSeriesIntervalDate}
     * @memberof SpinalServiceTimeseries
     */
    getDateFromLastHours(numberOfHours = 1) {
        const end = Date.now();
        const start = new Date();
        start.setUTCHours(start.getUTCHours() - numberOfHours);
        return { start, end };
    }
    /**
     * @param {number} [numberOfDays=1]
     * @return {TimeSeriesIntervalDate}
     * @memberof SpinalServiceTimeseries
     */
    getDateFromLastDays(numberOfDays = 1) {
        const end = Date.now();
        const start = new Date();
        start.setDate(start.getDate() - numberOfDays);
        return { start, end };
    }
    /**
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
     * @return {Promise<SpinalDateValue[]>}
     * @memberof SpinalServiceTimeseries
     */
    getData(endpointNodeId, timeSeriesIntervalDate, includeLastBeforeStart = false) {
        return __awaiter(this, void 0, void 0, function* () {
            const timeSeries = yield this.getTimeSeries(endpointNodeId);
            if (!timeSeries)
                throw new Error('endpoint have no timeseries');
            // the array read : the same values, without going through the generator
            return this.getFromIntervalTime(timeSeries, timeSeriesIntervalDate.start, timeSeriesIntervalDate.end, includeLastBeforeStart);
        });
    }
    /** a figure computed by the hub, for a series it keeps; undefined for a series of days (computed here) */
    figureOfHub(endpointNodeId, timeSeriesIntervalDate, figure) {
        return __awaiter(this, void 0, void 0, function* () {
            const timeSeries = yield this.getTimeSeries(endpointNodeId);
            if (!timeSeries)
                throw new Error('endpoint have no timeseries');
            return hubFigure(timeSeries, timeSeriesIntervalDate, figure);
        });
    }
    /**
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return {Promise<number>}
     * @memberof SpinalServiceTimeseries
     */
    getMean(endpointNodeId, timeSeriesIntervalDate) {
        return __awaiter(this, void 0, void 0, function* () {
            const fromHub = yield this.figureOfHub(endpointNodeId, timeSeriesIntervalDate, 'mean');
            if (fromHub !== undefined)
                return fromHub;
            const data = yield this.getData(endpointNodeId, timeSeriesIntervalDate);
            if (data.length === 0)
                return NaN;
            if (data.length === 1)
                return data[0].value;
            let res = 0;
            const fullTime = data[data.length - 1].date - data[0].date;
            for (let idx = 1, d1 = data[0]; idx < data.length; d1 = data[idx++]) {
                // (((d1 + d2) / 2) * (t2 - t1)) / fulltime
                res +=
                    (((d1.value + data[idx].value) / 2) * (data[idx].date - d1.date)) /
                        fullTime;
            }
            return res;
        });
    }
    /**
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return {Promise<number>}
     * @memberof SpinalServiceTimeseries
     */
    getMeanWithoutNegativeValues(endpointNodeId, timeSeriesIntervalDate) {
        return __awaiter(this, void 0, void 0, function* () {
            const fromHub = yield this.figureOfHub(endpointNodeId, timeSeriesIntervalDate, 'meanPositive');
            if (fromHub !== undefined)
                return fromHub;
            const dataNotFiltred = yield this.getData(endpointNodeId, timeSeriesIntervalDate);
            //exclude negative values from data
            const data = dataNotFiltred.filter((x) => {
                return x.value >= 0;
            });
            if (data.length === 0)
                return NaN;
            if (data.length === 1)
                return data[0].value;
            let res = 0;
            const fullTime = data[data.length - 1].date - data[0].date;
            for (let idx = 1, d1 = data[0]; idx < data.length; d1 = data[idx++]) {
                // (((d1 + d2) / 2) * (t2 - t1)) / fulltime
                res +=
                    (((d1.value + data[idx].value) / 2) * (data[idx].date - d1.date)) /
                        fullTime;
            }
            return res;
        });
    }
    /**
     * getIntegral | time in ms
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return {Promise<number>}
     * @memberof SpinalServiceTimeseries
     */
    getIntegral(endpointNodeId, timeSeriesIntervalDate) {
        return __awaiter(this, void 0, void 0, function* () {
            const fromHub = yield this.figureOfHub(endpointNodeId, timeSeriesIntervalDate, 'integral');
            if (fromHub !== undefined)
                return fromHub;
            const data = yield this.getData(endpointNodeId, timeSeriesIntervalDate);
            if (data.length === 0)
                return NaN;
            if (data.length === 1)
                return data[0].value;
            let res = 0;
            for (let idx = 1, d1 = data[0]; idx < data.length; d1 = data[idx++]) {
                // ((d1 + d2) / 2) * (t2 - t1)
                res += ((d1.value + data[idx].value) / 2) * (data[idx].date - d1.date);
            }
            return res;
        });
    }
    /**
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return  {Promise<number>}
     * @memberof SpinalServiceTimeseries
     */
    getMax(endpointNodeId, timeSeriesIntervalDate) {
        return __awaiter(this, void 0, void 0, function* () {
            const fromHub = yield this.figureOfHub(endpointNodeId, timeSeriesIntervalDate, 'max');
            if (fromHub !== undefined)
                return fromHub;
            const data = yield this.getData(endpointNodeId, timeSeriesIntervalDate);
            if (data.length === 0)
                return 0;
            return data.reduce((a, b) => (a < b.value ? b.value : a), data[0].value);
        });
    }
    /**
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return {Promise<number>}
     * @memberof SpinalServiceTimeseries
     */
    getMin(endpointNodeId, timeSeriesIntervalDate) {
        return __awaiter(this, void 0, void 0, function* () {
            const fromHub = yield this.figureOfHub(endpointNodeId, timeSeriesIntervalDate, 'min');
            if (fromHub !== undefined)
                return fromHub;
            const data = yield this.getData(endpointNodeId, timeSeriesIntervalDate);
            if (data.length === 0)
                return 0;
            return data.reduce((a, b) => (a > b.value ? b.value : a), data[0].value);
        });
    }
    /**
     * @param {EndpointId} endpointNodeId
     * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
     * @return {Promise<number>}
     * @memberof SpinalServiceTimeseries
     */
    getSum(endpointNodeId, timeSeriesIntervalDate) {
        return __awaiter(this, void 0, void 0, function* () {
            const fromHub = yield this.figureOfHub(endpointNodeId, timeSeriesIntervalDate, 'sum');
            if (fromHub !== undefined)
                return fromHub;
            const data = yield this.getData(endpointNodeId, timeSeriesIntervalDate);
            return data.reduce((a, b) => a + b.value, 0);
        });
    }
}
exports.SpinalServiceTimeseries = SpinalServiceTimeseries;
//# sourceMappingURL=SpinalServiceTimeseries.js.map