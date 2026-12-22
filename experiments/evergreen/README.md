# Evergreen

[Evergreen](https://experiments.ajf.io/evergreen/) is a first-person WebGL Christmas tree decorator.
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
* **Orbit** is selected for every decorating tool by default. A/D, left
  and right arrows, sideways drags and the touch stick circle the tree.
  Drag vertically to tilt. W/S or up/down moves closer or further away.
  Choose **Walk** to strafe with A/D, move with W/S and drag to look.
  The arrows and stick work in both modes. M switches modes, even mid-strand.
  Changing tools keeps your choice. Scroll to zoom and press C to centre.
* Click or tap a branch to hang a decoration. Click the ladder, use its
  button or press L to climb or descend. The ladder follows you as you
  circle. Use H or **Put ladder away** in Settings to stow it. H brings
  it back. You can also climb straight from storage with L.
* For lights or tinsel, pin two or more branches. Finish with Enter or the
  button. Escape cancels. Under Lights, open Settings and select a strand to
  adjust its bulbs, colour, brightness, pattern and speed. Some settings
  produce flickering light.
* Z undoes, Y redoes and E toggles removal. The speaker opens independent
  switches for ambience and music. Both start muted.
* Use the camera button or P to save a clean JPEG of your current view,
  including from the ladder. The picture excludes the ladder, its shadow
  and the controls. O starts a separate **Showcase** tour with pause and
  photo buttons.
* Bookmark the URL or use Share after finishing a strand. The versioned
  fragment holds room settings and up to 400 attachments, including up to
  80 pins on any strand. No account or server storage is required. Share
  the complete URL, including the hash. In the offline file send the code
  with the HTML and open the code from Share. Camera position, audio,
  graphics, movement mode, ladder position, unfinished strands and undo history
  stay local to the session.

## Download a 3D tree

While decorating or in Showcase, open **Share** and choose **Download 3D tree (.glb)**.
The browser creates `Evergreen.glb`, a self-contained binary glTF 2.0 file,
in either the hosted or offline edition. Import it into a glTF viewer or 3D editor.
The model uses metres and includes the fir, stand, skirt, ornaments, topper,
lights and tinsel. Each decoration or strand has its own named group.
The room, gift boxes, ladder and camera stay out of the model.

The export uses the compact needle sprays at every graphics setting. The bulbs
keep their colours and brightness as steady emissive materials. Reflections,
lighting and glow depend on the viewer. Keep the share link or code to continue
decorating with animated lights in Evergreen.

## Rendering and checks

The renderer uses a procedural fir, instanced decorations and cached shadows.
A room reflection probe updates after changes to the lighting. High detail
adds box-projected reflections, needle relief and a depth-tested lens pass.
On WebGL 2 in high detail, a small 3D texture stores the light reaching the
branches from the bulbs, plus soft shadows near baubles. It follows strand
colour and animation without adding a scene light per bulb. Low detail
uses a single representative bulb light. A tapered surface approximates the
branch tips for picking. Decorations scale with the tree.
The build also bakes light into an 80 × 36 × 80 grid for each room.
`bake.cjs` and the renderer share furniture positions in `src/layout.js`.
The bake traces light through simplified, fixed furniture and architecture
with two diffuse bounces. The three channels represent windows, electric
lights and fire. Scaling them separately preserves dusk, daylight, dimming
and the flickering hearth. The fourth channel measures how enclosed each
point is. The compressed grids ship inside the HTML. Only High on WebGL 2
with DecompressionStream samples this lighting and reflects the tree lights
in the windows. Moving decorations and the ladder use their own real-time
lighting and shadows.

Automatic graphics reduces render resolution under sustained load, then
reduces foliage, lights and shadow detail. High and Low override it.

Run `make check NAME=evergreen` for the project tests and hosted build. For
browser checks, install Chrome and make Playwright available as described in
the collection README, then run `make browser NAME=evergreen`. The checks
intercept hosted requests locally, exercise both path forms and run the
portable file offline. Set `EVERGREEN_PREVIEWS=1` to keep captures in the
ignored project build directory. Set `AJF_HANDLERS` to exercise the local
edge handlers. From the project directory, `make test-hash`,
`make test-light`, `make test-circle` and `make test-bake` run focused checks.
After `make dist portable`, use `make movement` for Orbit and Walk,
`make circle` for strand controls and sound,
`make photo` for ornament placement and ladder-free photography, and
`make placement` for a single placement check. `make test-glb` tests the
binary writer. After building both editions, `make glb` tests downloads for
all three heights, including an offline model with every ornament type.
Set `EVERGREEN_PREVIEWS=1` to keep the models in `build/` for inspection.

## Gallery artwork

The hosted build copies `src/share.jpg` for the gallery and link previews.
Run `make card` in this directory with Chrome and Playwright available to
recreate it from the offline renderer, title lettering and gold sprig.
The regular build uses the checked-in artwork without launching a browser.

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
