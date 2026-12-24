# spinal-model-timeseries

Model + service to store values in time to an BmsEndpoint Node.
The value will be sorted by time etc...

doc/api : https://spinalcom.github.io/spinal-model-timeseries/

### Exemple to get the mean / max of last hours

```ts
const spinalServiceTimeseries = new SpinalServiceTimeseries();
const dateInter = spinalServiceTimeseries.getDateFromLastHours(1);
const mean = await spinalServiceTimeseries.getMean(endpointNodeId, dateInter);
const max = await spinalServiceTimeseries.getMax(endpointNodeId, dateInter);
```

_/!\ SpinalServiceTimeseries is suposed to have only one instance running_

## Some usefull method of the `SpinalServiceTimeseries`

### Add data to an Endpoint

```ts
pushFromEndpoint(endpointNodeId: EndpointId, value: number | boolean | string): Promise<boolean>;
insertFromEndpoint(endpointNodeId: EndpointId, value: number | boolean | string, date: number | string | Date): Promise<boolean>;
```

A pushed value is dated when `pushFromEndpoint` (or `SpinalTimeSeries.push`) is
called, not when it is stored : finding the timeseries or loading the archive
of the day can wait for the hub, and the value keeps its time. A value measured
earlier can be pushed with its own date : `timeseries.push(value, date)`.
Concurrent calls for an endpoint without timeseries create a single one.

### Get Date Interface

```ts
getDateFromLastHours(numberOfHours?: number): TimeSeriesIntervalDate;
getDateFromLastDays(numberOfDays?: number): TimeSeriesIntervalDate;
```

### Get Data using the Date Interface

```ts
getData(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate): Promise<SpinalDateValue[]>;
getMean(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate): Promise<number>;
getMax(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate): Promise<number>;
getMin(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate): Promise<number>;
getSum(endpointNodeId: EndpointId, timeSeriesIntervalDate: TimeSeriesIntervalDate): Promise<number>;
```

Reading an interval loads its days a few at a time, the next ones while one is
read, instead of one round trip to the hub per day :
`SpinalTimeSeriesArchive.loadAhead` days at once (8 by default). More is faster
on long intervals, but the hub sends them in one answer, that the program
handles at once.

### Misaligned archives

The archive keeps the dates of its days (`lstDate`) and the days (`lstItem`) in
two lists, that the hub stores apart. A write of one of them lost (a program
that stops while sending, a hub that restarts) leaves them misaligned : a date
pointing to another day, or to none. The reads, the pushes and the inserts on
such an archive rebuild `lstDate` from the day each archive of `lstItem` holds
(`dateDay`), and log it : `[spinal-model-timeseries] timeseries archive ...: 27
dates for 25 days, the dates were rebuilt from the days`. The purge waits until
the lists are aligned again. `archive.realign()` does it on demand.

## Series kept by the hub (2.0)

With SpinalHub 4.5.0 (feature `timeseries`) and spinal-core-connectorjs 2.7, a
series can be kept by the hub: the `SpinalTimeSeries` node stays (same relation
`hasTimeSeries`, same type), and holds a `store` in place of the archive of
days. The methods and the service work the same on both kinds of series: the
hub keeps the values, drops the days older than `maxDay`, and computes the
figures (`getMean`, `getMax`, ...) itself.

- New series are kept by the hub only on a hub that names `timeseries-native`:
  a hub whose series were converted (`spinalhub --convert-timeseries
  to-native`), or started with `--timeseries-native`. Elsewhere they stay
  series of days, which the programs still using 1.x read.
- Convert a hub only once every program reading or writing its series uses 2.0.
  `spinalhub --convert-timeseries to-models` converts it back.
- `getDays(start?, end?)`: the UTC days with values (start of each), for both
  kinds; use it in place of `getArchive().getDates()`.
- `isNative()`: whether the series is kept by the hub.
- On a series kept by the hub, `getDataOfDay` gives the values of the day in a
  `SpinalTimeSeriesArchiveDay` of their own (changing it changes nothing), and
  `getArchive()` the reading methods of an archive (its `getDates()` is the
  days at the time of the call).
- `push` and `insert` resolve once the value is queued: the values of a few ms
  go to the hub in one request, before any read of the series.

### Texts and booleans

