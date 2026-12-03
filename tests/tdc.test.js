/* Market Pulse — tests for helpers/tdc.js (run with `node --test tests/`)
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    barWeights, computeTwap, computeProfile, pointOfControl, valueArea, summarize
} from '../helpers/tdc.js';

const MIN5 = 300000;
const T0 = Date.UTC(2026, 0, 5, 14, 30);

function bar(i, price, extra = {}) {
    return { time: T0 + i * MIN5, open: price, high: price, low: price, close: price, ...extra };
}

test('TWAP of evenly spaced bars is their mean', () => {
    const bars = [bar(0, 10), bar(1, 20), bar(2, 30)];
    const w = barWeights(bars, MIN5, T0 + 3 * MIN5);
    assert.equal(computeTwap(bars, w), 20);
});

test('a gap in the feed is capped at one interval', () => {
    const bars = [bar(0, 10), bar(6, 40)];
    const w = barWeights(bars, MIN5, T0 + 7 * MIN5);
    assert.deepEqual(w, [MIN5, MIN5]);
    assert.equal(computeTwap(bars, w), 25);
});

test('the forming last bar only counts the time elapsed so far', () => {
    const bars = [bar(0, 10), bar(1, 40)];
    const w = barWeights(bars, MIN5, T0 + MIN5 + MIN5 / 2);
    assert.deepEqual(w, [MIN5, MIN5 / 2]);
    assert.equal(computeTwap(bars, w), 20);
});

test('POC ties resolve to the midpoint of the tied bins', () => {
    const profile = { low: 0, high: 4, step: 1, density: [1, 0, 0, 1] };
    assert.equal(pointOfControl(profile), 2);
});

test('value area picks the heavier peak on a two-peak day', () => {
    const profile = { low: 0, high: 10, step: 1, density: [0.2, 1, 0.3, 0, 0, 0, 0, 0, 0.3, 0] };
    const poc = pointOfControl(profile);
    assert.equal(poc, 1.5);
    const va = valueArea(profile, poc);
    assert.deepEqual(va, { low: 1, high: 3 });
});

test('value area always contains the POC', () => {
    const profile = { low: 0, high: 10, step: 1, density: [0, 0, 0.6, 0.6, 0.6, 0.6, 0, 0, 0, 1] };
    const poc = pointOfControl(profile);
    const va = valueArea(profile, poc);
    assert.ok(poc >= va.low && poc <= va.high);
});

test('flat day fills every bin and keeps the area at the price', () => {
    const bars = [bar(0, 5), bar(1, 5)];
    const p = computeProfile(bars, [1, 1], 5, 5, 4);
    assert.deepEqual(p.density, [1, 1, 1, 1]);
    assert.equal(pointOfControl(p), 5);
});

test('summarize ignores bars outside the session', () => {
    const session = { start: T0, end: T0 + 78 * MIN5 };
    const bars = [bar(-2, 100), bar(0, 10), bar(1, 12), bar(2, 14)];
    const s = summarize({ bars, session, intervalMs: MIN5 }, T0 + 3 * MIN5);
    assert.equal(s.open, 10);
    assert.equal(s.low, 10);
    assert.equal(s.high, 14);
    assert.equal(s.twap, 12);
    assert.ok(s.poc >= s.vaLow && s.poc <= s.vaHigh);
    assert.ok(Math.abs(s.sessionProgress - 3 / 78) < 1e-9);
});

test('summarize returns null before the open', () => {
    const session = { start: T0, end: T0 + 78 * MIN5 };
    assert.equal(summarize({ bars: [bar(-1, 9)], session, intervalMs: MIN5 }, T0 - 1), null);
});
