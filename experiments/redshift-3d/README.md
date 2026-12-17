# Redshift in 3D

Explore the CityLink loop and Bolte Bridge from [Redshift](../redshift/) in a browser with WebGL 2. The viewer has its own [public page](https://experiments.ajf.io/redshift-3d/). Both URL forms work. There are no live map requests or video downloads.

## Try it

- Start in **Compare**. Drag the divider over the port cranes, bridge towers and city to see the mesh and the finished frame at the same instant.
- Select **Tour** to follow the mapped points into the 3D scene and then into the game. Pause with **K**, drag the timeline or step with the arrow keys. Hold Shift to step one second. The speed control cycles through full, half and quarter speed.
- Choose **Orbit**, then **Loop** to see the two crossings or **Towers** to see the piers and the city. Drag to rotate and pinch or scroll to zoom. With the canvas focused, use the arrow keys and + or −. Pick a landmark to reset the view.
- Switch between **Wireframe** and **Base colour** in Orbit. **WebGL**, **Game** and **Compare** use the chase camera. The game link opens the original race with sound and driving controls. The viewer itself is silent.

## How it works

[The driver](src/replay.js) runs the original physics at 120 Hz from the start on Kings Way and keeps 1,380 frames covering 23 seconds. Each slider position refers to a fixed frame of that run. The [tour](src/tour.js) starts with the route points on a 50 m grid. Height comes from the game's estimated elevation profile.

[The build](build.cjs) reads the original game sources in this checkout, including its meshes, skyline, road alignment and pixel artwork. [The viewer integration](renderer.cjs) adds the orbit camera, triangle counter and [wireframe shader](src/mesh.glsl) to the viewer’s copy. It checks each insertion point and fails on a missing or ambiguous match. When changing the original renderer, check these integration points and run the viewer tests too.

The triangle count includes submitted geometry outside the camera view. Raw views hide flat sprite cards and their shadows. The shaded pass includes road paint, glass, lights, atlas sprites and dithering. The last pass adds the Canvas sky, car and speed effects, with scanlines over the result. The race dashboard stays hidden.

## Build and check

Run from the repository root with the collection prerequisites.

- `make check NAME=redshift-3d` tests the replay and builds the hosted site under `dist/redshift-3d/`.
- `make portable NAME=redshift-3d` writes `exports/Redshift in 3D.html`. Open that file locally to explore offline.
- `make browser NAME=redshift-3d` uses Chrome and Playwright on the Node module path. Set `AJF_HANDLERS` to the edge handler directory to check the production rewrite and headers. Set `REDSHIFT_PREVIEWS=1` to save inspection frames under the ignored project build directory.
- `make -C experiments/redshift-3d card` draws the 1200 × 630 gallery and social artwork from two render passes. Review the saved `src/share.png` after changing the shot.
- `make check-gallery` verifies the collection links, images and layout.

## Credits

Redshift by AJ Fisher. See [the game’s route and scenery notes](../redshift/README.md#route-data) for the imports, simplifications and model limitations. Route via [OSRM](https://project-osrm.org/), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

Adapted from [Vicmap Transport](https://discover.data.vic.gov.au/dataset/vicmap-transport-rest-api) and [Bridges and Major Culverts](https://discover.data.vic.gov.au/dataset/bridges-and-major-culverts) © State of Victoria, and [2023 Building Footprints](https://data.melbourne.vic.gov.au/explore/dataset/2023-building-footprints/) © City of Melbourne, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Barlow Condensed and IBM Plex Mono are bundled with their SIL Open Font Licences.
