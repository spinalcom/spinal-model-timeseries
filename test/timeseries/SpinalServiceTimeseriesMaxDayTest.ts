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
} from '../../src';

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
