/*
 * Copyright 2026 SpinalCom - www.spinalcom.com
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

import {} from 'mocha';
import * as assert from 'assert';
import { Model, Val } from 'spinal-core-connectorjs';
import { SpinalGraphService } from 'spinal-env-viewer-graph-service';
import { attributeService } from 'spinal-env-viewer-plugin-documentation-service';
import {
  SpinalServiceTimeseries,
  SpinalTimeSeries,
  parseIntegerAttribute,
  parseDecimalsAttribute,
} from '../../src';
import { roundTo } from '../../src/timeseries/native';
import { SPINAL_RELATION_PTR_LST_TYPE } from 'spinal-env-viewer-graph-service';

const MAX_DAY = 'timeSeries maxDay';
const DAY_MS = 86400000;

/** `maxDay` as a write sees it: every write starts with getOrCreateTimeSeries */
async function maxDayAtWrite(
  service: SpinalServiceTimeseries,
  id: string
): Promise<number> {
  return (await service.getOrCreateTimeSeries(id)).maxDay.get();
}

async function createEndpoint(maxDay?: string) {
  const id: string = SpinalGraphService.createNode(
    { name: 'endpoint', type: 'BmsEndpoint' },
    new Model()
  );
  const node = SpinalGraphService.getRealNode(id);
  if (maxDay !== undefined) await setAttribute(node, MAX_DAY, maxDay);
  return { id, node };
}

function setAttribute(node, label: string, value: string) {
  return attributeService.addAttributeByCategoryName(
    node,
    'default',
    label,
    value
  );
}

async function getAttribute(node, label: string) {
  const [attr] = await attributeService.getAttributesByCategory(
    node,
    'default',
    label
  );
  return attr;
}

async function countPointsSince(
  timeSeries: SpinalTimeSeries,
  start: number
): Promise<number> {
  return (await timeSeries.getFromIntervalTime(start, Date.now())).length;
}

describe('parseIntegerAttribute', () => {
  it('accepts an optionally signed integer, as a string or a number', () => {
    assert.strictEqual(parseIntegerAttribute('-1'), -1);
    assert.strictEqual(parseIntegerAttribute(' 2 '), 2);
    assert.strictEqual(parseIntegerAttribute('+5'), 5);
    assert.strictEqual(parseIntegerAttribute('0'), 0);
    assert.strictEqual(parseIntegerAttribute(7), 7);
  });

  it('rejects anything else, never turning an empty value into 0', () => {
    const invalid = ['', '   ', 'abc', '2.5', '1e3', '0x10', '2 days'];
    for (const value of invalid) {
      assert.strictEqual(parseIntegerAttribute(value), undefined, value);
    }
    for (const value of [NaN, 2.5, null, undefined, true, {}]) {
      assert.strictEqual(parseIntegerAttribute(value), undefined);
    }
  });
});

