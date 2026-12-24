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
import {
  FileSystem,
  Model,
  Ptr,
  spinalCore,
  type Val,
  type Str,
} from 'spinal-core-connectorjs';
import { genUID } from '../utils/genUID';
import { loadPtr } from '../utils/loadPtr';
import { lastDateValue } from '../utils/lastDateValue';
import type { SpinalDateDuration, SpinalDateValue } from '../interfaces/SpinalDateValue';
import type { SpinalTimeSeriesValue, SpinalTimeSeriesValueType } from '../interfaces/SpinalTimeSeriesValueType';
import { SpinalTimeSeriesArchive } from './SpinalTimeSeriesArchive';
import { SpinalTimeSeriesArchiveDay } from './SpinalTimeSeriesArchiveDay';
import { SpinalTimeSeriesConfig } from '../SpinalTimeSeriesConfig';
import {
  type NativeStore,
  NativeArchiveView,
  durationsOf,
  hubCreatesNative,
  hubHasTypes,
  nativeAdd,
  roundForSeries,
  nativeCurrent,
  nativeDay,
  nativeDays,
  nativeDurations,
  nativeInterval,
  nativeIntervalGen,
  newStore,
  storeOf,
  syncMaxDay,
  timeOf,
  valueAs,
  valueTypeOf,
  BUCKET_WIDTH,
  nativeBuckets,
  nativeClearRule,
  nativeGetRule,
  nativeInfo,
  nativeReducedRead,
  nativeReducedSpans,
  nativeSetRule,
} from './native';
import type {
  SpinalTimeSeriesBucket,
  SpinalTimeSeriesReducedRead,
  SpinalTimeSeriesReducedSpan,
  SpinalTimeSeriesRule,
  SpinalTimeSeriesRuleState,
} from '../interfaces/SpinalTimeSeriesLong';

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
export class SpinalTimeSeries<V extends SpinalTimeSeriesValue = number> extends Model {
  /**
   * @static
   * @type {string}
   * @memberof SpinalTimeSeries
   */
  public static relationName: string = 'hasTimeSeries';
  /**
   * @static
   * @type {string}
   * @memberof SpinalTimeSeries
   */
  public static nodeTypeName: string = 'TimeSeries';

  public id: Str;
  public currentArchive: Ptr<SpinalTimeSeriesArchiveDay>;
  public archive: Ptr<SpinalTimeSeriesArchive>;
  /** a series kept by the hub (SpinalHub 4.5.0 timeseries): its values, with no archive of days */
  public store?: NativeStore;

