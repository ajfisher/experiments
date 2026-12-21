# Evergreen

A first-person WebGL Christmas tree decorator. The project is a draft.
The rooms, tree and decorations render locally. Bundled textures, music and
fireplace audio work offline.

## Run

Use Node.js 24, Python 3 and Make. From the repository root run
`make build NAME=evergreen`, then serve `dist/` and open `/evergreen/`.
The slashless path works with the collection’s edge rewrite.
`make portable NAME=evergreen` writes a single offline file to
`exports/Evergreen.html`. Open it directly in a WebGL browser.

## Decorate

* Pick the alpine lodge or townhouse, a 4, 8 or 12 ft tree, and a collection.
  Start bare or edit the preview. The grab bag replaces each ornament you use.
  The bag button changes collections mid-session. In settings you can resize
  the current tree, change rooms, adjust the lighting and switch the fire off.
* Walk with WASD or the arrows. Drag to look and scroll to zoom. Click the
  ladder or press L to set it on your side of the tree and climb. Press L to
  come down. C centres the tree. Touch screens have a movement stick and
  buttons. Drag to look and tap to hang.
* Pick a decoration and click a branch. Toppers attach near the tip. For
  lights or tinsel, click two or more branches. In those tabs, A/D, the
  left and right arrows, sideways swipes and the touch stick circle the
  tree at a fixed distance. Drag vertically to tilt. W/S or up/down moves
  closer or further away on the floor. The ladder follows you as you turn.
  Switch tools to walk freely. Finish with Enter or the button. Escape
  cancels. Under Lights, open Settings and select a strand to adjust its bulbs, colour,
  brightness, pattern and speed. Some settings produce flickering light.
* Z undoes, Y redoes and E toggles removal. O starts a slow orbit with a
  pause button and a JPEG camera. The speaker opens independent switches
  for ambience and music. Both start muted.
* Bookmark the URL or use Share after finishing a strand. The versioned
  fragment holds room settings and up to 400 attachments, including up to
  80 pins on any strand. No account or server storage is required. Share
  the complete URL, including the hash. In the offline file send the code
  with the HTML and open the code from Share. Camera position, audio,
  graphics, unfinished strands and undo history stay local to the session.

## Rendering and checks

The renderer uses a procedural fir, instanced decorations, a reflection probe
of the room, cached shadows and a small pool of local lights. High detail
adds individual outer needles and a depth-tested lens pass for background
softness, highlight diffusion and film grain. A tapered
surface approximates branch tips for picking. Decorations scale with the tree.
Automatic graphics reduces render resolution under sustained load, then
reduces foliage, lights and shadow detail. High and Low override it.

Run `make check NAME=evergreen` for the project tests and hosted build. For
browser checks, install Chrome and make Playwright available as described in
the collection README, then run `make browser NAME=evergreen`. The checks
intercept hosted requests locally, exercise both path forms and run the
portable file offline. Set `EVERGREEN_PREVIEWS=1` to keep captures in the
ignored project build directory. Set `AJF_HANDLERS` to exercise the local
edge handlers. From the project directory, `make test-hash` and
`make test-circle` run focused model checks. After `make dist portable`, use
`make circle` for keyboard, touch and audio checks or
`make placement` for the single browser placement check.

## Credits

* [Three.js 0.160.1](https://www.npmjs.com/package/three/v/0.160.1) is
  vendored as the package’s unmodified classic browser library under the
  [MIT licence](vendor/LICENSE). It is included in both editions.
* [Cormorant Garamond](https://www.npmjs.com/package/@fontsource/cormorant-garamond/v/5.2.8)
  Latin 600 is bundled under the [SIL Open Font Licence](vendor/Cormorant-OFL.txt).
  Schibsted Grotesk comes from the [collection fonts](../../gallery/fonts/).
  Both editions include the licences.
* Web Audio synthesises the original score, wind and decoration sounds.
  The stereo fireplace loop uses [Fireplace wood crackling by Sadiquecat](https://freesound.org/people/Sadiquecat/sounds/707262/)
  with a lower pitch, reduced treble, compressed peaks and a crossfade.
* [Wood Floor by Dimitrios Savva](https://polyhaven.com/a/wood_floor)
  and [Snowy Hillside by Andreas Mischok](https://polyhaven.com/a/snowy_hillside)
  provide the oak grain and window views. Both textures and the fireplace
  recording are [CC0](vendor/media.txt).