describe('SpinalServiceTimeseries "timeSeries maxDay" attribute', () => {
  const warnings: string[] = [];
  const consoleWarn = console.warn;
  const oldDate = () => Date.now() - 30 * DAY_MS;

  beforeEach(() => {
    warnings.length = 0;
    console.warn = (...args: unknown[]) => {
      warnings.push(args.join(' '));
    };
  });
  afterEach(() => {
    console.warn = consoleWarn;
  });

  it('[control] with maxDay 2, an old point is purged right after insert', async () => {
    const service = new SpinalServiceTimeseries();
    const { id } = await createEndpoint('2');
    const date = oldDate();

    assert.strictEqual(await service.insertFromEndpoint(id, 1, date), true);

    const timeSeries = await service.getOrCreateTimeSeries(id);
    assert.strictEqual(await countPointsSince(timeSeries, date - 1000), 0);
  });

  it('keeps old points once the attribute is changed to -1 on a loaded time series', async () => {
    const service = new SpinalServiceTimeseries();
    const { id, node } = await createEndpoint('2');
    const timeSeries = await service.getOrCreateTimeSeries(id);
    assert.strictEqual(timeSeries.maxDay.get(), 2);

    await setAttribute(node, MAX_DAY, '-1');
    const date = oldDate();
    assert.strictEqual(await service.insertFromEndpoint(id, 1, date), true);

    assert.strictEqual(timeSeries.maxDay.get(), -1);
    assert.strictEqual(await countPointsSince(timeSeries, date - 1000), 1);
  });

  it('follows each valid edit at the next write and ignores invalid values', async () => {
    const service = new SpinalServiceTimeseries();
    const { id, node } = await createEndpoint('-1');
    await service.getOrCreateTimeSeries(id);

    await setAttribute(node, MAX_DAY, '5');
    assert.strictEqual(await maxDayAtWrite(service, id), 5);

    for (const invalid of ['', 'abc', '2.5']) {
      await setAttribute(node, MAX_DAY, invalid);
      assert.strictEqual(
        await maxDayAtWrite(service, id),
        5,
        `after "${invalid}"`
      );
    }
    assert.strictEqual(warnings.length, 3);

    (await getAttribute(node, MAX_DAY)).value.set(' 7 ');
    assert.strictEqual(await maxDayAtWrite(service, id), 7);
  });

  it('follows the attribute when its value model is replaced or the attribute re-created', async () => {
    const service = new SpinalServiceTimeseries();
    const { id, node } = await createEndpoint('-1');
    await service.getOrCreateTimeSeries(id);
    const attr = await getAttribute(node, MAX_DAY);

    attr.mod_attr('value', new Val(3));
    assert.strictEqual(await maxDayAtWrite(service, id), 3);

    // setValue on a value that is not a Str replaces it with a new Str
    attr.setValue('4');
    assert.strictEqual(await maxDayAtWrite(service, id), 4);

    const category = await attributeService.getCategoryByName(node, 'default');
    category.element.remove(attr);
    await setAttribute(node, MAX_DAY, '9');
    assert.strictEqual(await maxDayAtWrite(service, id), 9);
  });

  it('applies the attribute on the first write to a time series first loaded by a read', async () => {
    // time series created by another service, then its model maxDay made stale
    const other = new SpinalServiceTimeseries();
    const { id } = await createEndpoint('-1');
    const timeSeries = await other.getOrCreateTimeSeries(id);
    timeSeries.maxDay.set(2);

    const service = new SpinalServiceTimeseries();
    assert.strictEqual(await service.getTimeSeries(id), timeSeries);
    assert.strictEqual(timeSeries.maxDay.get(), 2);

    const date = oldDate();
    assert.strictEqual(await service.insertFromEndpoint(id, 1, date), true);
    assert.strictEqual(timeSeries.maxDay.get(), -1);
    assert.strictEqual(await countPointsSince(timeSeries, date - 1000), 1);
  });

  it('re-applies the attribute before each write, over a stale maxDay from another program', async () => {
    const service = new SpinalServiceTimeseries();
    const { id } = await createEndpoint('-1');
    const timeSeries = await service.getOrCreateTimeSeries(id);
    const date = oldDate();

    // a stale value received from another program, the attribute unchanged
    timeSeries.maxDay.set(2);
    assert.strictEqual(await service.insertFromEndpoint(id, 1, date), true);
    assert.strictEqual(timeSeries.maxDay.get(), -1);
    assert.strictEqual(await countPointsSince(timeSeries, date - 1000), 1);

    timeSeries.maxDay.set(2);
    assert.strictEqual(await service.pushFromEndpoint(id, 2), true);
    assert.strictEqual(timeSeries.maxDay.get(), -1);
    assert.strictEqual(await countPointsSince(timeSeries, date - 1000), 2);
  });

  it('reports an invalid attribute once, not on each write', async () => {
    const service = new SpinalServiceTimeseries();
    const { id, node } = await createEndpoint('-1');
    const timeSeries = await service.getOrCreateTimeSeries(id);

    await setAttribute(node, MAX_DAY, 'abc');
    for (let index = 0; index < 3; index += 1) {
      assert.strictEqual(await service.pushFromEndpoint(id, index), true);
    }

    assert.strictEqual(timeSeries.maxDay.get(), -1);
    assert.strictEqual(warnings.length, 1);
  });

  it('concurrent first calls create a single time series', async () => {
    const service = new SpinalServiceTimeseries();
    const { id } = await createEndpoint('-1');

    const [first, ...others] = await Promise.all([
      service.getOrCreateTimeSeries(id),
      service.getOrCreateTimeSeries(id),
      service.getOrCreateTimeSeries(id),
    ]);

    for (const timeSeries of others) assert.strictEqual(timeSeries, first);
    const children = await SpinalGraphService.getChildren(id, [
      SpinalTimeSeries.relationName,
    ]);
    assert.strictEqual(children.length, 1);
  });

  it('creates the missing attributes with their default value', async () => {
    const service = new SpinalServiceTimeseries();
    const { id, node } = await createEndpoint();

    const timeSeries = await service.getOrCreateTimeSeries(id);

    assert.strictEqual(timeSeries.maxDay.get(), 2);
    assert.strictEqual((await getAttribute(node, MAX_DAY)).value.get(), '2');
    assert.strictEqual(
      (await getAttribute(node, 'timeSeries initialBlockSize')).value.get(),
      '50'
    );
  });

  it('never overwrites an invalid attribute: new time series get the default', async () => {
    const service = new SpinalServiceTimeseries();
    const { id, node } = await createEndpoint('abc');

    const timeSeries = await service.getOrCreateTimeSeries(id);

    assert.strictEqual(timeSeries.maxDay.get(), 2);
    assert.strictEqual((await getAttribute(node, MAX_DAY)).value.get(), 'abc');
    assert.ok(warnings.length >= 1);
  });

  it('adds maxDay to an old time series model that has none', async () => {
    const { id } = await createEndpoint('-1');
    const timeSeries = await new SpinalServiceTimeseries().getOrCreateTimeSeries(id);
    timeSeries.rem_attr('maxDay');

    await new SpinalServiceTimeseries().getOrCreateTimeSeries(id);

    assert.strictEqual(timeSeries.maxDay.get(), -1);
  });

  it('only uses model fields: the instance may come from an older copy of the class', async () => {
    const { id, node } = await createEndpoint('-1');
    const timeSeries = await new SpinalServiceTimeseries().getOrCreateTimeSeries(id);
    // what an older class could do with a value it does not expect
    Object.assign(timeSeries, {
      setConfig: () => Promise.reject(new Error('setConfig must not be called')),
      setMaxDay: undefined,
    });
    await setAttribute(node, MAX_DAY, 'abc');

    const service = new SpinalServiceTimeseries();
    assert.strictEqual(await service.getOrCreateTimeSeries(id), timeSeries);
    assert.strictEqual(timeSeries.maxDay.get(), -1);

    await setAttribute(node, MAX_DAY, '5');
    assert.strictEqual(await maxDayAtWrite(service, id), 5);
  });

  it('never overwrites an invalid attribute: existing time series keep their value', async () => {
    const { id, node } = await createEndpoint('-1');
    await new SpinalServiceTimeseries().getOrCreateTimeSeries(id);
    await setAttribute(node, MAX_DAY, '');

    // fresh service, as after a restart
    const timeSeries = await new SpinalServiceTimeseries().getOrCreateTimeSeries(id);

    assert.strictEqual(timeSeries.maxDay.get(), -1);
    assert.strictEqual((await getAttribute(node, MAX_DAY)).value.get(), '');
  });
});

