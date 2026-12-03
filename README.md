<p align="center">
  <img src="icons/market-pulse-icon.svg" width="96" height="96" alt="Market Pulse icon">
</p>

<h1 align="center">Market Pulse</h1>

<p align="center">
  Stock and crypto quotes in the GNOME Shell top bar, with charts, a time-weighted session profile, price alerts and local portfolio P&amp;L.
</p>

<p align="center">
  <a href="https://extensions.gnome.org/search/?q=Market+Pulse"><img alt="GNOME Extensions" src="https://img.shields.io/badge/extensions.gnome.org-Market%20Pulse-4a86cf?logo=gnome&amp;logoColor=white"></a>
  <a href="https://github.com/shahabahreini/market-pulse-gnome-extension/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/shahabahreini/market-pulse-gnome-extension"></a>
  <a href="https://github.com/shahabahreini/market-pulse-gnome-extension/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/shahabahreini/market-pulse-gnome-extension/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="GNOME 46–50" src="https://img.shields.io/badge/GNOME-46%E2%80%9350-3d9970">
  <a href="LICENSE"><img alt="License: GPL-3.0-or-later" src="https://img.shields.io/badge/license-GPL--3.0--or--later-blue"></a>
</p>

<p align="center">
  <img src="docs/images/card-dark.png" width="350" alt="Expanded symbol card in the dark theme: price, intraday chart with TWAP line, range selector, today's time-at-price profile and key stats">
  &nbsp;
  <img src="docs/images/card-light.png" width="350" alt="The same card in the light theme">
</p>

Market Pulse is a GNOME Shell extension that puts a rotating stock and crypto ticker in the top bar. Click it to see your watchlist with sparklines, and expand any symbol for a chart, today's time-weighted average price (TWAP) and a time-at-price profile. It uses free data sources that need no API key or account, and your portfolio never leaves your computer.

## Contents

