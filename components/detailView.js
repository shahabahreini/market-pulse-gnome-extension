/* Market Pulse — symbol detail card
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import St from 'gi://St';
import GObject from 'gi://GObject';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import { ChartCanvas } from './chart.js';
import { SessionProfile } from './sessionProfile.js';
import { Formatter } from '../helpers/formatter.js';
import { copyToClipboard } from '../helpers/clipboardShell.js';
import { MarketHours } from '../helpers/marketHours.js';
import { summarize } from '../helpers/tdc.js';

const TIMEFRAMES = [
    { label: '1D', range: '1d', interval: '5m' },
    { label: '1M', range: '1mo', interval: '1d' },
    { label: '6M', range: '6mo', interval: '1wk' },
    { label: '1Y', range: '1y', interval: '1wk' },
    { label: '5Y', range: '5y', interval: '1mo' }
];

const CHANGE_CLASSES = ['chip-green', 'chip-red', 'chip-blue', 'chip-orange'];

// Where the last price sits inside the day's low–high range.
const DayRangeBar = GObject.registerClass(
class DayRangeBar extends St.DrawingArea {
    _init() {
        super._init({ height: 6, style_class: 'market-pulse-range-bar', x_expand: true });
        this._pos = null;
        this.connect('repaint', area => {
            const cr = area.get_context();
            try {
                const [w, h] = area.get_surface_size();
                const c = this.get_theme_node().get_foreground_color();
                const fg = [c.red / 255, c.green / 255, c.blue / 255];
                const r = h / 2;

                cr.setSourceRGBA(...fg, 0.15);
                cr.arc(r, r, r, Math.PI / 2, Math.PI * 1.5);
                cr.arc(w - r, r, r, -Math.PI / 2, Math.PI / 2);
                cr.closePath();
                cr.fill();

                if (this._pos !== null) {
                    const x = r + (w - 2 * r) * this._pos;
                    cr.setSourceRGBA(...fg, 0.9);
                    cr.arc(x, r, r, 0, Math.PI * 2);
                    cr.fill();
                }
            } finally {
                cr.$dispose();
            }
        });
    }

    setPosition(pos) {
        this._pos = Number.isFinite(pos) ? Math.min(1, Math.max(0, pos)) : null;
        this.queue_repaint();
    }
});

function statCell(label, value) {
    const cell = new St.BoxLayout({ style_class: 'market-pulse-stat-cell', x_expand: true });
    cell.add_child(new St.Label({ text: label, style_class: 'market-pulse-stat-label', x_expand: true }));
    const val = new St.Label({ text: value, style_class: 'market-pulse-stat-value' });
    val.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    cell.add_child(val);
    return cell;
}

function sectionHead(title) {
    const head = new St.BoxLayout({ style_class: 'market-pulse-section-head' });
    head.add_child(new St.Label({ text: title, style_class: 'market-pulse-section-title', x_expand: true }));
    return head;
}

export const DetailView = GObject.registerClass(
class DetailView extends St.BoxLayout {
    _init(providerRegistry, settingsHelper) {
        super._init({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'market-pulse-detail-view',
            x_expand: true,
            y_expand: false
        });

        this._registry = providerRegistry;
        this._settings = settingsHelper;
        this._currentSymbol = null;
        this._quote = null;
        this._range = '1d';
        this._interval = '5m';
        this._chartSerial = 0;
        this._profileSerial = 0;
        this._summary = null;
        this._comparisonSymbols = [];
        this._copyResetTimer = null;

        this._buildHeader();

        this._noticeLabel = new St.Label({ text: '', style_class: 'market-pulse-detail-notice' });
        this._noticeLabel.clutter_text.line_wrap = true;
        this._noticeLabel.hide();
        this.add_child(this._noticeLabel);

        this._chart = new ChartCanvas(320, 150, settingsHelper?.get('colorblind-mode'));
        this.add_child(this._chart);

        this._buildRangeBar();

        this._session = new SessionProfile();
        this._session.hide();
        this.add_child(this._session);

        this._statsBox = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'market-pulse-stats-section'
        });
        this._statsBox.add_child(sectionHead('Key stats'));
        this._dayRangeRow = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'market-pulse-day-range'
        });
        const dayRangeText = new St.BoxLayout();
        dayRangeText.add_child(new St.Label({ text: 'Day range', style_class: 'market-pulse-stat-label', x_expand: true }));
        this._dayRangeValue = new St.Label({ text: '', style_class: 'market-pulse-stat-value' });
        dayRangeText.add_child(this._dayRangeValue);
        this._dayRangeRow.add_child(dayRangeText);
        this._dayRangeBar = new DayRangeBar();
        this._dayRangeRow.add_child(this._dayRangeBar);
        this._statsBox.add_child(this._dayRangeRow);
        this._statsGrid = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'market-pulse-stats-grid'
        });
        this._statsBox.add_child(this._statsGrid);
        this.add_child(this._statsBox);

        this.connect('destroy', () => {
            this._chartSerial++;   // invalidate in-flight fetches
            this._profileSerial++;
            if (this._copyResetTimer) {
                GLib.Source.remove(this._copyResetTimer);
                this._copyResetTimer = null;
            }
            this._currentSymbol = null;
            this._quote = null;
            this._onPopOut = null;
        });
    }

    _buildHeader() {
        const top = new St.BoxLayout({ style_class: 'market-pulse-detail-header' });

        const titles = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER
        });
        this._titleLabel = new St.Label({ text: '', style_class: 'market-pulse-detail-title' });
        this._titleLabel.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this._subtitleLabel = new St.Label({ text: '', style_class: 'market-pulse-detail-subtitle' });
        this._subtitleLabel.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        titles.add_child(this._titleLabel);
        titles.add_child(this._subtitleLabel);
        top.add_child(titles);

        this._popOutBtn = this._iconButton('view-restore-symbolic', 'Open as desktop widget');
        this._popOutBtn.connect('clicked', () => {
            if (this._currentSymbol) this._onPopOut?.(this._currentSymbol);
        });
        this._copyBtn = this._iconButton('edit-copy-symbolic', 'Copy quote to clipboard');
        this._copyIcon = this._copyBtn.child;
        this._copyBtn.connect('clicked', () => this._copyQuote());
        top.add_child(this._popOutBtn);
        top.add_child(this._copyBtn);
        this.add_child(top);

        const priceRow = new St.BoxLayout({ style_class: 'market-pulse-detail-price-row' });
        this._priceLabel = new St.Label({
            text: '',
            style_class: 'market-pulse-detail-price',
            y_align: Clutter.ActorAlign.CENTER
        });
        this._changeLabel = new St.Label({
            text: '',
            style_class: 'market-pulse-pct-chip',
            y_align: Clutter.ActorAlign.CENTER
        });
        this._marketStatusBadge = new St.Label({
            text: '',
            style_class: 'market-pulse-status-badge',
            x_expand: true,
            x_align: Clutter.ActorAlign.END,
            y_align: Clutter.ActorAlign.CENTER
        });
        priceRow.add_child(this._priceLabel);
        priceRow.add_child(this._changeLabel);
        priceRow.add_child(this._marketStatusBadge);
        this.add_child(priceRow);
    }

    _iconButton(iconName, accessibleName) {
        return new St.Button({
            child: new St.Icon({ icon_name: iconName, style_class: 'popup-menu-icon' }),
            style_class: 'button market-pulse-icon-btn',
            accessible_name: accessibleName,
            track_hover: true,
            reactive: true,
            can_focus: true,
            y_align: Clutter.ActorAlign.START
        });
    }

    _buildRangeBar() {
        const row = new St.BoxLayout({ style_class: 'market-pulse-range-row' });

        this._tfBox = new St.BoxLayout({ style_class: 'market-pulse-segmented' });
        this._tfButtons = new Map();
        for (const tf of TIMEFRAMES) {
            const btn = new St.Button({
                label: tf.label,
                style_class: 'market-pulse-segment',
                accessible_name: `Show ${tf.label} chart`,
                track_hover: true,
                reactive: true,
                can_focus: true
            });
            btn.connect('clicked', () => {
                this._range = tf.range;
                this._interval = tf.interval;
                this._syncTimeframeButtons();
                this.loadChartData();
            });
            this._tfBox.add_child(btn);
            this._tfButtons.set(tf.range, btn);
        }
        row.add_child(this._tfBox);

        // Overlays other portfolio symbols as percent-change series.
        this._compareBtn = new St.Button({
            label: 'Compare',
            style_class: 'button market-pulse-tf-btn market-pulse-compare-btn',
            accessible_name: 'Toggle comparison overlay',
            toggle_mode: true,
            track_hover: true,
            reactive: true,
            can_focus: true,
            x_expand: true,
            x_align: Clutter.ActorAlign.END
        });
        this._compareBtn.connect('clicked', () => this._toggleComparison());
        row.add_child(this._compareBtn);

        this.add_child(row);
    }

    setPopOutHandler(handler) {
        this._onPopOut = handler;
    }

    /** Reflects whether the desktop widget is currently open. */
    setWidgetOpen(isOpen) {
        if (!this._popOutBtn) return;
        this._popOutBtn.accessible_name = isOpen
            ? 'Close desktop widget'
            : 'Open as desktop widget';
        if (isOpen) this._popOutBtn.add_style_class_name('selected');
        else this._popOutBtn.remove_style_class_name('selected');
    }

    _syncTimeframeButtons() {
        for (const [range, btn] of this._tfButtons) {
            if (range === this._range) btn.add_style_class_name('selected');
            else btn.remove_style_class_name('selected');
        }
    }

    _copyQuote() {
        if (!this._quote || !this._currentSymbol) return;
        const text = `${this._currentSymbol.displayLabel} (${this._quote.symbol}): ` +
            `${Formatter.formatCurrency(this._quote.price, this._quote.currency)} ` +
            `(${Formatter.formatPercent(this._quote.changePercent)})`;
        copyToClipboard(text);

        // Brief checkmark so the copy is visibly confirmed.
        this._copyIcon.icon_name = 'object-select-symbolic';
        if (this._copyResetTimer) GLib.Source.remove(this._copyResetTimer);
        this._copyResetTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1200, () => {
            if (this._copyIcon) this._copyIcon.icon_name = 'edit-copy-symbolic';
            this._copyResetTimer = null;
            return GLib.SOURCE_REMOVE;
        });
    }

    get currentSymbol() {
        return this._currentSymbol?.symbol ?? null;
    }

    /** Opens the card on a symbol, resetting comparison. */
    setQuoteData(symbolObj, quote) {
        this._currentSymbol = symbolObj;
        this._comparisonSymbols = [];
        this._compareBtn.checked = false;
        this._compareBtn.remove_style_class_name('selected');
        this._summary = null;
        this._session.hide();
        this._syncTimeframeButtons();
        this._applyQuote(quote);
        this._refreshData(true);
    }

    /** Poll update for the symbol already shown; keeps range and comparison. */
    updateQuote(quote) {
        if (!this._currentSymbol || !quote) return;
        this._applyQuote(quote);
        this._refreshData(false);
    }

    _applyQuote(quote) {
        const symbolObj = this._currentSymbol;
        this._quote = quote;

        if (!quote) {
            this._titleLabel.set_text(symbolObj?.displayLabel || 'Loading…');
            this._subtitleLabel.set_text(symbolObj?.symbol ?? '');
            this._priceLabel.set_text('');
            this._changeLabel.hide();
            this._marketStatusBadge.set_text('');
            this._showNotice('Waiting for the first quote…');
            this._statsBox.hide();
            this._chart.clear();
            return;
        }

        this._titleLabel.set_text(symbolObj.displayLabel || quote.symbol);
        const sub = [quote.symbol, quote.exchangeName].filter(Boolean);
        if (sub[0] === symbolObj.displayLabel) sub.shift();
        this._subtitleLabel.set_text(sub.join(' · '));

        const masked = this._settings?.get('hide-private-values');
        const colorblind = this._settings?.get('colorblind-mode');
        this._priceLabel.set_text(masked ? '••••••' : Formatter.formatCurrency(quote.price, quote.currency));
        this._changeLabel.set_text(masked ? '••••' : `${Formatter.formatChangeAbs(quote.change, quote.currency)}  ${Formatter.formatPercent(quote.changePercent)}`);
        for (const c of CHANGE_CLASSES) this._changeLabel.remove_style_class_name(c);
        const up = quote.change >= 0;
        this._changeLabel.add_style_class_name(up
            ? (colorblind ? 'chip-blue' : 'chip-green')
            : (colorblind ? 'chip-orange' : 'chip-red'));
        this._changeLabel.show();

        this._marketStatusBadge.set_text(MarketHours.getMarketStatus(symbolObj, quote.marketState).label);

        if (quote.error) {
            this._showNotice(`${quote.error} — showing last known values from ${Formatter.formatTime(quote.timestamp)}`);
        } else if (quote.isStale?.()) {
            this._showNotice(`Cached quote from ${Formatter.formatTime(quote.timestamp)}`);
        } else if (quote.providerUsed && quote.providerUsed !== (symbolObj.provider || 'yahoo')) {
            this._showNotice(`Served by ${quote.providerUsed} (failover)`);
        } else {
            this._noticeLabel.hide();
        }

        this._renderStats(quote);
    }

    _showNotice(text) {
        this._noticeLabel.set_text(text);
        this._noticeLabel.show();
    }

    _renderStats(quote) {
        const cur = quote.currency;
        this._statsBox.show();

        if (Number.isFinite(quote.low) && Number.isFinite(quote.high)) {
            this._dayRangeValue.set_text(`${Formatter.formatCurrency(quote.low, cur)} – ${Formatter.formatCurrency(quote.high, cur)}`);
            const span = quote.high - quote.low;
            this._dayRangeBar.setPosition(span > 0 ? (quote.price - quote.low) / span : 0.5);
            this._dayRangeRow.show();
        } else {
            this._dayRangeRow.hide();
        }

        const has = v => v !== null && v !== undefined && v !== '' && !Number.isNaN(v);
        const stats = [
            ['Open', quote.open, v => Formatter.formatCurrency(v, cur)],
            ['Prev close', quote.previousClose, v => Formatter.formatCurrency(v, cur)],
            ['Volume', quote.volume, v => Formatter.formatNumber(v)],
            ['Market cap', quote.marketCap, v => Formatter.formatNumber(v)],
            ['P/E', quote.peRatio, v => v.toFixed(2)],
            ['Div yield', quote.dividendYield, v => `${v.toFixed(2)}%`],
            ['Earnings', quote.earningsDate, v => Formatter.formatDate(v)],
            ['Exchange', quote.exchangeName, v => v]
        ].filter(([, v]) => has(v));

        this._statsGrid.destroy_all_children();
        for (let i = 0; i < stats.length; i += 2) {
            const row = new St.BoxLayout({ style_class: 'market-pulse-stats-row' });
            for (const [label, v, fmt] of stats.slice(i, i + 2))
                row.add_child(statCell(label, fmt(v)));
            if (i + 1 >= stats.length)
                row.add_child(new St.Widget({ x_expand: true }));
            this._statsGrid.add_child(row);
        }
    }

    _toggleComparison() {
        if (this._comparisonSymbols.length > 0) {
            this._comparisonSymbols = [];
            this._compareBtn.remove_style_class_name('selected');
        } else {
            // Up to two peers from the active portfolio
            const portfolio = this._settings?.getActivePortfolio();
            this._comparisonSymbols = (portfolio?.symbols ?? [])
                .filter(s => s.symbol !== this._currentSymbol?.symbol)
                .slice(0, 2);
            this._compareBtn.add_style_class_name('selected');
        }
        this._compareBtn.checked = this._comparisonSymbols.length > 0;
        this.loadChartData();
    }

    _providerFor(symbolObj) {
        return this._registry.getProvider(symbolObj.provider || 'yahoo') || this._registry.getProvider('yahoo');
    }

    _isIntradaySingle() {
        return this._range === '1d' && this._comparisonSymbols.length === 0;
    }

    // The 1D chart and the session profile share one intraday request.
    _refreshData(animate) {
        this.loadSessionProfile(animate);
        if (!this._isIntradaySingle()) this.loadChartData(animate);
    }

    async loadSessionProfile(animate = true) {
        const symObj = this._currentSymbol;
        if (!symObj) return;
        const serial = ++this._profileSerial;

        let intraday = null;
        try {
            intraday = await this._providerFor(symObj).fetchIntraday?.(symObj.symbol) ?? null;
        } catch (e) {
            console.warn(`[market-pulse] Intraday fetch failed for ${symObj.symbol}: ${e.message}`);
        }
        if (serial !== this._profileSerial || !this._session) return;

        if (!intraday) {
            this._summary = null;
            this._session.hide();
            if (this._isIntradaySingle()) this.loadChartData(animate);
            return;
        }

        this._summary = summarize(intraday);
        this._session.setSummary(this._summary, this._quote?.currency || 'USD', this._settings?.get('colorblind-mode'));
        this._session.show();

        if (this._isIntradaySingle()) {
            this._chartSerial++;
            if (intraday.bars.length > 1)
                this._chart.setData(intraday.bars, this._quote?.currency || 'USD', symObj.symbol, this._overlays(), animate);
            else
                this._chart.clear();
        }
    }

    _overlays() {
        return {
            twap: this._summary?.twap,
            prevClose: this._quote?.previousClose
        };
    }

    async loadChartData(animate = true) {
        if (!this._currentSymbol) return;

        const serial = ++this._chartSerial;

        try {
            const targets = [this._currentSymbol, ...this._comparisonSymbols];
            const series = [];

            for (const symObj of targets) {
                const provider = this._providerFor(symObj);
                if (!provider?.fetchChartData) continue;

                const points = await provider.fetchChartData(symObj.symbol, this._range, this._interval);
                if (serial !== this._chartSerial) return;
                if (points.length > 1) {
                    series.push({ label: symObj.symbol, points });
                }
            }

            if (serial !== this._chartSerial || !this._chart) return;

            if (series.length === 0) {
                this._chart.clear();
            } else if (this._comparisonSymbols.length > 0) {
                this._chart.setComparisonData(series, this._quote?.currency || 'USD', animate);
            } else {
                const overlays = this._range === '1d' ? this._overlays() : {};
                this._chart.setData(series[0].points, this._quote?.currency || 'USD', series[0].label, overlays, animate);
            }
        } catch (e) {
            console.warn(`[market-pulse] Error loading chart for ${this._currentSymbol.symbol}: ${e.message}`);
            if (serial === this._chartSerial) this._chart?.clear();
        }
    }
});