describe('parseDecimalsAttribute and roundTo', () => {
  it('takes 0 to 9 and none', () => {
    assert.strictEqual(parseDecimalsAttribute('2'), 2);
    assert.strictEqual(parseDecimalsAttribute(' 0 '), 0);
    assert.strictEqual(parseDecimalsAttribute(9), 9);
    assert.strictEqual(parseDecimalsAttribute('None'), -1);
    assert.strictEqual(parseDecimalsAttribute('-1'), -1);
    for (const value of ['10', '-2', '0.5', '', 'abc', '2 decimals', null, undefined]) {
      assert.strictEqual(parseDecimalsAttribute(value), undefined, String(value));
    }
  });

  it('rounds as the hub does: half away from zero, no -0, large and non-finite values as they are', () => {
    assert.strictEqual(roundTo(21.346, 2), 21.35);
    assert.strictEqual(roundTo(21.345, 2), 21.35);
    assert.strictEqual(roundTo(0.1 + 0.2, 2), 0.3);
    assert.strictEqual(roundTo(2.5, 0), 3);
    assert.strictEqual(roundTo(-2.5, 0), -3);
    assert.ok(Object.is(roundTo(-0.004, 2), 0));
    assert.strictEqual(roundTo(1e300, 2), 1e300);
    assert.ok(Number.isNaN(roundTo(NaN, 2)));
    assert.strictEqual(roundTo(1.23456789012, 9), 1.23456789);
    assert.strictEqual(roundTo(5.55555, -1), 5.55555);
  });
});

