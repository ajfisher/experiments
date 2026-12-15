# GODBELLY

Run `make portable` here, then open `../../exports/GODBELLY.html` in a browser and choose **Launch heist**. The file includes the game, artwork, fonts, and synthesizer. It works offline.

A god ate the moon. Fly through four organs, intercept Luna in the vault, and tow it back into orbit. A rewind gives you up to three seconds back. Your echo keeps flying the discarded route and can score the other half of a fork.

| Action | Control |
| --- | --- |
| Steer | WASD, arrow keys, or drag with a mouse or finger |
| Boost through a spore | Hold Shift or the Boost button |
| Rewind | Space or the Rewind button |
| Pause or resume | Esc or P |
| Toggle sound | M |

Fly Again repeats the same course. Launching from the title screen rolls a fresh one. Personal best and sound preference are saved in the browser when storage is available.

## Hosting on experiments.ajf.io

Edit the game in **src/**. Run these commands from the directory containing this README. The first creates a fresh **dist/**. The second uploads its contents to the GODBELLY prefix.

```sh
make dist
aws s3 sync dist/ s3://experiments.ajf.io/godbelly/ --exclude '*.DS_Store'
```

The share URL is [experiments.ajf.io/godbelly](https://experiments.ajf.io/godbelly). CloudFront maps both `/godbelly` and `/godbelly/` to `/godbelly/index.html`. The build gives the page explicit `/godbelly/` asset paths so either address works. It bundles the game scripts in load order and copies the stylesheet, artwork, fonts, licences and social preview.

The Makefile uses Node.js and Python 3 on macOS or Linux. The guard serialises jobs and checks the process tree with `ps` against a 4 GiB memory limit. The build itself uses only Node built-ins.

## Local checks and other editions

Run `make check` for the deterministic flight checks. The browser checks and social card capture also need Chrome and the Playwright Node package. Use a local Playwright installation or set `NODE_PATH` to a directory containing it.

```sh
AJF_HANDLERS="$HOME/dev/ajf.io/code/handlers" make check-dist
```

This rebuilds **dist/** and intercepts all requests locally. It exercises the three entry paths, applies the ajf.io routing and security headers, checks the share image and flies through the first ring. Plain `make check-dist` uses a local index rewrite when the handler checkout is unavailable.

- **`make card`** captures the title artwork in **src/assets/godbelly-card.jpg** for Open Graph and X previews. Run it after changing the artwork, then rebuild with `make dist`.
- **`make portable`** or `node make-portable.cjs` regenerates the standalone `../../exports/GODBELLY.html` for offline play.
- **`make site`** prepares **build/** with relative URLs for the existing root-hosted Sites project. Run it before packaging a Sites update.

Artwork and type credits are in [CREDITS.md](CREDITS.md).
