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

import {
  SpinalGraphService,
  SPINAL_RELATION_PTR_LST_TYPE,
} from 'spinal-env-viewer-graph-service';
import { attributeService } from 'spinal-env-viewer-plugin-documentation-service';
import { SpinalAttribute } from 'spinal-models-documentation';
import { SpinalTimeSeries } from './SpinalTimeSeries';
import { SpinalTimeSeriesConfig } from '../SpinalTimeSeriesConfig';
import { parseIntegerAttribute } from '../utils/parseIntegerAttribute';
import { parseDecimalsAttribute } from '../utils/parseDecimalsAttribute';
import type { TimeSeriesEndpointCfg } from '../interfaces/TimeSeriesEndpointCfg';
import type { TimeSeriesIntervalDate } from '../interfaces/TimeSeriesIntervalDate';
import type { SpinalDateDuration, SpinalDateValue } from '../interfaces/SpinalDateValue';
import type { SpinalTimeSeriesValue, SpinalTimeSeriesValueType } from '../interfaces/SpinalTimeSeriesValueType';
import {
  durationsOf,
  hubCreatesNative,
  nativeAdd,
  nativeCurrent,
  nativeDurations,
  nativeInterval,
  nativeIntervalGen,
  roundForSeries,
  setSeriesDecimals,
  storeOf,
  syncMaxDay,
  timeOf,
  valueAs,
  valueTypeFor,
  valueTypeOf,
  BUCKET_WIDTH,
  hubHasLongRetention,
  hubTimeSeriesCounters,
  nativeAddMany,
  nativeBuckets,
  nativeClearRule,
  nativeGetRule,
  nativeReducedRead,
  nativeSetRule,
} from './native';
import type {
  SpinalTimeSeriesAddResult,
  SpinalTimeSeriesBucket,
  SpinalTimeSeriesReducedRead,
  SpinalTimeSeriesRule,
  SpinalTimeSeriesRuleState,
} from '../interfaces/SpinalTimeSeriesLong';

type EndpointId = string;

const CONFIG_CATEGORY = 'default';
const MAX_DAY_ATTRIBUTE = 'timeSeries maxDay';
const DECIMALS_ATTRIBUTE = 'timeSeries decimals';
const INITIAL_BLOCK_SIZE_ATTRIBUTE = 'timeSeries initialBlockSize';

/**
 * First attribute with this label, as updated by the documentation service.
 * Works on an array or on the Lst of a category.
 */
function findAttributeByLabel(
  attributes: ArrayLike<SpinalAttribute> | spinal.Lst<SpinalAttribute>,
  label: string
): SpinalAttribute | undefined {
  const list = <ArrayLike<SpinalAttribute>>attributes;
  for (let index = 0; index < list.length; index += 1) {
    const attr = list[index];
    if (attr?.label?.get().toString().trim() === label) return attr;
  }
  return undefined;
}

/*
 * The two functions below only use model fields that every version of
 * SpinalTimeSeries has. connectorjs keeps the first class registered under a
 * name: when an older copy of this library is loaded first, the time series
 * loaded from the hub are instances of that older class.
 */

function setTimeSeriesMaxDay(timeSeries: SpinalTimeSeries<any>, maxDay: number): void {
  if (typeof timeSeries.maxDay === 'undefined') {
    timeSeries.add_attr('maxDay', maxDay);
  } else timeSeries.maxDay.set(maxDay); // no-op if equal
  // a series kept by the hub: the hub drops the days older than the maxDay of its store
  const store = storeOf(timeSeries);
  if (store) syncMaxDay(timeSeries, store);
}

/*
 * The functions below read and write a series of either kind, through the fields of the model: kept by the hub (a
 * `store`, 2.0) or as days of models (1.x), whichever copy of the class it is an instance of.
 */

/** a value of another type than the series' is converted: see valueAs */
async function addValue(
  timeSeries: SpinalTimeSeries<any>,
  value: SpinalTimeSeriesValue,
  date: number | string | Date,
  push: boolean
): Promise<void> {
  const store = storeOf(timeSeries);
  if (!store) {
    // a series of days holds numbers (an older copy of the class only takes them, and does not round)
    const n = roundForSeries(timeSeries, <number>valueAs(value, 'number'));
    if (push) await timeSeries.push(n, date);
    else await timeSeries.insert(n, date);
    return;
  }
  const time = new Date(date).getTime();
  if (isNaN(time)) throw new Error(`the value [${date}] is not a valid date`);
  await nativeAdd(timeSeries, store, value, time);
}

