# Redshift

A six-minute airport run through Melbourne. Clear the green lights on Kings Way, take the long left onto the Bolte, duck into the Sound Tube and follow the planes home. The clock starts on green. The fastest time for each leg stays in this browser when local storage is available.

## Play

Run `make portable NAME=redshift` at the repository root and open **exports/Redshift.html**. The file includes the game, lettering, typefaces, original artwork and synthesised soundtrack. It runs offline.

For the hosted edition, use `make dev NAME=redshift` at the root and open [localhost:8000/redshift/](http://localhost:8000/redshift/). The draft stays out of the gallery and the ordinary production build. Both `/redshift` and `/redshift/` work with the site's directory rewrite.

| Input | Steer | Accelerate | Brake | Pause |
| --- | --- | --- | --- | --- |
| Keyboard | A / D or left / right | W or up | S or down | P or Esc |
| Touch | Hold left / right | Hold Gas | Hold Brake | Pause button |
| Tilt | Roll the phone | Automatic | Hold Brake | Pause button |
| Standard gamepad | Left stick or D-pad | RT or A | LT or B | Start |

Use **Controls → Enable tilt** while holding the phone level in your preferred driving position. Allow motion access if prompted. Use **Re-centre** to change that position. Try HTTPS on a phone if the browser blocks motion readings. Touch controls stay available. **M** toggles sound, **F** toggles fullscreen where available and **Enter** starts a run. The display includes fast movement and bright effects. Reduced motion disables the rolling crash, camera vibration and speed lines.

Pass a car for 100 points. Get close at 150 km/h or more for 500 instead. Chain those within five seconds to build a multiplier up to 5×. Extra points accrue with distance and speed. An impact costs momentum and breaks the chain. Recovery gives you a brief window to steer clear. There are no pickups.

## The Melbourne leg

The 26.8 km course is an arcade interpretation. The order of junctions and landmarks follows the drive. Bends, grades, widths and distances are hand-authored. The three playable lanes stay continuous through ramps and interchanges. Green lights are part of the scenery. The maximum speed is 318 km/h. A scripted clean run through traffic takes about 5 minutes 8 seconds, leaving room for braking and recovery.

- Kings Way at Albert Road → West Gate Freeway → CityLink's looping Bolte ramp
- Bolte Bridge → Docklands → Flemington Sound Tube → Melbourne Gateway
- Royal Park → Moonee Ponds Creek → Tullamarine Freeway → Essendon Fields
- M80 flyovers → Naarm Way → Melbourne Airport T123 drop-off

Route references include [Linkt's CityLink map](https://www.linkt.com.au/using-toll-roads/about-toll-roads/citylink), the architects' descriptions of [Bolte Bridge](https://dentoncorkermarshall.com/projects/bolte-bridge/) and [Melbourne Gateway and Sound Tube](https://dentoncorkermarshall.com/projects/melbourne-gateway-sound-tube/), and [Melbourne Airport's approach guide](https://www.melbourneairport.com.au/t123-transport-hub-guide).

## Add a leg

Append an entry in [src/legs.js](src/legs.js) with a unique id, city, endpoints and length in metres. The selector appears with two or more entries. Each leg has its own record.

- Put the first section and elevation at zero. Section rows give the metre mark, dashboard name and scenery type. Elevation rows set heights in metres and interpolate smoothly between crests.
- Specify non-overlapping bends in order with start, end and signed intensity. Positive turns right. The same bend affects road projection and lateral drift.
- Place signals, signs, boards, flyovers, landmarks and flights by distance. Use empty arrays for missing features. New scenery can be drawn in [src/scenery.js](src/scenery.js) and placed by [src/drive.js](src/drive.js). The skyline and cover are currently Melbourne-specific.
- Use [src/race.js](src/race.js) for physics, scoring and traffic. It runs at 120 fixed steps per simulated second. Car packs keep a shared pace and leave at least one lane clear.

## Checks

From the root run `make check NAME=redshift`, then `make browser NAME=redshift` with Playwright on the Node module path and Google Chrome installed. Set `AJF_HANDLERS` to the edge handlers directory to test with the real rewrite and response headers. The browser test drives the hosted and standalone editions, including simulated gamepad and orientation events. The physical feel of tilt still needs checking on a device.

From this directory, `make dist` followed by `python3 ../../tools/guard.py focused node browser.cjs --frames` writes inspection scenes to the ignored build directory. The captures use staged traffic and positions.

## Credits

The starting point was AJ Fisher's [Racer demo from Web Directions Code 2013](https://github.com/ajfisher/wdc/blob/WDC13/examples/racing_car/js/racer.js) and its [2014 vibration update](https://github.com/ajfisher/wdc/blob/WDC14/examples/racing_car/js/racer.js). Redshift has original code-drawn cars, scenery and lettering, plus a 128 BPM Web Audio score. The build reuses Barlow Condensed and IBM Plex Mono from [Wrongwave's font directory](../wrongwave/src/assets/fonts/). Both SIL Open Font Licences are included in each edition.