describe('SpinalServiceTimeseries "timeSeries decimals" attribute', () => {
  const warnings: string[] = [];
  const consoleWarn = console.warn;
  beforeEach(() => {
    warnings.length = 0;
    console.warn = (...args: unknown[]) => {
      warnings.push(args.join(' '));
    };
  });
  afterEach(() => {
    console.warn = consoleWarn;
  });

  const lastValue = async (service: SpinalServiceTimeseries, id: string) =>
    (await service.getCurrent(await service.getOrCreateTimeSeries(id))).value;

  it('rounds to 2 decimals when the endpoint has no attribute, without creating it', async () => {
    const service = new SpinalServiceTimeseries();
    const { id, node } = await createEndpoint('-1');
    await service.pushFromEndpoint(id, 21.346);
    assert.strictEqual(await lastValue(service, id), 21.35);
    assert.strictEqual(await getAttribute(node, 'timeSeries decimals'), undefined);
    // a program pushing to the series it got from the service: rounded too
    const timeSeries = await service.getOrCreateTimeSeries(id);
    await timeSeries.push(1.23456);
    assert.strictEqual((await timeSeries.getCurrent()).value, 1.23);
  });

  it('follows the attribute: a number of decimals, none, and an invalid value reported once', async () => {
    const service = new SpinalServiceTimeseries();
    const { id, node } = await createEndpoint('-1');
    await setAttribute(node, 'timeSeries decimals', '3');
    await service.pushFromEndpoint(id, 21.34567);
    assert.strictEqual(await lastValue(service, id), 21.346);
    const attr = await getAttribute(node, 'timeSeries decimals');
    attr.value.set('none');
    await service.pushFromEndpoint(id, 21.34567);
    assert.strictEqual(await lastValue(service, id), 21.34567);
    attr.value.set('0');
    await service.pushFromEndpoint(id, 21.6);
    assert.strictEqual(await lastValue(service, id), 22);
    attr.value.set('two');
    await service.pushFromEndpoint(id, 21.6);
    await service.pushFromEndpoint(id, 21.4);
    assert.strictEqual(await lastValue(service, id), 21, 'an invalid value keeps the decimals of before');
    assert.strictEqual(warnings.filter((w) => w.includes('timeSeries decimals')).length, 1);
  });
});

describe('SpinalServiceTimeseries: a missing "timeSeries maxDay" on an endpoint with a series', () => {
  it('is created with the retention of the series (set by a conversion), not the default', async () => {
    const { id, node } = await createEndpoint();
    const timeSeries = new SpinalTimeSeries(50, 365);
    const tsNode = SpinalGraphService.createNode({ timeSeriesId: timeSeries.id.get() }, timeSeries);
    await SpinalGraphService.addChild(id, tsNode, SpinalTimeSeries.relationName, SPINAL_RELATION_PTR_LST_TYPE);
    const service = new SpinalServiceTimeseries();
    const got = await service.getOrCreateTimeSeries(id);
    assert.strictEqual(got.maxDay.get(), 365);
    assert.strictEqual((await getAttribute(node, MAX_DAY)).value.get(), '365');
  });
});