function readInterval<V extends SpinalTimeSeriesValue>(
  timeSeries: SpinalTimeSeries<V>,
  start: string | number | Date,
  end: string | number | Date,
  includeLastBeforeStart: boolean
): Promise<SpinalDateValue<V>[]> {
  const store = storeOf(timeSeries);
  if (store) return nativeInterval(store, start, end, includeLastBeforeStart);
  return timeSeries.getFromIntervalTime(start, end, includeLastBeforeStart);
}

async function readIntervalGen<V extends SpinalTimeSeriesValue>(
  timeSeries: SpinalTimeSeries<V>,
  start: string | number | Date,
  end: string | number | Date,
  includeLastBeforeStart: boolean
): Promise<AsyncIterableIterator<SpinalDateValue<V>>> {
  const store = storeOf(timeSeries);
  if (store) return nativeIntervalGen(store, start, end, includeLastBeforeStart);
  return timeSeries.getFromIntervalTimeGen(start, end, includeLastBeforeStart);
}

/** the figures computed by the hub for a series it keeps (the formulas below), undefined for a series of days */
async function hubFigure(
  timeSeries: SpinalTimeSeries<any>,
  interval: TimeSeriesIntervalDate,
  figure: 'mean' | 'meanPositive' | 'integral' | 'max' | 'min' | 'sum'
): Promise<number | undefined> {
  const store = storeOf(timeSeries);
  if (!store) return undefined;
  if (store.kind === 'text') {
    throw new Error(`a text series has no ${figure}: see getDurations for the time of each value, getData for the values`);
  }
  const got = await store.figures(interval.start, interval.end, [figure]);
  return got[figure];
}

/** Applies the defined values only, an undefined one is left unchanged. */
async function applyTimeSeriesConfig(
  timeSeries: SpinalTimeSeries<any>,
  cfg: Partial<TimeSeriesEndpointCfg>
): Promise<void> {
  if (cfg.initialBlockSize !== undefined && !storeOf(timeSeries)) {
    const archive = await timeSeries.getArchive();
    archive.initialBlockSize.set(cfg.initialBlockSize);
  }
  if (cfg.maxDay !== undefined) setTimeSeriesMaxDay(timeSeries, cfg.maxDay);
}

function warnInvalidAttribute(
  endpointNodeId: EndpointId,
  label: string,
  raw: unknown,
  expected: string = 'a valid integer'
): void {
  console.warn(
    `[spinal-model-timeseries] endpoint ${endpointNodeId}: "${label}" = "${raw}" is not ${expected}, ignored`
  );
}

// The last hours / days up to now. Plain functions: the apps keep the service's methods in tables and call them
// unbound (viewer, spinaltwin: BtnMappingDate), so getDataFromLastHours / getDataFromLast24Hours must not use `this`
function lastHours(numberOfHours: number = 1): TimeSeriesIntervalDate {
  const end = Date.now();
  const start = new Date();
  start.setUTCHours(start.getUTCHours() - numberOfHours);
  return { start, end };
}

function lastDays(numberOfDays: number = 1): TimeSeriesIntervalDate {
  const end = Date.now();
  const start = new Date();
  start.setDate(start.getDate() - numberOfDays);
  return { start, end };
}

/**
 * @class SpinalServiceTimeseries
 */
export class SpinalServiceTimeseries {
  private timeSeriesDictionnary: Map<EndpointId, Promise<SpinalTimeSeries<any>>>;
  private configAppliers: Map<EndpointId, Promise<(() => void) | undefined>>;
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
  public async pushFromEndpoint(
    endpointNodeId: EndpointId,
    value: number | boolean | string
  ): Promise<boolean> {
    // the time of the measure : finding the timeseries can wait for the hub
    const date = Date.now();
    try {
      const timeseries = await this.getOrCreateTimeSeries(endpointNodeId, valueTypeFor(value));
      await addValue(timeseries, value, date, true);
    } catch (error) {
      return false;
    }
    return true;
  }