A series kept by the hub holds numbers, booleans or texts (SpinalHub feature
`timeseries-types`): a mode, a state, an alarm flag, a message.

- `pushFromEndpoint(id, 'heat')` creates a text series for an endpoint without
  one, `pushFromEndpoint(id, true)` a boolean series, on a hub that names
  `timeseries-native`. Elsewhere a new series holds numbers, as in 1.x.
- A series keeps its type; a value of another type is converted: a number
  series takes `true` as 1 and `'21.5'` as 21.5 (a text that is not a number
  as NaN), a boolean series takes a number as true but 0 and `'true'` /
  `'false'`, a text series takes anything as its text.
- `new SpinalTimeSeries<string>(blockSize, maxDay, undefined, 'text')` (or
  `'boolean'`) creates one directly; it throws on a hub without
  `timeseries-types`.
- `getValueType()` on a series, `service.getValueType(endpointId)`: `'number'`,
  `'boolean'` or `'text'`.
- Booleans read back as `true` / `false`; the figures (`getMean`, `getSum`,
  ...) count them as 1 / 0. A text series has no figures (they throw) and no
  `getDataOfDay`.
- `getDurations(start, end)` on a series, `service.getDurations(endpointId,
  interval)`: how long each value held, in ms, sorted by value
  (`[{ value: 'auto', duration: 3600000 }, ...]`), for any series (computed by
  the hub for a series it keeps). The value before start counts from start;
  the last one holds up to end, or now if earlier.

### The past kept reduced (not released, SpinalHub naming `timeseries-batch`)

A hub of the long retention keeps every value for 31 days, then 15-minute
buckets up to a year, then 1-hour buckets (booleans and texts: their changes).
It needs spinal-core-connectorjs with the long retention (`TimeSeries.read`);
nothing changes for a program that does not call the methods below.

- `getFromIntervalTime` is unchanged: over reduced days it gives one point a
  bucket (the last value, at its date). `getReducedSpans(start, end)` says
  which parts are reduced (`{ from, to, width, form }`, width -1: changes).
- `getBuckets(start, end, width = '15m')` on a series,
  `service.getBuckets(endpointId, interval, width)`: `{ start, width, count,
  min, max, first, last, mean }` per bucket. Folded by the hub on such a hub
  (never narrower than what it keeps), folded here for a series of days or on
  an older hub: the same result where nothing is reduced.

  ```js
  const hours = await service.getBuckets(id, service.getDateFromLastDays(90), '1h');
  ```
- `getFromIntervalTimeReduced(start, end, { resolution, step })`,
  `service.getDataReduced(endpointId, interval, options)`: `{ values, buckets,
  reduced }`, the values where the hub has them and the buckets where it
  reduced (`resolution: 'raw'` the values only, `'buckets'` buckets over the
  whole range).
- `getRule()`, `setRule({ fullDays, width1, until1Days, width2, sealHours,
  neverReduced })`, `clearRule()` on a series kept by the hub,
  `service.getRule(id)` / `service.setRule(id, rule | null)`: the rule of the
  series; `setRule` rejects when the hub refuses it. `maxDay` is not part of
  it. On an older hub they reject with the connector's error (`code:
  'unsupported'`); a series of days has no rule.

  ```js
  await service.setRule(id, { fullDays: 1, width1: '1m' }); // a fast series
  ```
- `service.insertManyFromEndpoints([{ endpointNodeId, values: [{ date, value
  }] }])` and `service.insertMany([{ timeSeries, values }])`: the values of many
  series in one command on such a hub, converted and rounded as `insert`; one
  result per item `{ taken, refused, code, reason, error? }` (`reason`:
  `'taken'`, `'wrong-kind'`, `'over-rate'`, `'over-disk-budget'`,
  `'reduced-day'`, ...; `'failed'` for an endpoint without a series). On an
  older hub each value is inserted as `insertFromEndpoint` does.
- `service.getHubCounters()`: the time-series counters of the hub (once a
  minute), `service.hubHasLongRetention()`.

## Test

With a real hub for the tests of the series kept by the hub (skipped without):
`SPINALHUB_BIN=/path/to/spinalhub`.


On node 24+ test with :
```
NODE_OPTIONS=--no-experimental-strip-types npx mocha --require ts-node/register 'test/**/*.ts'
```