  public archiveProm: Promise<SpinalTimeSeriesArchive>;
  // the archive of the last day pushed to, at hand for the next pushes
  private dayCache: { day: number; promise: Promise<SpinalTimeSeriesArchiveDay> } = null;
  private loadPtrDictionary: Map<
    number,
    Promise<SpinalTimeSeriesArchiveDay | SpinalTimeSeriesArchive>
  >;
  /**
   * @type {Val} number of days to keep, default 2 days
   * ```
   * < 0 = keep infinitly
   * 0 = no timeseries
   * > 0 = nbr of day to keep
   * ```
   * @memberof SpinalTimeSeries
   */
  public maxDay: Val;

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
  constructor(
    initialBlockSize: number = SpinalTimeSeriesConfig.INIT_BLOCK_SIZE,
    maxDay: number = SpinalTimeSeriesConfig.MAX_DAY,
    native?: boolean,
    valueType: SpinalTimeSeriesValueType = 'number'
  ) {
    super();
    this.archiveProm = null;
    this.dayCache = null;
    this.loadPtrDictionary = new Map();
    if (FileSystem._sig_server === false) return;

    const typed = valueType !== 'number';
    if (typed && (native === false || (native === undefined && !hubHasTypes()))) {
      throw new Error(`a ${valueType} series is kept by the hub: SpinalHub 4.5.0 with timeseries-types is needed`);
    }
    if (native ?? (typed || hubCreatesNative())) {
      this.add_attr({
        id: genUID(),
        maxDay,
        store: newStore(maxDay, valueType),
      });
      return;
    }

    const archive = new SpinalTimeSeriesArchive(initialBlockSize);
    this.archiveProm = Promise.resolve(archive);

    this.add_attr({
      id: genUID(),
      maxDay,
      archive: new Ptr(archive),
      currentArchive: new Ptr(0),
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
  public async getFromIntervalTimeGen(
    start: number | string | Date = 0,
    end: number | string | Date = Date.now(),
    includeLastBeforeStart: boolean = false,
  ): Promise<AsyncIterableIterator<SpinalDateValue<V>>> {
    const store = storeOf(this);
    if (store) return nativeIntervalGen(store, start, end, includeLastBeforeStart);
    const archive = await this.getArchive();
    // a series of days holds numbers
    return <AsyncIterableIterator<SpinalDateValue<V>>>(<unknown>archive.getFromIntervalTimeGen(start, end, includeLastBeforeStart));
  }
  /**
   * @param {(number|string|Date)} [start=0]
   * @param {(number|string|Date)} [end=Date.now()]
   * @param {boolean} [includeLastBeforeStart=false] - If true, include the last value before start.
   * @returns {Promise<SpinalDateValue<V>[]>}
   * @memberof SpinalTimeSeries
   */
  public async getFromIntervalTime(
    start: number | string | Date = 0,
    end: number | string | Date = Date.now(),
    includeLastBeforeStart: boolean = false,
  ): Promise<SpinalDateValue<V>[]> {
    const store = storeOf(this);
    if (store) return nativeInterval(store, start, end, includeLastBeforeStart);
    const archive = await this.getArchive();
    return <SpinalDateValue<V>[]>(<unknown>archive.getFromIntervalTime(start, end, includeLastBeforeStart));
  }
  /**
   * @returns {Promise<SpinalDateValue>}
   * @memberof SpinalTimeSeries
   */
  public async getCurrent(): Promise<SpinalDateValue<V>> {
    const store = storeOf(this);
    if (store) return nativeCurrent(this, store);
    if (this.maxDay.get() === 0) {
      return Promise.resolve(<SpinalDateValue<V>>{
        date: NaN,
        value: NaN,
      });
    }
    const currentDay = await this.getCurrentDay();
    return <SpinalDateValue<V>>(<unknown>lastDateValue(currentDay));
  }

  public async setConfig(
    initialBlockSize: number,
    maxDay: number
  ): Promise<void> {
    const store = storeOf(this);
    // a series kept by the hub has no blocks
    if (!store) {
      const archive = await this.getArchive();
      archive.initialBlockSize.set(initialBlockSize);
    }
    if (typeof this.maxDay === 'undefined') {
      this.add_attr('maxDay', maxDay);
    } else this.maxDay.set(maxDay);
    if (store) syncMaxDay(this, store);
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
  public async push(
    value: V,
    date: number | string | Date = Date.now()
  ): Promise<void> {
    const time = new Date(date).getTime();
    if (isNaN(time)) throw new Error(`the value [${date}] is not a valid date`);
    const store = storeOf(this);
    if (store) return nativeAdd(this, store, value, time);
    const archive = await this.getArchive();
    if (this.maxDay.get() !== 0) {
      const day = await this.getDayArchive(time);
      day.push(roundForSeries(this, <number>valueAs(value, 'number')), time);
    }
    archive.purgeArchive(this.maxDay.get());
  }

  /**
   * @param {V} value converted as push does
   * @returns {Promise<void>}
   * @memberof SpinalTimeSeries
   */
  public async insert(
    value: V,
    date: number | string | Date
  ): Promise<void> {
    const store = storeOf(this);
    if (store) {
      const time = new Date(date).getTime();
      if (isNaN(time)) throw new Error(`the value [${date}] is not a valid date`);
      return nativeAdd(this, store, value, time);
    }
    let currentDay: SpinalTimeSeriesArchiveDay;
    const archive = await this.getArchive();
    if (this.maxDay.get() !== 0) {
      currentDay = await archive.getOrCreateArchiveAtDate(date, this.maxDay.get());
      currentDay.insert(roundForSeries(this, <number>valueAs(value, 'number')), date);
    }
    archive.purgeArchive(this.maxDay.get());
  }

  /**
   * @param {(number | string | Date)} date
   * @returns {Promise<SpinalTimeSeriesArchiveDay>}
   * @memberof SpinalTimeSeries
   */
  public async getDataOfDay(
    date: number | string | Date
  ): Promise<SpinalTimeSeriesArchiveDay> {
    const store = storeOf(this);
    // kept by the hub: the values of the day in a day of their own (changing it changes nothing)
    if (store) return nativeDay(store, date);
    const archive = await this.getArchive();
    return archive.getArchiveAtDate(date);
  }

  /** whether the series is kept by the hub (a `store`), not as days of models */
  public isNative(): boolean {
    return storeOf(this) !== undefined;
  }

  /** what the series holds: numbers (always for a series of days), booleans or texts */
  public getValueType(): SpinalTimeSeriesValueType {
    return valueTypeOf(this);
  }

  /**
   * How long each value held from start to end, in ms, sorted by value: the time in each state of a boolean or text
   * series (or of a number series holding a few values). The value before start counts from start; the last one holds
   * up to end, or now if earlier.
   */
  public async getDurations(
    start: number | string | Date,
    end: number | string | Date = Date.now()
  ): Promise<SpinalDateDuration<V>[]> {
    const store = storeOf(this);
    if (store) return nativeDurations(store, start, end);
    const s = timeOf(start, 'start');
    const e = timeOf(end, 'end');
    return durationsOf(await this.getFromIntervalTime(s, e, true), s, e);
  }

  /**
   * Buckets of `width` ms (default 15 minutes; '15m', '1h' or ms, dividing a day) from start to end: count, min, max,
   * first, last, mean of the values of each. On a hub keeping the past reduced, folded by the hub, its buckets where
   * it reduced (never narrower than them); for a series of days or on an older hub, folded here from the values. A
   * text series has none.
   */
  public getBuckets(
    start: number | string | Date,
    end: number | string | Date = Date.now(),
    width: number | string = BUCKET_WIDTH
  ): Promise<SpinalTimeSeriesBucket[]> {
    return nativeBuckets(this, start, end, width);
  }

  /**
   * The range as the hub keeps it, said as such: the values where it has them, the buckets where it reduced the past
   * (numbers), the changes where it kept them (booleans, texts: given as values), and the parts reduced. resolution
   * 'raw': the values at full resolution only; 'buckets': buckets over the whole range (step: their width). A series
   * of days or a hub that reduces nothing: every value, no part reduced. getFromIntervalTime is unchanged: on a
   * reduced range it gives one point per bucket (the last value, at its date), and getReducedSpans says where.
   */
  public getFromIntervalTimeReduced(
    start: number | string | Date,
    end: number | string | Date = Date.now(),
    options: { resolution?: 'auto' | 'raw' | 'buckets'; step?: number | string } = {}
  ): Promise<SpinalTimeSeriesReducedRead<V>> {
    return nativeReducedRead(this, start, end, options);
  }

  /** the parts of the range the hub keeps reduced, in date order (none for a series of days or on an older hub) */
  public getReducedSpans(
    start: number | string | Date = 0,
    end: number | string | Date = Date.now()
  ): Promise<SpinalTimeSeriesReducedSpan[]> {
    return nativeReducedSpans(this, start, end);
  }

  /** the rule of the series kept by the hub, the levels it follows, the days kept */
  public getRule(): Promise<SpinalTimeSeriesRuleState> {
    return nativeGetRule(this);
  }

  /**
   * Gives the series kept by the hub its own rule (e.g. `{ fullDays: 1, width1: '1m' }`, `{ neverReduced: true }`);
   * resolves once the hub follows it, rejects when it refused it (the series keeps its rule). The maxDay of the series
   * is not part of it.
   */
  public setRule(rule: SpinalTimeSeriesRule): Promise<SpinalTimeSeriesRuleState> {
    return nativeSetRule(this, rule);
  }

  /** the hub's rule again */
  public clearRule(): Promise<SpinalTimeSeriesRuleState> {
    return nativeClearRule(this);
  }

  /** the rule, the levels followed and the counters of the series (values added, refused, segments by width) */
  public getInfo(): Promise<any> {
    return nativeInfo(this);
  }

  /**
   * The UTC days with values (the start of each), sorted, from start to end: what `getArchive().getDates()` listed,
   * for both kinds of series.
   */
  public async getDays(
    start: number | string | Date = 0,
    end: number | string | Date = 8.64e15
  ): Promise<number[]> {
    const store = storeOf(this);
    if (store) return nativeDays(store, start, end);
    const s = SpinalTimeSeriesArchive.normalizeDate(start);
    const e = new Date(end).getTime();
    const dates = (await this.getArchive()).getDates();
    const days = new Set<number>();
    for (let idx = 0; idx < dates.length; idx += 1) {
      const day = dates[idx].get();
      if (day >= s && day <= e) days.add(day);
    }
    return [...days].sort((a, b) => a - b);
  }

  /**
   * @returns {Promise<SpinalTimeSeriesArchive>}
   * @memberof SpinalTimeSeries
   */
  public getArchive(): Promise<SpinalTimeSeriesArchive> {
    const store = storeOf(this);
    // kept by the hub: the reading methods of an archive, through the hub
    if (store) return <Promise<SpinalTimeSeriesArchive>>(<unknown>NativeArchiveView.of(store));
    if (this.archiveProm !== null) return this.archiveProm;
    const promise = <Promise<SpinalTimeSeriesArchive>>(
      loadPtr(this.loadPtrDictionary, this.archive)
    );
    this.archiveProm = promise;
    // a failed load is tried again on the next call, instead of failing forever
    promise.catch(() => {
      if (this.archiveProm === promise) this.archiveProm = null;
    });
    return promise;
  }

  /**
   * @returns {Promise<SpinalTimeSeriesArchiveDay>}
   * @memberof SpinalTimeSeries
   */
  public getCurrentDay(): Promise<SpinalTimeSeriesArchiveDay> {
    const store = storeOf(this);
    if (store) return nativeDay(store, Date.now());
    return this.getDayArchive(Date.now());
  }

  /**
   * The archive of the day of a date, created if needed. The last one is kept
   * at hand : consecutive pushes do not look for it again.
   */
  private getDayArchive(date: number): Promise<SpinalTimeSeriesArchiveDay> {
    const day = SpinalTimeSeriesArchive.normalizeDate(date);
    if (this.dayCache !== null && this.dayCache.day === day) {
      return this.dayCache.promise;
    }
    const promise = this.getArchive().then((archive) =>
      archive.getOrCreateArchiveAtDate(day, this.maxDay.get())
    );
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
  public async getDataFromYesterday(): Promise<
    AsyncIterableIterator<SpinalDateValue<V>>
  > {
    const end = new Date().setUTCHours(0, 0, 0, -1);
    const start = new Date(end).setUTCHours(0, 0, 0, 0);
    return this.getFromIntervalTimeGen(start, end);
  }

  /**
   * @alias getDataFromLastDays(1)
   * @returns {Promise<AsyncIterableIterator<SpinalDateValue<V>>>}
   * @memberof SpinalTimeSeries
   */
  public getDataFromLast24Hours(): Promise<
    AsyncIterableIterator<SpinalDateValue<V>>
  > {
    return this.getDataFromLastDays(1);
  }

  /**
   * @param {number} [numberOfHours=1]
   * @returns {Promise<AsyncIterableIterator<SpinalDateValue<V>>>}
   * @memberof SpinalTimeSeries
   */
  public async getDataFromLastHours(
    numberOfHours: number = 1
  ): Promise<AsyncIterableIterator<SpinalDateValue<V>>> {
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
  public async getDataFromLastDays(
    numberOfDays: number = 1
  ): Promise<AsyncIterableIterator<SpinalDateValue<V>>> {
    const end = Date.now();
    const start = new Date();
    start.setDate(start.getDate() - numberOfDays);
    return this.getFromIntervalTimeGen(start, end);
  }
}

spinalCore.register_models(SpinalTimeSeries);