  /**
   * As pushFromEndpoint, at a given date.
   * @param {EndpointId} endpointNodeId
   * @param {(number|boolean|string)} value
   * @param {(number|string|Date)} date
   * @returns {Promise<boolean>}
   * @memberof SpinalServiceTimeseries
   */
  public async insertFromEndpoint(
    endpointNodeId: EndpointId,
    value: number | boolean | string,
    date: number | string | Date
  ): Promise<boolean> {
    try {
      const timeseries = await this.getOrCreateTimeSeries(endpointNodeId, valueTypeFor(value));
      await addValue(timeseries, value, date, false);
    } catch (error) {
      return false;
    }
    return true;
  }

  /**
   * Adds values to the series of many endpoints at once, each created if needed (its type from its first value, as
   * insertFromEndpoint). On a hub keeping the past reduced (hubHasLongRetention), the values of the series kept by
   * the hub go as one command B a group and the result of each item says what the hub took and why it refused the
   * rest (reason: 'wrong-kind', 'over-rate', 'over-disk-budget', 'reduced-day', ...). Elsewhere each value is
   * inserted as insertFromEndpoint does. An endpoint whose series cannot be had: code -1, reason 'failed'.
   */
  public async insertManyFromEndpoints(
    items: { endpointNodeId: EndpointId; values: SpinalDateValue<number | boolean | string>[] }[]
  ): Promise<(SpinalTimeSeriesAddResult & { endpointNodeId: EndpointId })[]> {
    const series = await Promise.all(
      items.map((item) =>
        item.values.length === 0
          ? this.getTimeSeries(item.endpointNodeId).catch((): undefined => undefined)
          : this.getOrCreateTimeSeries(item.endpointNodeId, valueTypeFor(item.values[0].value)).catch(
              (error: Error) => error
            )
      )
    );
    const out: (SpinalTimeSeriesAddResult & { endpointNodeId: EndpointId })[] = [];
    const toAdd: { index: number; timeSeries: any; values: SpinalDateValue<any>[] }[] = [];
    items.forEach((item, index) => {
      const ts = series[index];
      if (ts instanceof Error || (ts === undefined && item.values.length > 0)) {
        const error = ts instanceof Error ? ts : new Error('endpoint have no timeseries');
        out[index] = { endpointNodeId: item.endpointNodeId, taken: 0, refused: item.values.length, code: -1, reason: 'failed', error };
      } else if (item.values.length === 0) {
        out[index] = { endpointNodeId: item.endpointNodeId, taken: 0, refused: 0, code: 0, reason: 'taken' };
      } else toAdd.push({ index, timeSeries: ts, values: item.values });
    });
    const results = await nativeAddMany(toAdd.map((t) => ({ timeSeries: t.timeSeries, values: t.values })));
    results.forEach((r, k) => (out[toAdd[k].index] = { endpointNodeId: items[toAdd[k].index].endpointNodeId, ...r }));
    return out;
  }

  /**
   * insertManyFromEndpoints for series at hand: the values of each series (converted and rounded as insert does), in
   * one command B a group on a hub with the long retention; the result of each item.
   */
  public insertMany(
    items: { timeSeries: SpinalTimeSeries<any>; values: SpinalDateValue<number | boolean | string>[] }[]
  ): Promise<SpinalTimeSeriesAddResult[]> {
    return nativeAddMany(items);
  }

  /** whether the hub keeps the past of its series reduced, and takes rules and batches (SpinalHub "timeseries-batch") */
  public hubHasLongRetention(): boolean {
    return hubHasLongRetention();
  }

  /**
   * Buckets of the series of the endpoint over the interval (see SpinalTimeSeries.getBuckets): folded by the hub on a
   * hub with the long retention, here elsewhere.
   */
  public async getBuckets(
    endpointNodeId: EndpointId,
    timeSeriesIntervalDate: TimeSeriesIntervalDate,
    width: number | string = BUCKET_WIDTH
  ): Promise<SpinalTimeSeriesBucket[]> {
    const timeSeries = await this.getTimeSeries(endpointNodeId);
    if (!timeSeries) throw new Error('endpoint have no timeseries');
    return nativeBuckets(timeSeries, timeSeriesIntervalDate.start, timeSeriesIntervalDate.end, width);
  }

