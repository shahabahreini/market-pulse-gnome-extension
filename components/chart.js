/* Market Pulse — chart drawing area
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import St from 'gi://St';
import GObject from 'gi://GObject';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Cairo from 'cairo';
import { Formatter } from '../helpers/formatter.js';

const SERIES_COLORS = [
    [0.38, 0.72, 0.56], // green
    [0.40, 0.65, 0.85], // blue
    [0.88, 0.64, 0.38], // amber
    [0.72, 0.58, 0.85]  // lavender
];

const SERIES_COLORS_CB = [
    [0.38, 0.64, 0.88], // blue
    [0.88, 0.62, 0.35], // amber
    [0.60, 0.65, 0.70]  // grey
];

const DOWN_COLOR = [0.88, 0.48, 0.48];     // red
const DOWN_COLOR_CB = [0.88, 0.62, 0.35];  // amber

const ANIMATION_MS = 320;

export const ChartCanvas = GObject.registerClass(
class ChartCanvas extends St.DrawingArea {
    _init(width = 320, height = 160, isColorblind = false) {
        super._init({
            width: width,
            height: height,
            style_class: 'market-pulse-chart-canvas',
            x_expand: true,
            y_expand: false
        });

        this._series = [];       // [{ label, points: [{time, price}], color }]
        this._currency = 'USD';
        this._isColorblind = isColorblind;
        this._comparisonMode = false;
        this._overlays = {};
        this._progress = 1;      // 0→1 reveal used for the ease-out transition
        this._timeline = null;

        this.connect('repaint', this._onRepaint.bind(this));
        this.connect('destroy', () => this._stopAnimation());
    }

    /**
     * Single-series price chart. `overlays` may carry `twap` and `prevClose`,
     * drawn as reference lines; pass them only for the intraday range.
     */
    setData(points, currency = 'USD', label = '', overlays = {}, animate = true) {
        this._comparisonMode = false;
        this._currency = currency;
        this._overlays = overlays ?? {};
        this._series = [{ label, points: Array.isArray(points) ? points : [] }];
        this._show(animate);
    }

    /** Comparison overlay: each entry is { label, points }. */
    setComparisonData(seriesList, currency = 'USD', animate = true) {
        this._comparisonMode = true;
        this._currency = currency;
        this._overlays = {};
        this._series = (seriesList || [])
            .filter(s => Array.isArray(s.points) && s.points.length > 1)
            .slice(0, 4);
        this._show(animate);
    }

    _show(animate) {
        if (animate) {
            this._animateIn();
        } else {
            this._stopAnimation();
            this._progress = 1;
            this.queue_repaint();
        }
    }

    clear() {
        this._stopAnimation();
        this._series = [];
        this.queue_repaint();
    }

    _animateIn() {
        this._stopAnimation();
        if (!this.is_visible()) {
            this._progress = 1;
            return;
        }

        this._progress = 0;

        // Driven by the actor's frame clock, stopping cleanly with the actor
        this._timeline = new Clutter.Timeline({
            actor: this,
            duration: ANIMATION_MS,
            progress_mode: Clutter.AnimationMode.EASE_OUT_CUBIC
        });
        this._timeline.connect('new-frame', () => {
            this._progress = this._timeline.get_progress();
            this.queue_repaint();
        });
        this._timeline.connect('completed', () => {
            this._progress = 1;
            this._stopAnimation();
            this.queue_repaint();
        });
        this._timeline.start();
    }

    _stopAnimation() {
        if (this._timeline) {
            this._timeline.stop();
            this._timeline = null;
        }
    }

    _palette() {
        return this._isColorblind ? SERIES_COLORS_CB : SERIES_COLORS;
    }

    _onRepaint(area) {
        if (!area.is_visible()) return;

        const cr = area.get_context();
        try {
            this._draw(cr, area);
        } finally {
            cr.$dispose();
        }
    }

    _fg() {
        const c = this.get_theme_node().get_foreground_color();
        return [c.red / 255, c.green / 255, c.blue / 255];
    }

    _draw(cr, area) {
        const [width, height] = area.get_surface_size();

        cr.save();
        cr.setOperator(0); // CLEAR
        cr.paint();
        cr.restore();

        const drawable = this._series.filter(s => s.points.length >= 2);
        if (drawable.length === 0) {
            this._drawPlaceholder(cr, width, height);
            return;
        }

        const fg = this._fg();
        const padLeft = 6;
        const padRight = 6;
        const padTop = 18;
        const padBottom = 18;
        const chartW = width - padLeft - padRight;
        const chartH = height - padTop - padBottom;

        const valuesFor = (series) => this._comparisonMode
            ? series.points.map(p => ((p.price - series.points[0].price) / series.points[0].price) * 100)
            : series.points.map(p => p.price);

        const overlayValues = this._comparisonMode
            ? []
            : [this._overlays.twap, this._overlays.prevClose].filter(Number.isFinite);
        const allValues = drawable.flatMap(valuesFor);
        const minVal = Math.min(...allValues, ...overlayValues);
        const maxVal = Math.max(...allValues, ...overlayValues);
        const range = maxVal - minVal || 1;

        // Position by timestamp so feed gaps and overnight breaks keep their width.
        const allTimes = drawable.flatMap(s => s.points.map(p => p.time));
        const tMin = Math.min(...allTimes);
        const tSpan = Math.max(...allTimes) - tMin || 1;
        const xOf = t => padLeft + ((t - tMin) / tSpan) * chartW;
        const yOf = v => padTop + chartH - ((v - minVal) / range) * chartH;

        this._drawGrid(cr, padLeft, padTop, width - padRight, chartH, fg);

        const palette = this._palette();
        cr.setLineJoin(1); // ROUND
        cr.setLineCap(1);

        drawable.forEach((series, index) => {
            const values = valuesFor(series);
            const visibleCount = Math.max(2, Math.ceil(values.length * this._progress));

            let color;
            if (this._comparisonMode) {
                color = palette[index % palette.length];
            } else {
                const isUp = values[values.length - 1] >= values[0];
                color = isUp ? palette[0] : (this._isColorblind ? DOWN_COLOR_CB : DOWN_COLOR);
            }

            cr.newPath();
            for (let i = 0; i < visibleCount; i++) {
                const x = xOf(series.points[i].time);
                const y = yOf(values[i]);
                if (i === 0) cr.moveTo(x, y);
                else cr.lineTo(x, y);
            }

            cr.setSourceRGBA(color[0], color[1], color[2], 0.95);
            cr.setLineWidth(this._comparisonMode ? 1.6 : 2.0);
            cr.strokePreserve();

            if (!this._comparisonMode) {
                const lastX = xOf(series.points[visibleCount - 1].time);
                cr.lineTo(lastX, padTop + chartH);
                cr.lineTo(xOf(series.points[0].time), padTop + chartH);
                cr.closePath();

                try {
                    const pat = new Cairo.LinearGradient(0, padTop, 0, padTop + chartH);
                    pat.addColorStopRGBA(0, color[0], color[1], color[2], 0.20);
                    pat.addColorStopRGBA(1, color[0], color[1], color[2], 0.01);
                    cr.setSource(pat);
                } catch {
                    cr.setSourceRGBA(color[0], color[1], color[2], 0.10);
                }
                cr.fill();
            } else {
                cr.newPath();
            }
        });

        if (!this._comparisonMode)
            this._drawOverlays(cr, yOf, padLeft, width - padRight, fg);

        this._drawTimeAxis(cr, tMin, tSpan, padLeft, width - padRight, height - 4, fg);

        if (this._comparisonMode) {
            this._drawComparisonLegend(cr, drawable, padLeft, 12);
            const fmt = v => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
            this._drawRightLabel(cr, `${fmt(minVal)} … ${fmt(maxVal)}`, width - padRight, 12, fg);
        } else {
            const pts = drawable[0].points;
            const hi = Formatter.formatCurrency(Math.max(...pts.map(p => p.high ?? p.price)), this._currency);
            const lo = Formatter.formatCurrency(Math.min(...pts.map(p => p.low ?? p.price)), this._currency);
            this._drawRightLabel(cr, `H ${hi}  ·  L ${lo}`, width - padRight, 12, fg);
        }
    }

    _drawOverlays(cr, yOf, x0, x1, fg) {
        const { twap, prevClose } = this._overlays;

        if (Number.isFinite(prevClose)) {
            cr.setSourceRGBA(...fg, 0.30);
            cr.setLineWidth(1);
            cr.setDash([1, 3], 0);
            cr.moveTo(x0, yOf(prevClose));
            cr.lineTo(x1, yOf(prevClose));
            cr.stroke();
        }

        if (Number.isFinite(twap)) {
            const y = yOf(twap);
            cr.setSourceRGBA(...fg, 0.75);
            cr.setLineWidth(1.2);
            cr.setDash([4, 3], 0);
            cr.moveTo(x0, y);
            cr.lineTo(x1, y);
            cr.stroke();
            cr.setDash([], 0);

            cr.setFontSize(8);
            cr.moveTo(x0 + 2, y - 3);
            cr.showText('TWAP');
            cr.newPath();
        }
        cr.setDash([], 0);
    }

    _drawTimeAxis(cr, tMin, tSpan, x0, x1, y, fg) {
        // GLib rather than Date so labels follow the same zone as the top-bar clock.
        const day = 86400000;
        let fmt;
        if (tSpan <= 2 * day)
            fmt = '%H:%M';
        else if (tSpan <= 400 * day)
            fmt = '%b %e';
        else
            fmt = '%b %Y';

        cr.setFontSize(9);
        cr.setSourceRGBA(...fg, 0.5);
        [0, 0.5, 1].forEach(f => {
            const secs = Math.round((tMin + tSpan * f) / 1000);
            const text = GLib.DateTime.new_from_unix_local(secs)?.format(fmt)?.trim() ?? '';
            const w = cr.textExtents(text).width;
            cr.moveTo(x0 + (x1 - x0) * f - w * f, y);
            cr.showText(text);
        });
        cr.newPath();
    }

    _drawRightLabel(cr, text, xRight, y, fg) {
        cr.setFontSize(9);
        cr.setSourceRGBA(...fg, 0.65);
        const w = cr.textExtents(text).width;
        cr.moveTo(xRight - w, y);
        cr.showText(text);
        cr.newPath();
    }

    _drawPlaceholder(cr, width, height) {
        cr.setSourceRGBA(0.4, 0.4, 0.45, 0.15);
        cr.setLineWidth(1);
        cr.setLineJoin(1);
        cr.setLineCap(1);
        cr.rectangle(12, 12, width - 24, height - 24);
        cr.stroke();

        cr.setSourceRGBA(0.7, 0.7, 0.75, 0.5);
        cr.setFontSize(10);
        cr.moveTo(width / 2 - 36, height / 2);
        cr.showText('No chart data');
        cr.newPath();
    }

    _drawGrid(cr, x0, y0, x1, chartH, fg) {
        cr.setSourceRGBA(...fg, 0.07);
        cr.setLineWidth(1);
        for (let i = 0; i <= 2; i++) {
            const y = y0 + (chartH / 2) * i;
            cr.moveTo(x0, y);
            cr.lineTo(x1, y);
            cr.stroke();
        }
    }

    _drawComparisonLegend(cr, drawable, padLeft, y) {
        const palette = this._palette();
        let x = padLeft;

        cr.setFontSize(9);
        drawable.forEach((series, index) => {
            const color = palette[index % palette.length];
            cr.setSourceRGBA(color[0], color[1], color[2], 0.95);
            cr.rectangle(x, y - 6, 6, 6);
            cr.fill();

            cr.moveTo(x + 9, y);
            cr.showText(series.label || '');
            cr.newPath();

            x += 9 + (series.label || '').length * 5.5 + 10;
        });
    }
});
