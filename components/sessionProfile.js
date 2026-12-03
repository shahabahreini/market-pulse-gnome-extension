/* Market Pulse — today's time-at-price strip with TWAP, POC and value area
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import St from 'gi://St';
import GObject from 'gi://GObject';
import Clutter from 'gi://Clutter';
import { Formatter } from '../helpers/formatter.js';

const UP = [0.38, 0.72, 0.56];
const DOWN = [0.88, 0.48, 0.48];
const UP_CB = [0.38, 0.64, 0.88];
const DOWN_CB = [0.88, 0.62, 0.35];
const POC_COLOR = [0.95, 0.77, 0.30];
const VA_COLOR = [0.45, 0.72, 0.95];

const ProfileStrip = GObject.registerClass(
class ProfileStrip extends St.DrawingArea {
    _init() {
        super._init({
            height: 62,
            style_class: 'market-pulse-session-strip',
            x_expand: true
        });
        this._summary = null;
        this._currency = 'USD';
        this._colorblind = false;
        this.connect('repaint', area => {
            const cr = area.get_context();
            try {
                this._draw(cr, area);
            } finally {
                cr.$dispose();
            }
        });
    }

    setSummary(summary, currency, colorblind) {
        this._summary = summary;
        this._currency = currency;
        this._colorblind = colorblind;
        this.queue_repaint();
    }

    _fg() {
        const c = this.get_theme_node().get_foreground_color();
        return [c.red / 255, c.green / 255, c.blue / 255];
    }

    _draw(cr, area) {
        const [width] = area.get_surface_size();
        const s = this._summary;
        if (!s) return;

        const fg = this._fg();
        const padX = 4;
        const top = 4;
        const base = 38;
        const w = width - padX * 2;
        const span = s.high - s.low;
        const xOf = p => padX + (span > 0 ? ((p - s.low) / span) * w : w / 2);

        const isUp = s.last >= s.open;
        const color = isUp ? (this._colorblind ? UP_CB : UP) : (this._colorblind ? DOWN_CB : DOWN);

        // Value area band behind the histogram.
        cr.setSourceRGBA(...VA_COLOR, 0.12);
        cr.rectangle(xOf(s.vaLow), top, xOf(s.vaHigh) - xOf(s.vaLow), base - top);
        cr.fill();

        // Time-at-price histogram, one column per bin.
        const { density } = s.profile;
        const binW = w / density.length;
        density.forEach((d, i) => {
            if (d <= 0) return;
            const h = Math.max(2, d * (base - top - 2));
            cr.setSourceRGBA(...color, 0.25 + d * 0.55);
            cr.rectangle(padX + i * binW + 0.5, base - h, binW - 1, h);
            cr.fill();
        });

        cr.setSourceRGBA(...fg, 0.25);
        cr.setLineWidth(1);
        cr.moveTo(padX, base + 0.5);
        cr.lineTo(width - padX, base + 0.5);
        cr.stroke();

        cr.setSourceRGBA(...POC_COLOR, 0.95);
        cr.setLineWidth(2);
        cr.moveTo(xOf(s.poc), top);
        cr.lineTo(xOf(s.poc), base);
        cr.stroke();

        cr.setSourceRGBA(...fg, 0.9);
        cr.setLineWidth(1.2);
        cr.setDash([3, 2], 0);
        cr.moveTo(xOf(s.twap), top);
        cr.lineTo(xOf(s.twap), base);
        cr.stroke();
        cr.setDash([], 0);

        // Last price as a small marker under the baseline.
        const lx = xOf(s.last);
        cr.setSourceRGBA(...color, 1);
        cr.moveTo(lx, base + 2);
        cr.lineTo(lx - 4, base + 8);
        cr.lineTo(lx + 4, base + 8);
        cr.closePath();
        cr.fill();

        cr.setFontSize(9);
        cr.setSourceRGBA(...fg, 0.6);
        const lowText = Formatter.formatCurrency(s.low, this._currency);
        const highText = Formatter.formatCurrency(s.high, this._currency);
        cr.moveTo(padX, base + 20);
        cr.showText(lowText);
        const ext = cr.textExtents(highText);
        cr.moveTo(width - padX - ext.width, base + 20);
        cr.showText(highText);
        cr.newPath();
    }
});

export const SessionProfile = GObject.registerClass(
class SessionProfile extends St.BoxLayout {
    _init() {
        super._init({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'market-pulse-session',
            x_expand: true
        });

        const head = new St.BoxLayout({ style_class: 'market-pulse-section-head' });
        head.add_child(new St.Label({
            text: 'Today',
            style_class: 'market-pulse-section-title',
            x_expand: true
        }));
        this._progressLabel = new St.Label({ text: '', style_class: 'market-pulse-section-meta' });
        head.add_child(this._progressLabel);
        this.add_child(head);

        this._emptyLabel = new St.Label({
            text: 'Session profile starts at the open',
            style_class: 'market-pulse-section-meta'
        });
        this.add_child(this._emptyLabel);

        this._strip = new ProfileStrip();
        this.add_child(this._strip);

        this._legend = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'market-pulse-stats-grid'
        });
        this._values = {};
        const rows = [
            [['twap', 'TWAP'], ['vs', 'Last vs TWAP']],
            [['poc', 'POC'], ['va', 'Value area']]
        ];
        for (const row of rows) {
            const rowBox = new St.BoxLayout({ style_class: 'market-pulse-stats-row' });
            for (const [key, name] of row) {
                const cell = new St.BoxLayout({
                    style_class: `market-pulse-stat-cell market-pulse-session-${key}`,
                    x_expand: true
                });
                cell.add_child(new St.Label({
                    text: name,
                    style_class: 'market-pulse-stat-label',
                    x_expand: true
                }));
                this._values[key] = new St.Label({ text: '', style_class: 'market-pulse-stat-value' });
                cell.add_child(this._values[key]);
                rowBox.add_child(cell);
            }
            this._legend.add_child(rowBox);
        }
        this.add_child(this._legend);

        this.setSummary(null);
    }

    setSummary(summary, currency = 'USD', colorblind = false) {
        const has = !!summary;
        this._strip.visible = has;
        this._legend.visible = has;
        this._emptyLabel.visible = !has;
        this._progressLabel.text = has && summary.sessionProgress !== null
            ? `${Math.round(summary.sessionProgress * 100)}% of session`
            : '';
        if (!has) return;

        const fmt = v => Formatter.formatCurrency(v, currency);
        this._values.twap.text = fmt(summary.twap);
        this._values.poc.text = fmt(summary.poc);
        this._values.va.text = `${fmt(summary.vaLow)}–${fmt(summary.vaHigh)}`;

        const vs = this._values.vs;
        vs.text = Formatter.formatPercent(summary.distTwapPct);
        for (const c of ['chip-green', 'chip-red', 'chip-blue', 'chip-orange'])
            vs.remove_style_class_name(c);
        const up = summary.distTwapPct >= 0;
        vs.add_style_class_name(up
            ? (colorblind ? 'chip-blue' : 'chip-green')
            : (colorblind ? 'chip-orange' : 'chip-red'));

        this._strip.setSummary(summary, currency, colorblind);
    }
});
