# Contributing to Market Pulse

Bug reports, provider fixes and small features are welcome.

## Reporting a bug

Open an issue using the bug template. Include your GNOME Shell version (`gnome-shell --version`), the extension version, and any lines from:

```bash
journalctl --user -b -o cat /usr/bin/gnome-shell | grep -i market-pulse
```

## Making a change

1. Fork the repository and create a branch.
2. Make the change, following the rules in [AGENTS.md](AGENTS.md). They are the same ones the extensions.gnome.org reviewers apply.
3. Run `make qc`. It needs Node 20+ and `glib-compile-schemas`; `shexli` is fetched into a temporary venv if missing.
4. Test it in a nested or headless Shell (see AGENTS.md), or by logging out and back in.
5. Open a pull request that says what changed and how you tested it. For UI changes, include a screenshot.

## Adding a data provider

Add one file under `services/providers/` extending `BaseQuoteProvider` and register it in `extension.js`. A provider must be free, keyless and reachable without cookies. Mention its terms of use in the pull request.

## License

By contributing you agree that your work is released under GPL-3.0-or-later.