  /** the values and buckets of the series of the endpoint as the hub keeps them (SpinalTimeSeries.getFromIntervalTimeReduced) */
  public async getDataReduced<V extends SpinalTimeSeriesValue = number>(
    endpointNodeId: EndpointId,
    timeSeriesIntervalDate: TimeSeriesIntervalDate,
    options: { resolution?: 'auto' | 'raw' | 'buckets'; step?: number | string } = {}
  ): Promise<SpinalTimeSeriesReducedRead<V>> {
    const timeSeries = await this.getTimeSeries(endpointNodeId);
    if (!timeSeries) throw new Error('endpoint have no timeseries');
    return nativeReducedRead(timeSeries, timeSeriesIntervalDate.start, timeSeriesIntervalDate.end, options);
  }

  /** the rule of the series of the endpoint (a series kept by the hub) */
  public async getRule(endpointNodeId: EndpointId): Promise<SpinalTimeSeriesRuleState> {
    const timeSeries = await this.getTimeSeries(endpointNodeId);
    if (!timeSeries) throw new Error('endpoint have no timeseries');
    return nativeGetRule(timeSeries);
  }

  /** gives the series of the endpoint its own rule (SpinalTimeSeries.setRule); null: the hub's rule again */
  public async setRule(endpointNodeId: EndpointId, rule: SpinalTimeSeriesRule | null): Promise<SpinalTimeSeriesRuleState> {
    const timeSeries = await this.getTimeSeries(endpointNodeId);
    if (!timeSeries) throw new Error('endpoint have no timeseries');
    return rule === null ? nativeClearRule(timeSeries) : nativeSetRule(timeSeries, rule);
  }

  /** the counters of the time series of the hub (/etc/Status, written once a minute; null until then) */
  public getHubCounters(): Promise<any> {
    return hubTimeSeriesCounters();
  }

