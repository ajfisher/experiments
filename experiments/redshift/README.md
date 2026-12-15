# Redshift

Race from Albert Road to Melbourne Airport. Climb out of Kings Way, thread the West Gate decks, then loop back over the freeway and watch the city swing past on your right. The clock starts on green. The best time for each course and distance stays in this browser when local storage is available.

## Play

Run `make portable NAME=redshift` at the repository root and open **exports/Redshift.html**. The file includes the game, lettering, typefaces, original artwork and synthesised soundtrack. It runs offline.

For the hosted edition, use `make dev NAME=redshift` at the root and open [localhost:8000/redshift/](http://localhost:8000/redshift/). The draft stays out of the gallery and the ordinary production build. Both `/redshift` and `/redshift/` work with the site's directory rewrite.

| Input | Steer | Accelerate | Brake | Pause |
| --- | --- | --- | --- | --- |
| Keyboard | A / D or left / right | W or up | S or down | P or Esc |
| Touch | Hold left / right | Hold Gas | Hold Brake | Pause button |
| Tilt | Roll the phone | Automatic | Hold Brake | Pause button |
| Standard gamepad | Left stick or D-pad | RT or A | LT or B | Start |

**Tilt on a phone** works in portrait and either landscape orientation. Open the game directly in a browser over HTTPS, including on a private network. Hold the phone in your driving position, choose **Controls → Enable tilt** and allow motion access if prompted. Lower the right edge and check that the meter moves right. **Re-centre** sets a new neutral position. The meter shows whether orientation or accelerometer data is driving the steering.

If readings are missing, check [Chrome's Android settings](https://support.google.com/chrome/answer/114662?co=GENIE.Platform%3DAndroid&hl=en) under **Settings → Site settings → Motion sensors**. The game tries motion and gravity readings if orientation stalls. After three seconds without a fresh signal, tilt and automatic gas switch off. Touch controls remain available. Re-enable tilt from the pause menu.

**M** toggles sound, **F** toggles fullscreen where available and **Enter** starts a run. The display includes fast movement and bright effects. Reduced motion disables the rolling crash, camera vibration and speed lines.

Pass a car for 100 points. Get close at 150 km/h or more for 500 instead. Chain those within five seconds to build a multiplier up to 5×. Extra points accrue with distance and speed. An impact costs momentum and breaks the chain. Recovery gives you a brief window to steer clear. There are no pickups.

## The Melbourne leg

The 27.45 km drive follows 611 mapped points. At 318 km/h a scripted clean run through traffic takes about 5 minutes 15 seconds, so this leg needs no distance compression. The corner guide shows the road ahead in white and the section just driven in red.

- Kings Way at Albert Road → West Gate Freeway → CityLink's looping Bolte ramp
- Bolte Bridge → Docklands → Flemington Sound Tube → Melbourne Gateway
- Royal Park → Moonee Ponds Creek → Tullamarine Freeway → Essendon Fields
- M80 flyovers → Naarm Way → Melbourne Airport T123 drop-off

The main road uses a smoothed horizontal alignment. Heights are estimates, with separate decks where Ramp N crosses the route at 3.91 km and 4.67 km. The West Gate viaduct, feeder roads, bridge profile, building positions and side traffic are scenic interpretations. The race keeps three playable lanes, including on the ramps. Lights stay green.

[WebGL 2](src/webgl.js) renders the decks, pylons, Sound Tube and [Melbourne skyline](src/skyline.js) in 3D. A panoramic projection for distant buildings brings the CBD into view on the bridge. Low resolution, ordered dithering and 5-bit colour channels give the world the same texture as the pixel cars. The sky, player car and effects are drawn in Canvas 2D. A simpler [Canvas renderer](src/drive.js) handles browsers without WebGL 2.

Design references include [Linkt's CityLink map](https://www.linkt.com.au/using-toll-roads/about-toll-roads/citylink), the [CityLink design specification](https://www.vicroads.vic.gov.au/~/media/files/documents/traffic-and-road-use/citylinkm1redevelopmentdeedasamendedby3rdamendingdeed.pdf?la=en#page=71), the [West Gate portals](https://electrolight.com/project/westgate-freeway-portals/), [Bolte Bridge](https://dentoncorkermarshall.com/projects/bolte-bridge/), [Melbourne Gateway and Sound Tube](https://dentoncorkermarshall.com/projects/melbourne-gateway-sound-tube/) and [Melbourne Airport's approach guide](https://www.melbourneairport.com.au/t123-transport-hub-guide).

### Route data

The [centreline data](src/centreline.js) is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Routing by [OSRM on the FOSSGIS server](https://map.project-osrm.org/about.html). [Fix the map](https://www.openstreetmap.org/fixthemap).

The game includes the route and makes no map requests while playing. To review a newer alignment, save the [full GeoJSON route response](https://routing.openstreetmap.de/routed-car/route/v1/driving/144.970791,-37.835025;144.931949,-37.819994;144.85153,-37.67060?geometries=geojson&overview=full&steps=true) as `build/mel.json`. From this directory run `python3 import-route.py build/mel.json > build/centreline.js`. Compare against the checked-in file before replacing it. The middle waypoint keeps the route on the Bolte. Map updates may move the junctions and require adjusting the distances in the leg.

## Add a leg

Append an entry in [src/legs.js](src/legs.js) with a unique id, city, endpoints and length in metres. The selector appears with two or more entries. Each leg has its own record.

- Put the first section and elevation at zero. Section rows give the metre mark, dashboard name and scenery type. Elevation rows set heights in metres and interpolate smoothly between crests.
- Supply `points` in increasing distance order as `[metres along route, metres east, metres north]` relative to the start. A separate data file needs a unique variable and an entry before `legs` in [build.cjs](build.cjs). The camera, corner guide and lateral drift all follow this alignment.
- Place signals, signs, boards, flyovers, landmarks and flights by distance. Use empty arrays for missing features. Optional `opposing` spans specify start, end and lateral offset in metres. Add scenery to [src/scenery.js](src/scenery.js) and meshes to [src/highway.js](src/highway.js). The bespoke interchange, city and cover art are Melbourne-specific.
- Use [src/race.js](src/race.js) for physics, scoring and traffic. It runs at 120 fixed steps per simulated second. Car packs keep a shared pace and leave at least one lane clear.

## Checks

From the root run `make check NAME=redshift`, then `make browser NAME=redshift` with Playwright on the Node module path and Google Chrome installed. Set `AJF_HANDLERS` to the edge handlers directory to test with the real rewrite and response headers. The browser test drives the hosted and standalone editions, including simulated gamepad, orientation and accelerometer input. The physical feel of tilt still needs checking on a device.

From this directory, `make dist` followed by `python3 ../../tools/guard.py focused node browser.cjs --frames` writes inspection scenes to the ignored build directory. The captures use staged traffic and positions.

## Credits

The starting point was AJ Fisher's [Racer demo from Web Directions Code 2013](https://github.com/ajfisher/wdc/blob/WDC13/examples/racing_car/js/racer.js) and its [2014 vibration update](https://github.com/ajfisher/wdc/blob/WDC14/examples/racing_car/js/racer.js). Redshift has original code-drawn cars, scenery and lettering, plus a 128 BPM Web Audio score. The build reuses Barlow Condensed and IBM Plex Mono from [Wrongwave's font directory](../wrongwave/src/assets/fonts/). Both SIL Open Font Licences are included in each edition.
