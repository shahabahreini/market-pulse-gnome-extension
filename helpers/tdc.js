/* Market Pulse — intraday session profile (TWAP, time-at-price, POC, value area)
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Port of the time-density candle from tdc-charts, with one change: each bar
 * is weighted by how long it actually covers instead of counting once, so a
 * gap in the feed or the still-forming last bar does not skew the profile.
 */

const DAY_MS = 86400000;

function typicalPrice(bar) {
    const { high, low, close } = bar;
    if ([high, low, close].every(Number.isFinite)) return (high + low + close) / 3;
    return Number.isFinite(close) ? close : null;
}

/** Bars inside the regular session, or the current UTC day when there is none. */
export function sessionBars(bars, session, now) {
    let start, end;
    if (session?.start && session?.end) {
        start = session.start;
        end = session.end;
    } else {
        start = Math.floor(now / DAY_MS) * DAY_MS;
        end = start + DAY_MS;
    }
    return bars.filter(b => b.time >= start && b.time < end && typicalPrice(b) !== null);
}

/** Milliseconds each bar stands for, capped at one interval. */
export function barWeights(bars, intervalMs, now) {
    return bars.map((bar, i) => {
        const next = i + 1 < bars.length ? bars[i + 1].time : now;
        return Math.max(0, Math.min(next - bar.time, intervalMs));
    });
}

export function computeTwap(bars, weights) {
    let sum = 0;
    let total = 0;
    bars.forEach((bar, i) => {
        sum += typicalPrice(bar) * weights[i];
        total += weights[i];
    });
    return total > 0 ? sum / total : null;
}

export function computeProfile(bars, weights, low, high, nbins = 20) {
    const density = new Array(nbins).fill(0);
    const step = (high - low) / nbins;

    if (!(step > 0)) {
        density.fill(1);
        return { low, high, step: 0, density };
    }

    bars.forEach((bar, i) => {
        const p = Math.min(Math.max(typicalPrice(bar), low), high);
        const idx = Math.min(nbins - 1, Math.floor((p - low) / step));
        density[idx] += weights[i];
    });

    const peak = Math.max(...density);
    if (peak > 0) {
        for (let i = 0; i < nbins; i++) density[i] /= peak;
    }
    return { low, high, step, density };
}

function binCenter(profile, i) {
    return profile.low + profile.step * (i + 0.5);
}

/** Center of the heaviest bin; ties resolve to the midpoint of the tied bins. */
export function pointOfControl(profile) {
    const { density } = profile;
    if (profile.step === 0) return profile.low;

    const peak = Math.max(...density);
    const tied = [];
    density.forEach((d, i) => {
        if (d === peak) tied.push(i);
    });
    const mid = (tied[0] + tied[tied.length - 1]) / 2;
    return binCenter(profile, mid);
}

/**
 * Narrowest contiguous run of bins that contains the POC and holds at least
 * `share` of the mass. Ties go to the heavier run, then the more centred one.
 * Without the POC constraint a two-peak day can put the area beside the POC.
 */
export function valueArea(profile, poc, share = 0.68) {
    const { density } = profile;
    if (profile.step === 0) return { low: profile.low, high: profile.high };

    const total = density.reduce((a, b) => a + b, 0);
    const target = total * share;
    const pocBin = Math.min(density.length - 1, Math.max(0, Math.floor((poc - profile.low) / profile.step)));
    let best = null;

    for (let i = 0; i <= pocBin; i++) {
        let mass = 0;
        for (let j = i; j < density.length; j++) {
            mass += density[j];
            if (j < pocBin || mass < target) continue;

            const width = j - i;
            const center = (binCenter(profile, i) + binCenter(profile, j)) / 2;
            const dist = Math.abs(center - poc);
            if (!best ||
                width < best.width ||
                (width === best.width && mass > best.mass) ||
                (width === best.width && mass === best.mass && dist < best.dist))
                best = { i, j, width, mass, dist };
            break;
        }
    }

    return {
        low: profile.low + best.i * profile.step,
        high: profile.low + (best.j + 1) * profile.step
    };
}

/**
 * intraday: { bars: [{time, open, high, low, close}], session: {start, end}, intervalMs }
 * Returns null until the session has at least one usable bar.
 */
export function summarize(intraday, now = Date.now(), nbins = 20) {
    if (!intraday?.bars?.length) return null;

    const bars = sessionBars(intraday.bars, intraday.session, now);
    if (bars.length === 0) return null;

    const weights = barWeights(bars, intraday.intervalMs, now);
    const highs = bars.map(b => Number.isFinite(b.high) ? b.high : b.close);
    const lows = bars.map(b => Number.isFinite(b.low) ? b.low : b.close);
    const high = Math.max(...highs);
    const low = Math.min(...lows);

    const twap = computeTwap(bars, weights);
    const profile = computeProfile(bars, weights, low, high, nbins);
    const poc = pointOfControl(profile);
    const va = valueArea(profile, poc);

    const last = bars[bars.length - 1].close ?? typicalPrice(bars[bars.length - 1]);
    const first = bars[0];
    const open = Number.isFinite(first.open) ? first.open : first.close;

    let sessionProgress = null;
    const session = intraday.session;
    if (session?.start && session?.end && session.end > session.start)
        sessionProgress = Math.min(1, Math.max(0, (now - session.start) / (session.end - session.start)));

    return {
        open,
        high,
        low,
        last,
        twap,
        poc,
        vaLow: va.low,
        vaHigh: va.high,
        profile,
        distTwapPct: twap ? ((last - twap) / twap) * 100 : null,
        sessionProgress
    };
}