  /**
   * @param {EndpointId} endpointNodeId
   * @returns {Promise<boolean>}
   * @memberof SpinalServiceTimeseries
   */
  public async hasTimeSeries(endpointNodeId: EndpointId): Promise<boolean> {
    if (this.timeSeriesDictionnary.has(endpointNodeId)) {
      return true;
    }
    const children = await SpinalGraphService.getChildren(endpointNodeId, [
      SpinalTimeSeries.relationName,
    ]);
    if (children.length === 0) {
      return false;
    }
    return true;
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
  public async getOrCreateTimeSeries(
    endpointNodeId: EndpointId,
    valueType: SpinalTimeSeriesValueType = 'number'
  ): Promise<SpinalTimeSeries<any>> {
    let timeSeriesProm = this.timeSeriesDictionnary.get(endpointNodeId);
    if (timeSeriesProm === undefined) {
      // kept before anything is awaited : the calls made meanwhile for the same
      // endpoint wait for this one, instead of creating a timeseries each
      timeSeriesProm = this.keep(
        endpointNodeId,
        this.loadOrCreateTimeSeries(endpointNodeId, valueType)
      );
    }
    const timeSeries = await timeSeriesProm;
    const applyConfig = await this.getConfigApplier(endpointNodeId, timeSeries);
    // on each call, as the caller is about to write and the purge reads maxDay:
    // the attribute may have changed since the last call, or another program
    // may have written a stale maxDay
    applyConfig?.();
    return timeSeries;
  }

  private async loadOrCreateTimeSeries(
    endpointNodeId: EndpointId,
    valueType: SpinalTimeSeriesValueType
  ): Promise<SpinalTimeSeries<any>> {
    const children = await SpinalGraphService.getChildren(endpointNodeId, [
      SpinalTimeSeries.relationName,
    ]);
    if (children.length === 0) {
      const cfg = await this.getConfigFormEndpoint(endpointNodeId);
      // create element
      // booleans and texts only where the new series are kept by the hub: elsewhere the programs not updated yet
      // read the new series, as days of numbers
      const timeSeries = new SpinalTimeSeries<any>(
        cfg.initialBlockSize ?? SpinalTimeSeriesConfig.INIT_BLOCK_SIZE,
        cfg.maxDay ?? SpinalTimeSeriesConfig.MAX_DAY,
        undefined,
        valueType !== 'number' && hubCreatesNative() ? valueType : 'number'
      );
      // create node
      const node = SpinalGraphService.createNode(
        { timeSeriesId: timeSeries.id.get() },
        timeSeries
      );
      // push node to parent
      await SpinalGraphService.addChild(
        endpointNodeId,
        node,
        SpinalTimeSeries.relationName,
        SPINAL_RELATION_PTR_LST_TYPE
      );
      return timeSeries;
    }
    const timeSeries = await (<Promise<SpinalTimeSeries<any>>>children[0].element.load());
    // a missing "timeSeries maxDay" gets the retention of the series (set by a conversion of the hub, for one), not
    // the default: the attribute is what each write applies
    const own = typeof timeSeries.maxDay?.get === 'function' ? timeSeries.maxDay.get() : undefined;
    const cfg = await this.getConfigFormEndpoint(endpointNodeId, own);
    // not timeSeries.setConfig: it needs both values (cfg may lack one)
    await applyTimeSeriesConfig(timeSeries, cfg);
    return timeSeries;
  }

  /** keeps a timeseries loading, forgets it if it fails : the next call tries again */
  private keep(
    endpointNodeId: EndpointId,
    promise: Promise<SpinalTimeSeries<any>>
  ): Promise<SpinalTimeSeries<any>> {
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
  private async getConfigFormEndpoint(
    endpointNodeId: EndpointId,
    seriesMaxDay?: number
  ): Promise<Partial<TimeSeriesEndpointCfg>> {
    try {
      const node = SpinalGraphService.getRealNode(endpointNodeId);
      const cat = await attributeService.getCategoryByName(
        node,
        CONFIG_CATEGORY
      );
      const attrs: SpinalAttribute[] =
        await attributeService.getAttributesByCategory(node, cat);

      const readOrCreate = async (
        label: string,
        defaultValue: number,
        isValid: (value: number) => boolean
      ): Promise<number | undefined> => {
        const attr = findAttributeByLabel(attrs, label);
        if (attr === undefined) {
          await attributeService.addAttributeByCategoryName(
            node,
            CONFIG_CATEGORY,
            label,
            defaultValue.toString()
          );
          return defaultValue;
        }
        const raw = attr.value?.get();
        const value = parseIntegerAttribute(raw);
        if (value !== undefined && isValid(value)) return value;
        warnInvalidAttribute(endpointNodeId, label, raw);
        return undefined;
      };

      return {
        maxDay: await readOrCreate(
          MAX_DAY_ATTRIBUTE,
          seriesMaxDay !== undefined && Number.isInteger(seriesMaxDay) ? seriesMaxDay : SpinalTimeSeriesConfig.MAX_DAY,
          () => true
        ),
        initialBlockSize: await readOrCreate(
          INITIAL_BLOCK_SIZE_ATTRIBUTE,
          SpinalTimeSeriesConfig.INIT_BLOCK_SIZE,
          (value) => value > 0
        ),
      };
    } catch (e) {
      // attributes unreadable: defaults for a new time series, an existing one
      // keeps its own config
      return {};
    }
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
  private getConfigApplier(
    endpointNodeId: EndpointId,
    timeSeries: SpinalTimeSeries<any>
  ): Promise<(() => void) | undefined> {
    let applier = this.configAppliers.get(endpointNodeId);
    if (applier === undefined) {
      applier = this.createConfigApplier(endpointNodeId, timeSeries).catch(
        (error) => {
          // runs after the set below: the next call tries again
          this.configAppliers.delete(endpointNodeId);
          console.warn(
            `[spinal-model-timeseries] cannot read "${MAX_DAY_ATTRIBUTE}" of endpoint ${endpointNodeId}:`,
            error
          );
          return undefined;
        }
      );
      this.configAppliers.set(endpointNodeId, applier);
    }
    return applier;
  }

  private async createConfigApplier(
    endpointNodeId: EndpointId,
    timeSeries: SpinalTimeSeries<any>
  ): Promise<() => void> {
    const node = SpinalGraphService.getRealNode(endpointNodeId);
    if (node === undefined) {
      throw new Error('endpoint node not found in SpinalGraphService');
    }
    // created if missing, so that an attribute added later lands in this list
    const category = await attributeService.addCategoryAttribute(
      node,
      CONFIG_CATEGORY
    );
    const attributes = category.element;

    let lastInvalidMaxDay: unknown;
    let lastInvalidDecimals: unknown;
    let decimals = SpinalTimeSeriesConfig.DECIMALS;
    const applyMaxDay = (): void => {
      const attr = findAttributeByLabel(attributes, MAX_DAY_ATTRIBUTE);
      if (attr === undefined) return;
      const raw = attr.value?.get();
      const maxDay = parseIntegerAttribute(raw);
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
    const applyDecimals = (): void => {
      const attr = findAttributeByLabel(attributes, DECIMALS_ATTRIBUTE);
      if (attr === undefined) {
        decimals = SpinalTimeSeriesConfig.DECIMALS;
        lastInvalidDecimals = undefined;
      } else {
        const raw = attr.value?.get();
        const value = parseDecimalsAttribute(raw);
        if (value === undefined) {
          if (raw !== lastInvalidDecimals) {
            warnInvalidAttribute(endpointNodeId, DECIMALS_ATTRIBUTE, raw, '0 to 9 or none');
          }
          lastInvalidDecimals = raw;
        } else {
          lastInvalidDecimals = undefined;
          decimals = value;
        }
      }
      setSeriesDecimals(timeSeries, decimals);
    };
    return (): void => {
      applyMaxDay();
      applyDecimals();
    };
  }

  /**
   * @param {SpinalTimeSeries} timeseries
   * @return {Promise<SpinalDateValue>}
   * @memberof SpinalServiceTimeseries
   */
  public getCurrent<V extends SpinalTimeSeriesValue = number>(timeseries: SpinalTimeSeries<V>): Promise<SpinalDateValue<V>> {
    const store = storeOf(timeseries);
    if (store) return nativeCurrent(timeseries, store);
    return timeseries.getCurrent();
  }

  /**
   * @param {SpinalTimeSeries} timeseries
   * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
   * @memberof SpinalServiceTimeseries
   */
  public getDataFromLast24Hours<V extends SpinalTimeSeriesValue = number>(
    timeseries: SpinalTimeSeries<V>
  ): Promise<AsyncIterableIterator<SpinalDateValue<V>>> {
    if (!storeOf(timeseries)) return timeseries.getDataFromLast24Hours();
    const { start, end } = lastDays(1);
    return readIntervalGen(timeseries, start, end, false);
  }

  /**
   * @param {SpinalTimeSeries} timeseries
   * @param {number} [numberOfHours=1]
   * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
   * @memberof SpinalServiceTimeseries
   */
  public getDataFromLastHours<V extends SpinalTimeSeriesValue = number>(
    timeseries: SpinalTimeSeries<V>,
    numberOfHours: number = 1
  ): Promise<AsyncIterableIterator<SpinalDateValue<V>>> {
    if (!storeOf(timeseries)) return timeseries.getDataFromLastHours(numberOfHours);
    const { start, end } = lastHours(numberOfHours);
    return readIntervalGen(timeseries, start, end, false);
  }

  /**
   * @param {SpinalTimeSeries} timeseries
   * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
   * @memberof SpinalServiceTimeseries
   */
  public getDataFromYesterday<V extends SpinalTimeSeriesValue = number>(
    timeseries: SpinalTimeSeries<V>
  ): Promise<AsyncIterableIterator<SpinalDateValue<V>>> {
    if (!storeOf(timeseries)) return timeseries.getDataFromYesterday();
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
  public getFromIntervalTime<V extends SpinalTimeSeriesValue = number>(
    timeseries: SpinalTimeSeries<V>,
    start: string | number | Date = 0,
    end: string | number | Date = Date.now(),
    includeLastBeforeStart: boolean = false
  ): Promise<SpinalDateValue<V>[]> {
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
  public getFromIntervalTimeGen<V extends SpinalTimeSeriesValue = number>(
    timeseries: SpinalTimeSeries<V>,
    start: string | number | Date = 0,
    end: string | number | Date = Date.now(),
    includeLastBeforeStart: boolean = false,
  ): Promise<AsyncIterableIterator<SpinalDateValue<V>>> {
    return readIntervalGen(timeseries, start, end, includeLastBeforeStart);
  }

  /**
   * @param {EndpointId} endpointNodeId
   * @return {Promise<SpinalTimeSeries>}
   * @memberof SpinalServiceTimeseries
   */
  async getTimeSeries(endpointNodeId: EndpointId): Promise<SpinalTimeSeries<any>> {
    if (this.timeSeriesDictionnary.has(endpointNodeId)) {
      return this.timeSeriesDictionnary.get(endpointNodeId);
    }
    const children = await SpinalGraphService.getChildren(endpointNodeId, [
      SpinalTimeSeries.relationName,
    ]);
    if (children.length === 0) {
      return undefined;
    }
    return this.keep(
      endpointNodeId,
      <Promise<SpinalTimeSeries<any>>>children[0].element.load()
    );
  }

  /**
   * What the series of the endpoint holds: numbers, booleans or texts (undefined when the endpoint has no series)
   * @param {EndpointId} endpointNodeId
   * @return {Promise<SpinalTimeSeriesValueType>}
   * @memberof SpinalServiceTimeseries
   */
  async getValueType(endpointNodeId: EndpointId): Promise<SpinalTimeSeriesValueType | undefined> {
    const timeSeries = await this.getTimeSeries(endpointNodeId);
    return timeSeries ? valueTypeOf(timeSeries) : undefined;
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
  async getDurations<V extends SpinalTimeSeriesValue = any>(
    endpointNodeId: EndpointId,
    timeSeriesIntervalDate: TimeSeriesIntervalDate
  ): Promise<SpinalDateDuration<V>[]> {
    const timeSeries = await this.getTimeSeries(endpointNodeId);
    if (!timeSeries) throw new Error('endpoint have no timeseries');
    const store = storeOf(timeSeries);
    if (store) return nativeDurations(store, timeSeriesIntervalDate.start, timeSeriesIntervalDate.end);
    const start = timeOf(timeSeriesIntervalDate.start, 'start');
    const end = timeOf(timeSeriesIntervalDate.end, 'end');
    return durationsOf(await readInterval(timeSeries, start, end, true), start, end);
  }

  /**
   * @param {number} [numberOfHours=1]
   * @return {TimeSeriesIntervalDate}
   * @memberof SpinalServiceTimeseries
   */
  public getDateFromLastHours(
    numberOfHours: number = 1
  ): TimeSeriesIntervalDate {
    return lastHours(numberOfHours);
  }

  /**
   * @param {number} [numberOfDays=1]
   * @return {TimeSeriesIntervalDate}
   * @memberof SpinalServiceTimeseries
   */
  public getDateFromLastDays(numberOfDays: number = 1): TimeSeriesIntervalDate {
    return lastDays(numberOfDays);
  }

  /**
   * @param {EndpointId} endpointNodeId
   * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
   * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
   * @return {Promise<SpinalDateValue[]>}
   * @memberof SpinalServiceTimeseries
   */
  public async getData<V extends SpinalTimeSeriesValue = number>(
    endpointNodeId: EndpointId,
    timeSeriesIntervalDate: TimeSeriesIntervalDate,
    includeLastBeforeStart: boolean = false
  ): Promise<SpinalDateValue<V>[]> {
    const timeSeries = await this.getTimeSeries(endpointNodeId);
    if (!timeSeries) throw new Error('endpoint have no timeseries');
    // the array read : the same values, without going through the generator
    return this.getFromIntervalTime(
      timeSeries,
      timeSeriesIntervalDate.start,
      timeSeriesIntervalDate.end,
      includeLastBeforeStart
    );
  }

  /** a figure computed by the hub, for a series it keeps; undefined for a series of days (computed here) */
  private async figureOfHub(
    endpointNodeId: EndpointId,
    timeSeriesIntervalDate: TimeSeriesIntervalDate,
    figure: 'mean' | 'meanPositive' | 'integral' | 'max' | 'min' | 'sum'
  ): Promise<number | undefined> {
    const timeSeries = await this.getTimeSeries(endpointNodeId);
    if (!timeSeries) throw new Error('endpoint have no timeseries');
    return hubFigure(timeSeries, timeSeriesIntervalDate, figure);
  }

  /**
   * @param {EndpointId} endpointNodeId
   * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
   * @return {Promise<number>}
   * @memberof SpinalServiceTimeseries
   */
  async getMean(
    endpointNodeId: EndpointId,
    timeSeriesIntervalDate: TimeSeriesIntervalDate
  ): Promise<number> {
    const fromHub = await this.figureOfHub(endpointNodeId, timeSeriesIntervalDate, 'mean');
    if (fromHub !== undefined) return fromHub;
    const data = await this.getData(endpointNodeId, timeSeriesIntervalDate);
    if (data.length === 0) return NaN;
    if (data.length === 1) return data[0].value;
    let res = 0;
    const fullTime = data[data.length - 1].date - data[0].date;
    for (let idx = 1, d1 = data[0]; idx < data.length; d1 = data[idx++]) {
      // (((d1 + d2) / 2) * (t2 - t1)) / fulltime
      res +=
        (((d1.value + data[idx].value) / 2) * (data[idx].date - d1.date)) /
        fullTime;
    }
    return res;
  }

  /**
   * @param {EndpointId} endpointNodeId
   * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
   * @return {Promise<number>}
   * @memberof SpinalServiceTimeseries
   */
  async getMeanWithoutNegativeValues(
    endpointNodeId: EndpointId,
    timeSeriesIntervalDate: TimeSeriesIntervalDate
  ): Promise<number> {
    const fromHub = await this.figureOfHub(endpointNodeId, timeSeriesIntervalDate, 'meanPositive');
    if (fromHub !== undefined) return fromHub;
    const dataNotFiltred = await this.getData(
      endpointNodeId,
      timeSeriesIntervalDate
    );
    //exclude negative values from data
    const data = dataNotFiltred.filter((x) => {
      return x.value >= 0;
    });

    if (data.length === 0) return NaN;
    if (data.length === 1) return data[0].value;
    let res = 0;
    const fullTime = data[data.length - 1].date - data[0].date;
    for (let idx = 1, d1 = data[0]; idx < data.length; d1 = data[idx++]) {
      // (((d1 + d2) / 2) * (t2 - t1)) / fulltime
      res +=
        (((d1.value + data[idx].value) / 2) * (data[idx].date - d1.date)) /
        fullTime;
    }
    return res;
  }
  /**
   * getIntegral | time in ms
   * @param {EndpointId} endpointNodeId
   * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
   * @return {Promise<number>}
   * @memberof SpinalServiceTimeseries
   */
  async getIntegral(
    endpointNodeId: EndpointId,
    timeSeriesIntervalDate: TimeSeriesIntervalDate
  ): Promise<number> {
    const fromHub = await this.figureOfHub(endpointNodeId, timeSeriesIntervalDate, 'integral');
    if (fromHub !== undefined) return fromHub;
    const data = await this.getData(endpointNodeId, timeSeriesIntervalDate);
    if (data.length === 0) return NaN;
    if (data.length === 1) return data[0].value;
    let res = 0;
    for (let idx = 1, d1 = data[0]; idx < data.length; d1 = data[idx++]) {
      // ((d1 + d2) / 2) * (t2 - t1)
      res += ((d1.value + data[idx].value) / 2) * (data[idx].date - d1.date);
    }
    return res;
  }

  /**
   * @param {EndpointId} endpointNodeId
   * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
   * @return  {Promise<number>}
   * @memberof SpinalServiceTimeseries
   */
  async getMax(
    endpointNodeId: EndpointId,
    timeSeriesIntervalDate: TimeSeriesIntervalDate
  ): Promise<number> {
    const fromHub = await this.figureOfHub(endpointNodeId, timeSeriesIntervalDate, 'max');
    if (fromHub !== undefined) return fromHub;
    const data = await this.getData(endpointNodeId, timeSeriesIntervalDate);
    if (data.length === 0) return 0;
    return data.reduce((a, b) => (a < b.value ? b.value : a), data[0].value);
  }

  /**
   * @param {EndpointId} endpointNodeId
   * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
   * @return {Promise<number>}
   * @memberof SpinalServiceTimeseries
   */
  async getMin(
    endpointNodeId: EndpointId,
    timeSeriesIntervalDate: TimeSeriesIntervalDate
  ): Promise<number> {
    const fromHub = await this.figureOfHub(endpointNodeId, timeSeriesIntervalDate, 'min');
    if (fromHub !== undefined) return fromHub;
    const data = await this.getData(endpointNodeId, timeSeriesIntervalDate);
    if (data.length === 0) return 0;
    return data.reduce((a, b) => (a > b.value ? b.value : a), data[0].value);
  }

  /**
   * @param {EndpointId} endpointNodeId
   * @param {TimeSeriesIntervalDate} timeSeriesIntervalDate
   * @return {Promise<number>}
   * @memberof SpinalServiceTimeseries
   */
  async getSum(
    endpointNodeId: EndpointId,
    timeSeriesIntervalDate: TimeSeriesIntervalDate
  ): Promise<number> {
    const fromHub = await this.figureOfHub(endpointNodeId, timeSeriesIntervalDate, 'sum');
    if (fromHub !== undefined) return fromHub;
    const data = await this.getData(endpointNodeId, timeSeriesIntervalDate);
    return data.reduce((a, b) => a + b.value, 0);
  }
}
