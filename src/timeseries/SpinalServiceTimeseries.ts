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
import { asyncGenToArray } from '../utils/asyncGenToArray';
import { parseIntegerAttribute } from '../utils/parseIntegerAttribute';
import type { TimeSeriesEndpointCfg } from '../interfaces/TimeSeriesEndpointCfg';
import type { TimeSeriesIntervalDate } from '../interfaces/TimeSeriesIntervalDate';
import type { SpinalDateValue } from '../interfaces/SpinalDateValue';

type EndpointId = string;

const CONFIG_CATEGORY = 'default';
const MAX_DAY_ATTRIBUTE = 'timeSeries maxDay';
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

function setTimeSeriesMaxDay(timeSeries: SpinalTimeSeries, maxDay: number): void {
  if (typeof timeSeries.maxDay === 'undefined') {
    timeSeries.add_attr('maxDay', maxDay);
  } else timeSeries.maxDay.set(maxDay); // no-op if equal
}

/** Applies the defined values only, an undefined one is left unchanged. */
async function applyTimeSeriesConfig(
  timeSeries: SpinalTimeSeries,
  cfg: Partial<TimeSeriesEndpointCfg>
): Promise<void> {
  if (cfg.initialBlockSize !== undefined) {
    const archive = await timeSeries.getArchive();
    archive.initialBlockSize.set(cfg.initialBlockSize);
  }
  if (cfg.maxDay !== undefined) setTimeSeriesMaxDay(timeSeries, cfg.maxDay);
}

function warnInvalidAttribute(
  endpointNodeId: EndpointId,
  label: string,
  raw: unknown
): void {
  console.warn(
    `[spinal-model-timeseries] endpoint ${endpointNodeId}: "${label}" = "${raw}" is not a valid integer, ignored`
  );
}

/**
 * @class SpinalServiceTimeseries
 */
export class SpinalServiceTimeseries {
  private timeSeriesDictionnary: Map<EndpointId, Promise<SpinalTimeSeries>>;
  private maxDayBindings: Map<EndpointId, Promise<void>>;
  /**
   *Creates an instance of SpinalServiceTimeseries.
   * @memberof SpinalServiceTimeseries
   */
  constructor() {
    this.timeSeriesDictionnary = new Map();
    this.maxDayBindings = new Map();
  }

  /**
   * @param {EndpointId} endpointNodeId
   * @param {(number|boolean)} value
   * @returns {Promise<boolean>}
   * @memberof SpinalServiceTimeseries
   */
  public async pushFromEndpoint(
    endpointNodeId: EndpointId,
    value: number | boolean
  ): Promise<boolean> {
    try {
      const timeseries = await this.getOrCreateTimeSeries(endpointNodeId);
      let valueToPush = value;
      if (typeof value === 'boolean') {
        valueToPush = value ? 1 : 0;
      }
      await timeseries.push(<number>valueToPush);
    } catch (error) {
      return false;
    }
    return true;
  }

