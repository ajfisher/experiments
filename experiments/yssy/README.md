# YSSY

Watch live flights from the tower at Sydney Airport, walk the apron, drive the roads and tunnels or fly a helicopter or Super Hornet. This is a personal, non-commercial experiment. Never use it for navigation.

The [hosted edition](https://experiments.ajf.io/yssy/) also works at `/yssy`. The [Featured gallery](https://experiments.ajf.io/?topic=featured) and link previews use the same [1200 × 630 illustration](src/share.jpg). The separate timeline feed stays off.

## Try it locally

From the repository root with Node.js 24, Make and Python 3 installed, run

```sh
make -C experiments/yssy preview
```

Open [the preview](http://127.0.0.1:5180/yssy/) on a computer with WebGL 2, a mouse and a keyboard. The preview uses the public CloudFront paths, checks the pinned map files and caches them in `.local/yssy/cache/`. No AWS credentials are needed. The collection's basic `make dev` server lacks the map and feed routes.

The initial download includes up to 34 MB of compressed scene data. A worker starts buffering aircraft while the renderer prepares the world. Choose **Watch traffic** for a tower view and select a flight from the list. Press **O** for time, weather, display and playback controls.

| Scene setting | Pixel budget | Changes |
| --- | --- | --- |
| [Low](http://127.0.0.1:5180/yssy/?quality=low) | 960 × 540 | Smaller shadows, fewer trees, nearby streets and buildings, lighter traffic, detail up to zoom 15 |
| Laptop (default) | 1920 × 1080 | More city detail, atmospheric effects, detail up to zoom 17 |
| [High](http://127.0.0.1:5180/yssy/?quality=high) | 3840 × 2160 | Full scenery, traffic and textures, detail up to zoom 19 |

Resolution adapts to frame rate within the selected budget. Switching scene settings reloads the page so the browser can release the previous scene.

## Controls

| Mode | Keys |
|---|---|
| **On foot** | `W A S D` walk, `Shift` run, `Space` jump, `F` get in a nearby vehicle, click an aircraft to select it |
| **Driving** | `W S` accelerate, brake and reverse, `A D` steer, `Space` handbrake, `C` camera, `L` headlights, `R` return to road, `F` get out |
| **Helicopter** | `Space` climb, `Shift` descend, `W S` forward and back, `A D` spin in a hover or turn when flying, `← →` slide sideways, `Q E` rudder pedals, `C` cockpit, `F` get out once landed |
| **F/A-18F** | `Space` more power (keep holding for afterburner), `Shift` less power, then speed brake and wheel brakes, `S W` nose up and down, `A D` level turn (add `S` to tighten it), `← →` free roll, `Q E` rudder, `C` chase, cockpit, wide and fly-by views, `R` back to the runway, `F` get out once stopped |
| **Watching a flight** | `C` next view (chase, flight deck, window, wing, tower, fly-by), drag to look, `F` go back |
| **Anywhere** | `Tab` flights, `M` map, `G` vehicles, `O` settings, `V` sound on or off, `N` labels, `P` hide the display, `H` all controls |

To take off in the jet, hold `Space` and pull up with `S` at about 260 km/h. The gear and flaps are automatic. The flight model and collisions are simplified.

## Flight data and imagery

The production page runs in the browser. All requests use the same origin. The local preview has a small loopback proxy for development.

- `/yssy/api/aircraft` supplies the fixed 45 nautical mile Sydney snapshot from [adsb.fi](https://adsb.fi/). The worker polls every three seconds while visible. CloudFront shares responses for three seconds at each edge. Polling pauses in hidden tabs and backs off on errors. Old or invalid responses cannot mark the feed as live.
- Playback buffers towards a 30 second delay by default. Positions are interpolated and taxiing aircraft follow the airfield graph. Parked aircraft last heard on the ground can persist in this browser for up to ten hours. Some empty stands have simulated aircraft that you can hide in Settings.
- Flight labels fall back to registration and then the six-character ICAO address. The flight card distinguishes reported types from stand-in models. The viewer remembers missing routes for the session and missing types for an hour. Temporary lookup failures slow the optional requests independently of the position feed.
- The base map uses four indexed JPEG packs containing 525 tiles derived from the 2021 ESA WorldCover Sentinel-2 composite at zooms 11 to 14. Runways and taxiways use procedural surfaces.
- The flight feed reaches beyond the mapped area. Ground fades into the atmosphere near the boundary. When following a distant flight, the radar zooms out to keep YSSY in view.
- When `/yssy/api/capabilities` reports version 1, the viewer can request bounded NSW aerial detail at `/yssy/api/tile/z/y/x`, weather at `/yssy/api/weather` and aircraft details at `/yssy/api/type/hex` and `/yssy/api/callsign/flight`. Roofs and terrain share a queue that starts at most eight close-up requests per second. These feeds are optional. A missing service leaves the satellite base, simulated weather and the aircraft reports usable.

See [data sources, licences and modifications](src/credits.html) for the map, elevation and imagery credits. The adapted OpenStreetMap database is distributed under the ODbL. For the data files use the version and filenames from [assets.json](assets.json) at `https://experiments.ajf.io/static/yssy/<version>/<filename>`. Models and paint schemes are approximations.

## Aircraft and sound

Qantas, Virgin Australia and Jetstar have hand-drawn canvas markings for the fin, fuselage and jet engine housings. Near and distant models share the fin and engine textures.

Starting the simulation loads a single eight-second turbofan loop (about 95 KiB). Larger jets blend it with the existing procedural sound. Fan speed, listening angle, relative motion, distance and cabin filtering shape what you hear. If the sample fails to load or decode, the procedural engine still works. Press **V** to mute or unmute.

## Validation

From the repository root, run

```sh
make check NAME=yssy
make deploy-plan
NODE_PATH=/path/to/node_modules make browser NAME=yssy
```

The first command runs the collection tests, offline YSSY tests and hosted build. The second rehearses the whole release without writing to AWS. Neither requires the map files. There is no standalone edition.

The browser check needs Chrome and Playwright. Set `AJF_HANDLERS` to the hosting repository's `code/handlers` directory to exercise the deployed URL rewrite and security header handlers. The check downloads any missing pinned inputs, verifies the local files and serves the real terrain with deterministic flight, weather and close-up tile fixtures. It checks both URL forms, rendered satellite and detail textures, a moving flight and the jet with optional routes unavailable. The default check runs the low profile under the shared resource guard, one browser at a time. `make -C experiments/yssy browser-full` selects the laptop profile.

## Maintaining the map

Run these commands from this directory. Map files stay outside Git and the application deployment. A normal change to the page reuses the same data.

1. `make fetch-assets` retrieves the pinned inputs under the repository's ignored `.local/yssy/input/` directory. It checks SHA-256 and refuses to replace different local data. `make check-assets` validates the world files and satellite packs locally. `make verify-assets` compares all public bytes with the manifest.
2. For a new version, prepare only the twelve processed files under `input/world/` and four packs under `input/base/`. The upstream terrain and map preprocessing runs separately from this repository. To regenerate missing base packs, run `make base` with uv and network access. This reads the Sydney windows of the satellite data. Keep raw inputs and provider tile caches out of the release.
3. Run `make pin` and inspect the manifest diff. The version is the first 16 hex digits of the SHA-256 of the canonical file metadata. Recheck the inputs and browser before releasing.
4. With authorised S3 access, `make publish-assets` creates missing objects under the new version using conditional writes, then verifies the public bytes through CloudFront. It never deletes an old version. Keep the gzip payloads as binary objects because the browser decompresses them itself.
5. Before merging the new pin, ensure `make verify-assets` passes. The normal site workflow publishes the page and manifest separately. To roll back the data, restore the earlier manifest.
