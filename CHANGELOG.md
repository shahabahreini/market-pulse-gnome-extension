# Changelog

All notable changes to Market Pulse are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.2.0] - Unreleased

### Added

- **Today** section in the expanded card: a live time-at-price profile with TWAP, point of control (POC) and a 68% value area, rebuilt from 5-minute bars on every refresh.
- The 1D chart draws the TWAP and previous-close reference lines.
- The chart has a time axis, and points are placed by timestamp, so gaps keep their true width.
- Day range bar showing where the last price sits between the day's low and high.
- `make test` with unit tests for the session-profile maths, also run in CI.

### Changed

- Redesigned expanded card:
  - The header shows the name, symbol and exchange, a large price, a change chip and the market-state pill.
  - The range buttons are now a segmented control, with Compare as a separate toggle.
  - Stats are laid out as a label/value grid.
- An open card now refreshes with each poll instead of only when clicked, and the chart no longer replays its animation on refresh.
- Stats with no data (market cap, P/E, dividend yield, earnings) are hidden instead of shown as "—".
- The Yahoo provider keeps open, high, low and volume for each bar.

### Fixed

- `metadata.json` version name matches the release.
- The full GPL-3.0 text is restored in `LICENSE`.

## [1.1.0] - 2026-08-15

### Added

- Ticker price changes are coloured by direction, and respect colourblind mode.
- The ticker refreshes and restarts its timers when related settings change.

### Fixed

- Settings listeners are disconnected when components are destroyed.

## [1.0.1] - 2026-08-13

### Fixed

- Extension-owned GSettings signals are disconnected on teardown, and partial initialisation failures are cleaned up.
- Less recoverable logging in the Shell process.
- Documented that clipboard access is write-only and button-triggered.

## [1.0.0] - 2026-08-13

### Added

- Top bar ticker with Price, %, Abs and Price + % modes, pause-on-hover, right-click pin and middle-click refresh.
- Symbol search for equities, ETFs, indices and crypto.
- Cairo chart with 1D, 1M, 6M, 1Y and 5Y ranges, plus comparison mode for up to three symbols.
- Sparklines in the menu rows.
- Providers with per-symbol failover: Yahoo Finance, Eastmoney, CoinGecko and Binance. Currency conversion uses Frankfurter (ECB rates).
- Price alerts as silent notifications, with quiet hours.
- Local portfolio P&L, cost basis editing and a hide-values toggle.
- Multiple portfolios, a portfolio switcher, JSON import, and JSON/CSV export.
- Per-symbol pin, rename, reorder and remove.
- Overview search provider, Quick Settings pause toggle, optional `Super+M` shortcut and an always-on-top desktop chart widget.
- First-run onboarding with preset watchlists.
- Light and dark themes that follow the system.
- Offline banner, per-symbol error badges and a freshness footer.
- Libadwaita preferences with General, Portfolios, Providers, Alerts and About pages.

### Notes

- Stooq was evaluated and dropped because its CSV endpoints return HTTP 404.
- Yahoo quotes use `v8/finance/chart`. `v7/finance/quote` needs a cookie/crumb handshake.

[1.2.0]: https://github.com/shahabahreini/market-pulse-gnome-extension/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/shahabahreini/market-pulse-gnome-extension/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/shahabahreini/market-pulse-gnome-extension/releases/tag/v1.0.1
