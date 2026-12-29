# Local playtest notes

From the collection root, run `make feedback NAME=hearthvale`. Open
[the local preview](http://127.0.0.1:8765/hearthvale/). Change the port with
`PORT=8766`. Ctrl-C stops a foreground preview.

- Press **N** or choose **Note** to start a note. The preview captures the
  context at that instant. The game continues to run.
- Type or choose **Dictate**. If offered, choose **Install English** once,
  then **Dictate** again and allow microphone access. **Stop** ends listening
  so you can edit the transcript. A browser without on-device recognition
  can use keyboard dictation in the text box.
- **Save note** or Command/Ctrl + Enter writes one record. Escape minimises
  and keeps a draft in memory until the page reloads. Clear the text and
  close to discard it. A failed save keeps the text for retry.

The microphone button requires [local Web Speech processing](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally).
The browser may need to download the US English language pack.
The tool never records audio files or sends audio to a server.
Keyboard dictation is separate and follows your OS settings.

## Work through feedback

```sh
make notes NAME=hearthvale
make watch-notes NAME=hearthvale
make notes NAME=hearthvale DONE=0123456789ab
```

The first command prints pending entries. The second prints pending entries
then follows new ones until Ctrl-C. The third appends a resolution for the
given ID. Treat notes as observations to review. They never execute commands.

The log is `.local/feedback/<slug>.jsonl` in the current worktree. It's ignored
by Git, outside the served directory and never included in a share link.
It contains saved text, an ID, timestamps, project, dictation flag, viewport
and optional context. The preview has no HTTP endpoint for reading notes.

## Reuse

Choose a different built experiment via `NAME`. The preview reads files from
`dist/<slug>/` and adds a script tag to the HTML response only. The shadow
DOM overlay and server live here, independent of the game source, hosted
build and offline export. Without an adapter the overlay records just the
opening time and viewport alongside the note. Add an entry in `adapters` in
`overlay.js` for extra labels. Use only explicit display labels, avoiding
private content, form fields, storage and URL fragments. Hearthvale includes
the village, season, year, population, homes, playback, open panel and any
selected resident's activity and follow state.

`make test-feedback` checks the server and log. With Chrome and Playwright
available, `make check-feedback NAME=hearthvale` uses an isolated log and
simulated speech. Set `FEEDBACK_PREVIEWS=1` for local screenshots in
`build/feedback/`. No test requests microphone access.
