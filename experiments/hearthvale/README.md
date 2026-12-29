# Hearthvale

An idle village simulation. Watch the windmill, choose a person from the green
or **Villagers**, then **Follow** them to work. The **Encourage** menu gives a
small bias to their next choices. Neighbours still choose where they go.
Select a building to see its residents, workers and visitors. **Chronicle**
keeps the last 24 events.

## Look around

Drag to orbit, scroll to zoom and right-drag or Shift-drag to pan. Two fingers
pan and pinch on touchscreens. The compass returns to the opening view.
Arrow keys orbit, WASD pans, + and − zoom, C recentres, V opens Villagers,
J opens the chronicle, Space pauses and Esc closes the panel.

Select the village name for the food stores, capacity, seed and landscape
picker. Starting a new village replaces the local autosave. Keep a share code
first if you want to return.

## Village life

At 1×, each season lasts 15 seconds and a year takes a minute. Time runs
while the tab is visible. A household has four beds. Adults work at farms
and specialist workplaces. People walk the path network and remember up to
five neighbours. Repeated meetings can lead to friendship or feuds. Friends
seek each other out. People who get along can work together to add food
to the stores. Building sites need actual visits from working-age villagers.

Food, housing, births, arrivals, retirement, departures and deaths shape the
village. The fields further out are less productive. Pine highlands have less
arable land than river valleys. The coast has a fishing pier in place of a
woodland crossing. The starting 21 residents can grow to 35–40 depending on
the landscape. These are game parameters inspired by the farmland and trade
support ideas in S. John Ross’s [Medieval Demographics Made Easy](https://donjon.bin.sh/fantasy/demographics/medieval-demographics-made-easy.pdf).

## Sharing a village

Open Share to capture a snapshot. The hosted link carries a versioned,
DEFLATE-compressed fragment. The terrain and paths regenerate from the seed.
The link preserves people, relationships, current trips, construction,
preferences, stores, recent events and random state at the last whole tick.
Camera, playback and cosmetic animations stay local. Large villages can exceed
2,000 characters, so check for truncation in messaging apps.

The offline edition copies just the code. Send it with the HTML file. Paste a
code or full link into Share to open a visit in either edition. A visit starts
paused and leaves the local autosave alone. Use Share again to keep changes.
Reload the page without a fragment to return to the local save.

## Run and check

Use Node.js 24, Python 3.10+ and Make. From the repository root, run
`make check NAME=hearthvale` and serve `dist/` at the root. The single
HTML page works at both `/hearthvale/` and `/hearthvale` with the collection
rewrite. `make portable NAME=hearthvale` writes `exports/Hearthvale.html`.
Use a modern WebGL browser with Compression Streams support.

From the project directory, `make test-life` exercises 200 years across nine
villages. `make test` also covers sharing, walking and motivation changes.
For hosted and offline Chrome checks use `make browser NAME=hearthvale`
at the repository root with Playwright on NODE_PATH. Set
`HEARTHVALE_PREVIEWS=1` to keep local captures under the project’s ignored
build directory.

## Credits

Meshes, leaves, materials and motion are generated locally. The build uses
the collection’s [Bitter and Schibsted Grotesk fonts](../../gallery/fonts/)
under the SIL Open Font Licence and Evergreen’s [Three.js 0.160.1](../evergreen/vendor/LICENSE)
under the MIT licence. The licences are embedded in each edition.
