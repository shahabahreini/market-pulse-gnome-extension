# AGENTS.md

Notes for coding agents and new contributors working on Market Pulse, a GNOME Shell extension (GJS, GNOME 46–50).

## Commands

```bash
make check   # compile schemas (--strict) and syntax-check every module
make lint    # eslint, zero warnings
make test    # node --test tests/*.test.js
make qc      # check + lint + test + metadata + Gtk-boundary guard + shexli
make install # copy into ~/.local/share/gnome-shell/extensions
make pack    # build the extensions.gnome.org zip
```

Run `make qc` before opening a pull request.

## Rules the code holds to

- Nothing reachable from `extension.js` may import `gi://Gtk` or `gi://Gdk`. Only `prefs.js`, `prefs/` and `helpers/clipboardPrefs.js` may.
- No blocking I/O on the Shell main loop. Use async Soup and Gio calls.
- Everything created in `enable()` is destroyed in `disable()`: actors, signals, timeouts and sources.
- Settings go through `helpers/settings.js`. A key read that is missing from the installed schema aborts gnome-shell, so check new keys with `hasKey()`.
- Every file starts with an SPDX header (`GPL-3.0-or-later`).
- Style: 4-space indent, single quotes, semicolons, no trailing commas (enforced by eslint).
- Comments explain *why*, briefly. extensions.gnome.org reviewers reject code that reads as machine-generated: narrating comments, dead code, unused settings keys, invented APIs.

## Layout

- `helpers/tdc.js` has no GI imports so it can be unit-tested with Node. Keep it that way.
- Providers extend `BaseQuoteProvider` in `services/quoteProvider.js`. Optional methods are `searchSymbols`, `fetchChartData` and `fetchIntraday`.
- UI lives in `components/`. Drawing uses Cairo on `St.DrawingArea`.

## Testing in a running Shell

On Wayland the Shell can't be restarted in place, and logging out ends your session. To check that a build loads, run a headless nested Shell with a throwaway home:

```bash
dbus-run-session -- gnome-shell --wayland --headless --no-x11 \
  --virtual-monitor 1280x800 --wayland-display=mp-test
```

If it is still running when a `timeout` ends it (exit code 124), it loaded. Then check its log for `JS ERROR`.