- [Features](#features)
- [Installation](#installation)
- [The session profile (TWAP, POC, value area)](#the-session-profile-twap-poc-value-area)
- [Data providers](#data-providers)
- [Settings reference](#settings-reference)
- [Privacy](#privacy)
- [FAQ](#faq)
- [Development](#development)
- [Architecture](#architecture)
- [License](#license)

## Features

<img src="docs/images/panel.png" width="720" alt="Top bar ticker showing S&amp;P 500 price and daily change">

**Top bar ticker**
- Rotates through your symbols. Hovering pauses it. Right-click pins one symbol, and middle-click refreshes.
- Shows price, % change, absolute change, or price + %. You can set this per symbol.
- Up and down moves are coloured, or blue/orange in colourblind mode.
- Can sit on the left, centre or right of the panel.

<img src="docs/images/menu-light.png" width="300" align="right" alt="Dropdown menu with four symbols, sparklines and daily change chips">

**Watchlist menu**
- Each symbol shows a sparkline, price and daily change chip.
- Pin, rename (nickname), reorder or remove symbols from the menu itself.
- Search for stocks, ETFs, indices and crypto (`AAPL`, `^GSPC`, `BTC-USD`, `0700.HK` …), with your recent searches kept.
- Keep several portfolios and switch between them from a chip bar.
- Shows when data is offline or stale, an error badge on any symbol that failed, and when quotes last updated.

**Expanded symbol card**
- Price, daily change and market state (open, pre-market, after-hours, closed, 24/7).
- Chart with 1D, 1M, 6M, 1Y and 5Y ranges and a time axis. The 1D chart also shows the TWAP and previous-close lines.
- Compare mode overlays other portfolio symbols as % change.
- **Today** section: a live time-at-price profile with TWAP, point of control and value area ([details below](#the-session-profile-twap-poc-value-area)).
- Key stats: day range bar, open, previous close, volume and exchange.
- Pop the chart out as an always-on-top desktop widget, or copy the quote.

<br clear="right">

**Portfolio and alerts**
- Holdings with cost basis. Total value, daily change and P&L are all calculated locally.
- A one-click "hide values" switch for screen sharing.
- Price alerts for target prices and percent moves, sent as silent GNOME notifications, with optional quiet hours.
- Import portfolios from JSON, and export to JSON or CSV.

**GNOME integration**
- Your tracked symbols show up in Activities overview search.
- A Quick Settings toggle pauses polling.
- Optional `Super+M` shortcut to open the menu (off by default).
- Follows the system light/dark style, or you can force either one.
- A first-run dialog offers ready-made watchlists: indices, big tech or crypto.
- Polling stops while the screen is locked or you're offline, and on battery if you choose.

## Installation

### From extensions.gnome.org

Search for **Market Pulse** on [extensions.gnome.org](https://extensions.gnome.org/search/?q=Market+Pulse) or in the Extension Manager app, then switch it on.

### From a release zip

Download `market-pulse@shahabahreini.github.com.shell-extension.zip` from the [latest release](https://github.com/shahabahreini/market-pulse-gnome-extension/releases/latest), then run:

```bash
gnome-extensions install --force market-pulse@shahabahreini.github.com.shell-extension.zip
```

Log out and back in (GNOME on Wayland can't restart the shell in place), then enable it:

```bash
gnome-extensions enable market-pulse@shahabahreini.github.com
```

### From source

```bash
git clone https://github.com/shahabahreini/market-pulse-gnome-extension.git
cd market-pulse-gnome-extension
make install        # copies into ~/.local/share/gnome-shell/extensions
```

`make reinstall`, `make uninstall` and `make status` do what their names say.

**Requirements:** GNOME Shell 46, 47, 48, 49 or 50.

## The session profile (TWAP, POC, value area)

<img src="docs/images/session-profile.png" width="332" alt="Today section: histogram of time spent at each price, value area band, POC line, TWAP line and last-price marker">

The **Today** section answers *where has the price actually spent its time so far today?* It is rebuilt from the day's 5-minute bars every time a quote refreshes. It ports the time-density candle idea from [tdc-charts](https://github.com/shahabahreini/tdc-charts).

| Mark | Meaning |
| --- | --- |
| Bars | Time-at-price histogram. Today's low–high range is split into 20 price bins, and each bar shows how long the price traded inside that bin. |
| Dashed line | **TWAP**, the time-weighted average price: Σ(typical price × time) / Σ time. Typical price is (high + low + close) / 3. |
| Gold line | **POC** (point of control): the price bin where the most time was spent. |
| Blue band | **Value area**: the narrowest range around the POC that holds 68% of the session's time. |
| Triangle | Last price. |
| *Last vs TWAP* | How far the current price is above or below the TWAP, in %. |

Each bar is weighted by the time it actually covers, capped at its interval. A gap in the feed or the still-forming current bar can't pull the numbers. Only regular-session bars count; for 24/7 crypto, the current UTC day is used.

TWAP and the time profile describe where the price has been, not where it will go. They're useful context, but not trading signals.

## Data providers

All providers are free and need no API key.

| Provider | Covers | Default |
| --- | --- | --- |
| Yahoo Finance | Stocks, ETFs, indices, crypto, FX worldwide. Also supplies charts and the session profile. | On |
| Eastmoney | Shanghai, Shenzhen and Hong Kong shares | On |
| CoinGecko | Cryptocurrencies | Off |
| Binance | Crypto pairs | Off |

Each symbol falls back to the next enabled provider if its own fails. Currency conversion uses [Frankfurter](https://www.frankfurter.app/) (ECB reference rates), set by *Display currency* on the Providers page.

## Settings reference

Every option lives under the GSettings schema `org.gnome.shell.extensions.market-pulse`, so you can also script it:

```bash
gsettings --schemadir ~/.local/share/gnome-shell/extensions/market-pulse@shahabahreini.github.com/schemas \
  set org.gnome.shell.extensions.market-pulse colorblind-mode true
```

| Key | Default | Description |
| --- | --- | --- |
| `active-portfolio` | `'default'` | Currently selected portfolio ID. |
| `portfolios` | JSON | Portfolios, symbols and local holdings. |
| `providers-enabled` | `['yahoo', 'eastmoney']` | Enabled providers, in failover order. |
| `panel-position` | `'right'` | Indicator position: left, center or right. |
| `theme-mode` | `'system'` | `system`, `light` or `dark`. |
| `ticker-cycling-enabled` | `true` | Rotate through symbols in the top bar. |
| `ticker-interval` | `5` | Seconds between rotations. |
| `ticker-mode` | `'price-and-pct'` | Ticker text format. |
| `ticker-pause-on-hover` | `true` | Pause rotation while hovered. |
| `pinned-symbol` | `''` | Show only this symbol in the ticker. |
| `display-currency` | `'USD'` | Currency used to display quotes. |
| `hide-private-values` | `false` | Mask holdings and P&L amounts. |
| `market-polling-interval` | `30` | Seconds between polls while a market is open. |
| `off-market-polling-interval` | `900` | Seconds between polls while it's closed. |
| `pause-on-battery` | `true` | Pause polling on battery power. |
| `alerts-enabled` | `true` | Master switch for price alerts. |
| `alert-rules` | `'[]'` | Alert rules (JSON). |
| `quiet-hours-enabled` | `false` | Silence alerts during quiet hours. |
| `quiet-hours-start` / `quiet-hours-end` | `'22:00'` / `'07:00'` | Quiet-hours window. |
| `colorblind-mode` | `false` | Blue/orange instead of green/red. |
| `quick-settings-integration` | `true` | Add the pause toggle to Quick Settings. |
| `menu-shortcut` | `['<Super>m']` | Shortcut that opens the menu. |
| `menu-shortcut-enabled` | `false` | Turn that shortcut on. |
| `search-provider-enabled` | `true` | Show symbols in overview search. |
| `symbol-display-overrides` | `'{}'` | Per-symbol ticker format. |
| `recent-searches` | `[]` | Recent symbol searches. |
| `widget-position` | `''` | Last position of the desktop widget. |
| `first-run-complete` | `false` | Whether the first-run dialog has been shown. |

## Privacy

- Portfolios, holdings and alert rules are stored only in GSettings on your machine.
- The only network requests are quote, chart, search and FX requests to the providers above. Those requests include the symbols you track, and nothing else about you.
- The **Copy quote**, **Copy portfolio JSON** and **Copy holdings CSV** buttons write to the clipboard when you click them. The extension never reads the clipboard.

## FAQ

### How do I show stock prices in the GNOME top bar?

Install Market Pulse, click the indicator, press **+**, and search for a symbol such as `AAPL` or `^GSPC`. The ticker starts rotating through your symbols right away.

### Does Market Pulse need an API key or an account?

No. Every quote source is free and keyless.

### Which GNOME versions are supported?

GNOME Shell 46, 47, 48, 49 and 50.

### Can it track Bitcoin and other cryptocurrencies?

Yes. Use Yahoo-style pairs such as `BTC-USD`, `ETH-USD` or `SOL-USD`, or enable the CoinGecko or Binance providers. Crypto refreshes around the clock.

### What is TWAP and how is it different from VWAP?

TWAP (time-weighted average price) averages the price over time: every minute counts equally. VWAP weights by traded volume instead. TWAP shows the typical price you'd have seen over the session so far, and isn't swayed by a few very large trades.

### What are the POC and the value area?

The point of control (POC) is the price where the market spent the most time today. The value area is the price range around it that holds 68% of the session's time.

### Can I convert prices to my currency?

Yes. Pick a display currency on the Providers page. Rates come from the European Central Bank via Frankfurter.

### Is my portfolio data sent anywhere?

No. Holdings, cost basis and P&L are calculated and stored locally. See [Privacy](#privacy).

### How is this different from other stock extensions?

Market Pulse falls back to another provider when one fails, keeps last-known quotes when you're offline, and adds the intraday TWAP/time-at-price profile, comparison charts, price alerts and a desktop widget.

## Development

```bash
make check     # compile schemas, syntax-check every module
make lint      # eslint, zero warnings
make test      # unit tests for the session-profile maths (node --test)
make qc        # all of the above + metadata check + shexli review audit
make pack      # build the extensions.gnome.org zip
```

Pushing a `v*` tag runs the release workflow, which attaches the packed zip to a GitHub release. See [CONTRIBUTING.md](CONTRIBUTING.md) for code style and how to test changes without logging out.

## Architecture

| Path | Responsibility |
| --- | --- |
| `extension.js` | `enable()`/`disable()` wiring: builds services and UI, and tears them down in reverse order. |
| `helpers/settings.js` | The only module that touches GSettings. Portfolio writes are debounced and flushed on teardown. |
| `helpers/tdc.js` | Pure functions for TWAP, the time-at-price profile, POC and value area. |
| `services/quoteProvider.js` | `BaseQuoteProvider` (shared `Soup.Session`) and `ProviderRegistry` (per-symbol failover). |
| `services/providers/*.js` | One adapter per data source. |
| `services/pollingScheduler.js` | Per-symbol, market-hours-aware polling, with backoff on HTTP 429. |
| `services/quoteCache.js` | In-memory quotes plus an on-disk copy for offline use. |
| `components/*.js` | St/Clutter UI. Charts, sparklines and the session strip are drawn with Cairo. |
| `prefs/*.js` | Libadwaita preferences. This runs in its own process, so it's the only place Gtk may be imported. |

## Credits

Inspired by the feature set of [cinatic/stocks-extension](https://github.com/cinatic/stocks-extension); the code is written independently. The session profile is adapted from [tdc-charts](https://github.com/shahabahreini/tdc-charts).

## License

Copyright © 2026 Shahab Bahreini Jangjoo. Market Pulse is free software under the [GNU General Public License v3.0 or later](LICENSE).
