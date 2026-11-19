# Wrongwave FM

Open **Wrongwave FM.html** in a browser and press **Listen live**. The offline edition in the parent folder includes the whole receiver, four station photographs, the announcers, the fonts and the scores.

Listen for one clue from each of the three announcers. Once they’re all in your field notes, you can tune the return frequency. Drag across the band for a coarse sweep, or turn the fine-tuning dial for 0.1 MHz steps. The dial also supports a scroll wheel and arrow keys. **P** plays the current station’s instrument. **R** starts or finishes a stereo WAV recording. The tape box holds your recordings and the field notes remember the clues in the browser where you listened.

When you reach the caller, **Answer call** lets you send her a few words. The radio keys your message in Morse. Listen for two bells from the last tram, then open the caller’s postcard in your field notes. Radio operators call this confirmation of contact a QSL card.

The editable receiver lives in `dist/`. Serve that directory with a static file server during development. Run `node pack.mjs` from this directory to rebuild the single-file edition.

The live score uses oscillators, sampled noise, filters, panning and feedback delays. AudioWorklet captures the line output before the speaker fader. The receiver has a ScriptProcessor fallback for browsers without worklet support. Art prompts are in [ARTWORK.md](ARTWORK.md), with the typeface licences in [the font directory](dist/assets/fonts).

The conductor, tide forecaster, switchboard clerk and caller each have an original AI voice. Their parts were generated locally as continuous takes with Qwen3-TTS VoiceDesign. Captions follow the mastered recordings, and each frequency fragment appears once its number has been spoken. Only the finished audio ships in the receiver. [Voice model](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign)