  /**
   * @param {EndpointId} endpointNodeId
   * @param {(number|boolean)} value
   * @param {(number|string|Date)} date
   * @returns {Promise<boolean>}
   * @memberof SpinalServiceTimeseries
   */
  public async insertFromEndpoint(
    endpointNodeId: EndpointId,
    value: number | boolean,
    date: number | string | Date
  ): Promise<boolean> {
    try {
      const timeseries = await this.getOrCreateTimeSeries(endpointNodeId);
      let valueToPush = value;
      if (typeof value === 'boolean') {
        valueToPush = value ? 1 : 0;
      }
      await timeseries.insert(<number>valueToPush, date);
    } catch (error) {
      return false;
    }
    return true;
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
   * Also keeps the time series `maxDay` bound to the endpoint attribute
   * "timeSeries maxDay" (see bindMaxDayToEndpoint), whoever loaded it first.
   * @param {EndpointId} endpointNodeId
   * @returns {Promise<SpinalTimeSeries>}
   * @memberof SpinalServiceTimeseries
   */
  public async getOrCreateTimeSeries(
    endpointNodeId: EndpointId
  ): Promise<SpinalTimeSeries> {
    let timeSeriesProm = this.timeSeriesDictionnary.get(endpointNodeId);
    if (timeSeriesProm === undefined) {
      // cached before the first await: concurrent first calls must share the
      // same creation, or each one adds its own hasTimeSeries child
      timeSeriesProm = this.getConfigFormEndpoint(endpointNodeId).then(
        (cfg) =>
          new Promise<SpinalTimeSeries>(
            this.getOrCreateTimeSeriesProm(endpointNodeId, cfg)
          )
      );
      this.timeSeriesDictionnary.set(endpointNodeId, timeSeriesProm);
    }
    const timeSeries = await timeSeriesProm;
    await this.bindMaxDayToEndpoint(endpointNodeId, timeSeries);
    return timeSeries;
  }

  /**
   * Reads the config from the endpoint attributes of the category "default".
   * A missing attribute is created with its default value. A value present but
   * invalid is left untouched, reported and returned as undefined: a new time
   * series then gets the default, an existing one keeps its own value.
   * @private
   * @param {EndpointId} endpointNodeId
   * @return {*}  {Promise<Partial<TimeSeriesEndpointCfg>>}
   * @memberof SpinalServiceTimeseries
   */
  private async getConfigFormEndpoint(
    endpointNodeId: EndpointId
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
          SpinalTimeSeriesConfig.MAX_DAY,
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
   * Keeps `timeSeries.maxDay` equal to the endpoint attribute "timeSeries maxDay"
   * (a string), which is the source of truth. It is applied now, then each time
   * the endpoint's "default" attribute category changes: value edited or
   * replaced, attribute deleted then created again. A value that is not an
   * integer is ignored and the current one kept: `Number('')` is 0, and a
   * `maxDay` of 0 clears the archive.
   *
   * Installed once per endpoint. One-way only: a direct change of
   * `timeSeries.maxDay` is overwritten by the next change of the attribute.
   * @private
   * @param {EndpointId} endpointNodeId
   * @param {SpinalTimeSeries} timeSeries
   * @return {*}  {Promise<void>} never rejects, a failure is retried on the next call
   * @memberof SpinalServiceTimeseries
   */
  private bindMaxDayToEndpoint(
    endpointNodeId: EndpointId,
    timeSeries: SpinalTimeSeries
  ): Promise<void> {
    let binding = this.maxDayBindings.get(endpointNodeId);
    if (binding === undefined) {
      binding = this.createMaxDayBinding(endpointNodeId, timeSeries).catch(
        (error) => {
          // runs after the set below: the next call tries again
          this.maxDayBindings.delete(endpointNodeId);
          console.warn(
            `[spinal-model-timeseries] cannot bind "${MAX_DAY_ATTRIBUTE}" of endpoint ${endpointNodeId}:`,
            error
          );
        }
      );
      this.maxDayBindings.set(endpointNodeId, binding);
    }
    return binding;
  }

  private async createMaxDayBinding(
    endpointNodeId: EndpointId,
    timeSeries: SpinalTimeSeries
  ): Promise<void> {
    const node = SpinalGraphService.getRealNode(endpointNodeId);
    if (node === undefined) {
      throw new Error('endpoint node not found in SpinalGraphService');
    }
    // created if missing, so that an attribute added later is still followed
    const category = await attributeService.addCategoryAttribute(
      node,
      CONFIG_CATEGORY
    );
    const attributes = category.element;

    let lastInvalidValue: unknown;
    const apply = (): void => {
      const attr = findAttributeByLabel(attributes, MAX_DAY_ATTRIBUTE);
      if (attr === undefined) return;
      const raw = attr.value?.get();
      const maxDay = parseIntegerAttribute(raw);
      if (maxDay === undefined) {
        // the bind fires on any change of the category: report a value once
        if (raw !== lastInvalidValue) {
          warnInvalidAttribute(endpointNodeId, MAX_DAY_ATTRIBUTE, raw);
        }
        lastInvalidValue = raw;
        return;
      }
      lastInvalidValue = undefined;
      // no-op if equal: processes holding the same bind do not trigger each other
      setTimeSeriesMaxDay(timeSeries, maxDay);
    };
    // binds only run on the next tick: apply now, for an insert in this tick
    apply();
    attributes.bind(apply, false);
  }

  private getOrCreateTimeSeriesProm(
    endpointNodeId: string,
    cfg: Partial<TimeSeriesEndpointCfg>
  ): (
    resolve: (value: SpinalTimeSeries | PromiseLike<SpinalTimeSeries>) => void,
    reject: (reason?: any) => void
  ) => void {
    return async (resolve) => {
      const children = await SpinalGraphService.getChildren(endpointNodeId, [
        SpinalTimeSeries.relationName,
      ]);
      let timeSeriesProm: SpinalTimeSeries | PromiseLike<SpinalTimeSeries>;
      if (children.length === 0) {
        // create element
        const timeSeries = new SpinalTimeSeries(
          cfg.initialBlockSize ?? SpinalTimeSeriesConfig.INIT_BLOCK_SIZE,
          cfg.maxDay ?? SpinalTimeSeriesConfig.MAX_DAY
        );
        timeSeriesProm = timeSeries;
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
      } else {
        const timeSeries = await (<Promise<SpinalTimeSeries>>(
          children[0].element.load()
        ));
        // not timeSeries.setConfig: it needs both values (cfg may lack one)
        await applyTimeSeriesConfig(timeSeries, cfg);
        timeSeriesProm = timeSeries;
      }
      resolve(timeSeriesProm);
      return timeSeriesProm;
    };
  }

  /**
   * @param {SpinalTimeSeries} timeseries
   * @return {Promise<SpinalDateValue>}
   * @memberof SpinalServiceTimeseries
   */
  public getCurrent(timeseries: SpinalTimeSeries): Promise<SpinalDateValue> {
    return timeseries.getCurrent();
  }

  /**
   * @param {SpinalTimeSeries} timeseries
   * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
   * @memberof SpinalServiceTimeseries
   */
  public getDataFromLast24Hours(
    timeseries: SpinalTimeSeries
  ): Promise<AsyncIterableIterator<SpinalDateValue>> {
    return timeseries.getDataFromLast24Hours();
  }

  /**
   * @param {SpinalTimeSeries} timeseries
   * @param {number} [numberOfHours=1]
   * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
   * @memberof SpinalServiceTimeseries
   */
  public getDataFromLastHours(
    timeseries: SpinalTimeSeries,
    numberOfHours: number = 1
  ): Promise<AsyncIterableIterator<SpinalDateValue>> {
    return timeseries.getDataFromLastHours(numberOfHours);
  }

  /**
   * @param {SpinalTimeSeries} timeseries
   * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
   * @memberof SpinalServiceTimeseries
   */
  public getDataFromYesterday(
    timeseries: SpinalTimeSeries
  ): Promise<AsyncIterableIterator<SpinalDateValue>> {
    return timeseries.getDataFromYesterday();
  }

  /**
   * @param {SpinalTimeSeries} timeseries
   * @param {(string|number|Date)} [start=0]
   * @param {(string|number|Date)} [end=Date.now()]
   * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
   * @returns {Promise<SpinalDateValue[]>}
   * @memberof SpinalServiceTimeseries
   */
  public getFromIntervalTime(
    timeseries: SpinalTimeSeries,
    start: string | number | Date = 0,
    end: string | number | Date = Date.now(),
    includeLastBeforeStart: boolean = false
  ): Promise<SpinalDateValue[]> {
    return timeseries.getFromIntervalTime(start, end, includeLastBeforeStart);
  }

  /**
   * @param {SpinalTimeSeries} timeseries
   * @param {(string|number|Date)} [start=0]
   * @param {(string|number|Date)} [end=Date.now()]
   * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
   * @returns {Promise<AsyncIterableIterator<SpinalDateValue>>}
   * @memberof SpinalServiceTimeseries
   */
  public getFromIntervalTimeGen(
    timeseries: SpinalTimeSeries,
    start: string | number | Date = 0,
    end: string | number | Date = Date.now(),
    includeLastBeforeStart: boolean = false,
  ): Promise<AsyncIterableIterator<SpinalDateValue>> {
    return timeseries.getFromIntervalTimeGen(start, end, includeLastBeforeStart);
  }

  /**
   * @param {EndpointId} endpointNodeId
   * @return {Promise<SpinalTimeSeries>}
   * @memberof SpinalServiceTimeseries
   */
  async getTimeSeries(endpointNodeId: EndpointId): Promise<SpinalTimeSeries> {
    if (this.timeSeriesDictionnary.has(endpointNodeId)) {
      return this.timeSeriesDictionnary.get(endpointNodeId);
    }
    const children = await SpinalGraphService.getChildren(endpointNodeId, [
      SpinalTimeSeries.relationName,
    ]);
    if (children.length === 0) {
      return undefined;
    }
    const prom = <Promise<SpinalTimeSeries>>children[0].element.load();
    this.timeSeriesDictionnary.set(endpointNodeId, prom);
    return prom;
  }

  /**
   * @param {number} [numberOfHours=1]
   * @return {TimeSeriesIntervalDate}
   * @memberof SpinalServiceTimeseries
   */
  public getDateFromLastHours(
    numberOfHours: number = 1
  ): TimeSeriesIntervalDate {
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
  public getDateFromLastDays(numberOfDays: number = 1): TimeSeriesIntervalDate {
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
  public async getData(
    endpointNodeId: EndpointId,
    timeSeriesIntervalDate: TimeSeriesIntervalDate,
    includeLastBeforeStart: boolean = false
  ): Promise<SpinalDateValue[]> {
    const timeSeries = await this.getTimeSeries(endpointNodeId);
    if (!timeSeries) throw new Error('endpoint have no timeseries');
    return asyncGenToArray<SpinalDateValue>(
      await this.getFromIntervalTimeGen(
        timeSeries,
        timeSeriesIntervalDate.start,
        timeSeriesIntervalDate.end,
        includeLastBeforeStart
      )
    );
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
    const data = await this.getData(endpointNodeId, timeSeriesIntervalDate);
    return data.reduce((a, b) => a + b.value, 0);
  }
}
