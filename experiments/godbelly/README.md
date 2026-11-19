# GODBELLY

Open **GODBELLY.html** in a browser and choose **Launch heist**. The file includes the game, artwork, fonts, and synthesizer. It works offline.

A god ate the moon. Fly through four organs, intercept Luna in the vault, and tow it back into orbit. A rewind gives you up to three seconds back. Your echo keeps flying the discarded route and can score the other half of a fork.

| Action | Control |
| --- | --- |
| Steer | WASD, arrow keys, or drag with a mouse or finger |
| Boost through a spore | Hold Shift or the Boost button |
| Rewind | Space or the Rewind button |
| Pause or resume | Esc or P |
| Toggle sound | M |

Fly Again repeats the same course. Launching from the title screen rolls a fresh one. Personal best and sound preference are saved in the browser when storage is available.

The editable static site is in `dist/`. Run `node make-portable.cjs` after editing it to regenerate the offline edition. The deterministic flight checks run with `node checks/flight.cjs`. Artwork and type credits are in [CREDITS.md](CREDITS.md).
