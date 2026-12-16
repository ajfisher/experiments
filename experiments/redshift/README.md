# Redshift

Race from Albert Road to Melbourne Airport. Climb out of Kings Way, thread the West Gate decks, then loop back over the freeway and watch the city swing past on your right. The clock starts on green. The best time for each course and distance stays in this browser when local storage is available.

## Play

Run `make portable NAME=redshift` at the repository root and open **exports/Redshift.html**. The file includes the game, lettering, typefaces, original artwork and synthesised soundtrack. It runs offline.

For the hosted edition, use `make dev NAME=redshift` at the root and open [localhost:8000/redshift/](http://localhost:8000/redshift/). Both `/redshift` and `/redshift/` work with the site's directory rewrite.

| Input | Steer | Accelerate | Brake | Pause |
| --- | --- | --- | --- | --- |
| Keyboard | A / D or left / right | W or up | S or down | P or Esc |
| Touch | Hold left / right | Hold Gas | Hold Brake | Pause button |
| Tilt | Roll the phone | Hold Gas | Hold Brake | Pause button |
| Standard gamepad | Left stick or D-pad | RT or A | LT or B | Start |

**Tilt on a phone** works in portrait and either landscape orientation. Open the game directly in a browser over HTTPS, including on a private network. Hold the phone in your driving position, choose **Controls → Enable tilt** and allow motion access if prompted. Lower the right edge and check that the meter moves right. **Re-centre** sets a new neutral position. The meter shows whether orientation or accelerometer data is driving the steering.

**Pedals** sit on the right in both orientations. Hold **Gas** to accelerate, lift to coast or slide your thumb down to **Brake**. Brake takes priority if both pedals are pressed. Tilt controls steering only.

If readings are missing, check [Chrome's Android settings](https://support.google.com/chrome/answer/114662?co=GENIE.Platform%3DAndroid&hl=en) under **Settings → Site settings → Motion sensors**. The game tries motion and gravity readings if orientation stalls. After three seconds without a fresh signal, tilt switches off. Touch controls remain available. Re-enable tilt from the pause menu.

The **Controls** panel keeps tilt settings visible while you switch between **Inputs**, **Race tips** and **Credits**. On a keyboard, use the left and right arrows when a tab has focus. In landscape on a phone, the pause and finish screens show your time beside the other stats.

**M** toggles sound, **F** toggles fullscreen where available and **Enter** starts a run. The display includes fast movement and bright effects. Reduced motion disables the rolling crash, camera vibration, speed lines and the change of lens on the climb to the Bolte towers.

Pass a car for 100 points. Get close at 150 km/h or more for 500 instead. Chain those within five seconds to build a multiplier up to 5×. Extra points accrue with distance and speed. An impact costs momentum and breaks the chain. Recovery gives you a brief window to steer clear. There are no pickups.

## The Melbourne leg

The 27.45 km drive follows 611 mapped points. With a top speed of 318 km/h a scripted clean run through traffic takes about 5 minutes 16 seconds, so this leg needs no distance compression.

Follow the green signs. The first three choices are all to the left. Take the two West Gate lanes on Kings Way, the single airport lane at the West Gate Bridge split, then the two CityLink lanes at Todd Road. The first three warnings sound 690–720 m ahead, giving you about eight seconds at full speed. Take the green lanes under the two overhead signs. The yellow marker shows where you are in the lane group, including as two lanes merge from the left at Montague. Later calls start up to 390 m ahead. The dashboard goes green when the car is on the correct side. The corner guide shows the route ahead in white, the other road in grey and the section just driven in red. Miss a fork and you crash, lose speed and recover on the airport route.

To practise a section, append `#montague`, `#bolte`, `#westgate`, `#gateway` or `#essendon` to the game URL before starting. Each link starts you on the approach with a normal countdown. Choose **Run from Kings Way** on the menu to return to the full race. Only the full leg sets a best time.

- Kings Way at Albert Road → West Gate Freeway → CityLink's looping Bolte ramp
- Bolte Bridge → Docklands → Flemington Sound Tube → Melbourne Gateway
- Royal Park → Moonee Ponds Creek → Tullamarine Freeway → Essendon Fields
- M80 flyovers → Naarm Way → Melbourne Airport T123 drop-off

The main road uses a smoothed horizontal alignment. One to four lanes open, merge or peel away at 26 junctions. Traffic follows the lane layout, with separate streams on neighbouring decks. Signals stay green. The steering retains some turn assistance and the camera pitches more slowly than the road. The side roads continue into the scenery. The airport route is the only playable destination.

Heights are estimated, with separate decks where Ramp N crosses the route at 3.91 km and 4.67 km. The [West Gate Tunnel connections](src/westgate.js) include the high crossing with orange light poles over CityLink and the northbound merge. The [bridge, elliptical Sound Tube and Gateway](src/architecture.js) are built around the two carriageways. Look right for [Flemington Bridge station](https://vicsig.net/index.php/index.php?name=Flemington+Bridge&page=infrastructure&section=locations), then left for the curved face of ALT Tower above Mt Alexander Road. At [Essendon Fields](src/essendon.js), look for the outlet centre, hangars, tower, a light twin on final and [Route 59](https://transport.vic.gov.au/stop/2649/airport-westmatthews-ave-59/1/tram) on the Airport West side. The approach of the plane lines up with [runway 08](https://airport-data.com/world-airports/YMEN-MEB/). The game brings some objects closer to the player, widens the lanes and simplifies side roads, particularly beyond Flemington. Suburban buildings, low-rise infill, lighting and traffic patterns are artistic interpretations.

[WebGL 2](src/webgl.js) renders the decks, pylons, Sound Tube and [Melbourne skyline](src/skyline.js) in 3D. A panoramic projection for distant buildings brings the CBD into view on the bridge. Low resolution, ordered dithering and 5-bit colour channels give the world the same texture as the pixel cars. The sky, player car and effects are drawn in Canvas 2D. A simpler [Canvas renderer](src/drive.js) handles browsers without WebGL 2.

Design references include [Linkt's CityLink map](https://www.linkt.com.au/using-toll-roads/about-toll-roads/citylink), the [CityLink design specification](https://www.vicroads.vic.gov.au/~/media/files/documents/traffic-and-road-use/citylinkm1redevelopmentdeedasamendedby3rdamendingdeed.pdf?la=en#page=71), the [West Gate portals](https://electrolight.com/project/westgate-freeway-portals/), [Bolte Bridge](https://dentoncorkermarshall.com/projects/bolte-bridge/), [Melbourne Gateway and Sound Tube](https://dentoncorkermarshall.com/projects/melbourne-gateway-sound-tube/) and [Melbourne Airport's approach guide](https://www.melbourneairport.com.au/t123-transport-hub-guide).

The [West Gate Tunnel bridge plans](https://austroads.com.au/__data/assets/pdf_file/0020/581123/ABC2022-025-22_Bridges_of_the_West_Gate_Tunnel_Project.pdf#page=18) and [lighting project](https://bigbuild.vic.gov.au/projects/west-gate-tunnel-project/landing-pages/day-1-site/use-west-gate-tunnel/wgt-opening-news/wgt/a-glow-up-for-melbournes-west) informed the Footscray Road interchange. The [CityLink project book](https://businessoutlook.com.au/exfiles/docs/Melbourne_CityLink_Book.pdf#page=51) and [road design drawings](https://www.vicroads.vic.gov.au/-/media/files/documents/traffic-and-road-use/tollroads/citylinkexhibiti.ashx#page=40) informed the structures. The airport approach draws on [CityLink Tulla widening](https://bigbuild.vic.gov.au/projects/roads/citylink-tulla-widening/stage-2), [DFO Essendon](https://www.vicinity.com.au/portfolio/our-properties/dfo-essendon), [Essendon Airport](https://ef.com.au/airport/parking-and-transport/) and [Airservices' tower history](https://www.airservicesaustralia.com/wp-content/uploads/ASA_Heritage_EssendonTower.pdf).

### Route data

The [centreline data](src/centreline.js) is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Routing by [OSRM on the FOSSGIS server](https://map.project-osrm.org/about.html). [Fix the map](https://www.openstreetmap.org/fixthemap).

The game includes the route and makes no map requests while playing. To review a newer alignment, save the [full GeoJSON route response](https://routing.openstreetmap.de/routed-car/route/v1/driving/144.970791,-37.835025;144.931949,-37.819994;144.85153,-37.67060?geometries=geojson&overview=full&steps=true) as `build/mel.json`. From this directory run `python3 import-route.py build/mel.json > build/centreline.js`. Compare against the checked-in file before replacing it. The middle waypoint keeps the route on the Bolte. Map updates may move the junctions and require adjusting the distances in the leg.

### Scenery data

The [scenery data](src/melbourne.js) and hand-simplified northern ramps adapt [Vicmap Transport](https://discover.data.vic.gov.au/dataset/vicmap-transport-rest-api) © State of Victoria and [2023 Building Footprints](https://data.melbourne.vic.gov.au/explore/dataset/2023-building-footprints/) © City of Melbourne, both under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The mapped crossings in [the Melbourne leg](src/legs.js) also use [Bridges and Major Culverts](https://discover.data.vic.gov.au/dataset/bridges-and-major-culverts) © State of Victoria, Department of Transport and Planning, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Project the street intersections onto the route and check which road the register lists as the feature crossed. The crossings, widths and grades in the game are approximate.

The [importer](import-city.py) converts longitude and latitude to local metres, joins and thins road lines, and reduces roof polygons to 447 building silhouettes. The game supplies its own colours, facades, hero buildings and road heights.

To refresh the inputs, save the [road extract](https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/ArcGIS/rest/services/Vicmap_Transport/FeatureServer/1/query?where=class_code%3C%3D4&geometry=144.922%2C-37.8354%2C144.974%2C-37.82&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=ezi_road_name,class_code,structure_name,direction_code,div_rd,pfi&outSR=4326&geometryPrecision=6&f=geojson) as `build/network.geojson` and [building extract](https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/2023-building-footprints/exports/json?select=structure_id,geo_shape,footprint_max_elevation,footprint_min_elevation,structure_extrusion&where=structure_extrusion%20%3E%3D%2025%20and%20within_distance(geo_point_2d%2Cgeom%27POINT(144.956%20-37.819)%27%2C2400m)) as `build/southbank.json`. Run `python3 ../../tools/guard.py focused python3 import-city.py` here. Inspect the changed ramp points and recheck deck clearances before committing the data. Keep the raw responses in the ignored build directory.

## Add a leg

Append an entry in [src/legs.js](src/legs.js) with a unique id, city, endpoints and length in metres. The selector appears with two or more entries. Each leg has its own record.

- Put the first section and elevation at zero. Section rows give the metre mark, dashboard name and scenery type. Elevation rows set heights in metres and interpolate smoothly between crests.
- Supply `points` in increasing distance order as `[metres along route, metres east, metres north]` relative to the start. A separate data file needs a unique variable and an entry before `legs` in [build.cjs](build.cjs). The camera, corner guide and lateral drift all follow this alignment.
- Set the initial `lanes` and optional `junctions` in ascending order. Each junction has a distance `d` on an 8 m mesh boundary, a `side` (−1 left, 1 right) and a connecting `road`. Set `entry` for a merge, `lanes` to change the count or omit it for a taper, and `target` for an exit sign. Reserve `link` for a custom mesh. The same section profile drives paint, traffic, steering limits and recovery. Optional `practice` entries use `[slug, distance, start name]`.
- Place signals, signs, boards, flyovers, landmarks and flights by distance. Use empty arrays for missing features. Each crossing takes a distance `d` and an optional `skew` measured in metres forward for each metre right. Use `flyovers` for roads passing overhead (optional half-width `width`) and pedestrian bridges (`foot`). Use `underpasses` for roads beneath the route and rail lines (`rail`). Optional `opposing` spans specify start, end and lateral offset in metres. Add scenery to [src/scenery.js](src/scenery.js) and meshes to [src/highway.js](src/highway.js). The bespoke interchange, city and cover art are Melbourne-specific.
- Use [src/race.js](src/race.js) for physics, scoring and traffic. It runs at 120 fixed steps per simulated second. Car packs keep a shared pace and leave at least one lane clear.

## Checks

From the root run `make check NAME=redshift`, then `make browser NAME=redshift` with Playwright on the Node module path and Google Chrome installed. Set `AJF_HANDLERS` to the edge handlers directory to test with the real rewrite and response headers. The browser test drives the hosted and standalone editions, including simulated gamepad, orientation and accelerometer input. The physical feel of tilt still needs checking on a device.

From this directory, `make dist` followed by `python3 ../../tools/guard.py focused node browser.cjs --frames` writes inspection scenes to the ignored build directory. The captures use staged traffic and positions. Use `--audio` instead of `--frames` to check more than six minutes of audio samples across four loop joins.

### Sharing

The gallery uses the [illustration](src/cover.svg) and [lettering](src/logo.svg) as a single SVG. The [game link](https://experiments.ajf.io/redshift/) uses a [1200 × 630 PNG](src/redshift-card.png) of the same artwork for Open Graph and X. Both descriptions come from [experiment.json](experiment.json).

After changing the artwork, run `make card` here with Chrome and Playwright, then `make build NAME=redshift` and `make gallery-card` at the repository root. The normal build copies the saved PNG. The portable game still runs offline without either image.

To check the link previews alone, run `make dist` here followed by `python3 ../../tools/guard.py focused node browser.cjs --sharing`.

### Sound

The engine uses a synthesised V8 exhaust loop. Six simulated gear ratios change its pitch with speed, and pressing Gas opens the intake and brings out the exhaust note. Brake pressure adds tyre scrub and a descending squeal that fades at a stop. The gears affect the sound only.

The [synth score](src/audio.js) runs for 48 bars at 128 BPM. During the countdown, Web Audio renders one bar at a time and repeats the first two bars at the end so the final chord and echoes can ring out. A single player loops those 90 seconds on the audio clock, independently of the frame rate. Pause preserves the playhead and a new run starts on the first beat. If the recording is still being prepared or offline rendering is unavailable, the synth schedules half a second ahead. The engine, tyres and race cues always respond live.

## Credits

The starting point was AJ Fisher's [Racer demo from Web Directions Code 2013](https://github.com/ajfisher/wdc/blob/WDC13/examples/racing_car/js/racer.js) and its [2014 vibration update](https://github.com/ajfisher/wdc/blob/WDC14/examples/racing_car/js/racer.js). Redshift has original code-drawn cars, scenery and lettering, plus a 128 BPM Web Audio score. The build reuses Barlow Condensed and IBM Plex Mono from [Wrongwave's font directory](../wrongwave/src/assets/fonts/). Both SIL Open Font Licences are included in each edition.
