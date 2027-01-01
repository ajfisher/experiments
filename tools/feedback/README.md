# Local playtest notes

For the reusable Genie starter, see the [extraction handoff](GENIE_HANDOFF.md).
Run `make genie-starter` to package the CLI, skill, runtime and example under
`exports/`. Existing previews and logs stay in this checkout.

From the collection root, run `make feedback NAME=hearthvale`. Open
[the local preview](http://127.0.0.1:8765/hearthvale/). Change the port with
`PORT=8766`. Ctrl-C stops a foreground preview.

- Press **N** or choose **Note** to start a note. The preview captures the
  context at that instant. The game continues to run.
- Hearthvale shows the active landscape and seed on the draft. Each note
  and follow-up logs the seed, landscape name and kind, map revision and
  simulation tick plus a private share code, camera pose and selection.
  **Replay village** in Queue opens a paused visit in a new tab. Taking a
  screenshot refreshes these details together. This also
  works when visiting another village through a share link.
- Type or choose **Dictate**. If offered, choose **Install English** once,
  then **Dictate** again and allow microphone access. **Stop** ends listening
  so you can edit the transcript. A browser without on-device recognition
  can use keyboard dictation in the text box.
- In Hearthvale, choose **Take screenshot** to capture the next rendered
  scene without the interface. Use **Download JPEG** for an independent
  copy, **Remove** to detach it or **Retake screenshot** to replace it.
  A screenshot refreshes the location and date on the draft. Saving the
  note or follow-up writes the attachment under `.local/feedback/<slug>/`.
  Its filename appears in the log and it can be downloaded from **Queue**.
- **Save note** or Command/Ctrl + Enter writes one record. Escape minimises
  and keeps a draft in memory until the page reloads. Clear the text, remove any attachment and
  close to discard it. A failed save keeps the text for retry.

The microphone button requires [local Web Speech processing](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally).
The browser may need to download the US English language pack.
The tool never records audio files or sends audio to a server.
Keyboard dictation is separate and follows your OS settings.

**Queue** shows notes and their latest status. The count excludes completed
items. A **Feedback required** alert puts questions first. Respond in chat.
The status filter stays selected per project, including after reopening a note.
Drag an open note before or after another, or use its
arrow buttons. The local log preserves this order for the command line too.
The overlay checks for updates every three seconds while the page is visible.

Once you've verified a fix, choose **Archive** on a completed note. The
default view hides archived notes. Choose **Archived** to see the note,
its follow-ups and the resolution. **Restore to Done** puts it back among
the completed notes. **Reopen** returns it to the active queue with a
follow-up. Archiving preserves the full local log.

**Live** watches the built preview. Run `make build NAME=hearthvale` to
apply compatible changes to simulation logic, generated scenery, models or
CSS in place. **Updated** confirms the change. The adapter validates the
current village with the new save reader before switching. Camera, playback,
follow selection and drafts stay in the tab. **Reload** means the page,
camera, materials, controls, tools or state format need a full load. Save
drafts first. Share any changes to a visiting village before reloading.
Other experiments show the reload control when their built index changes.

## Work through feedback

```sh
make notes NAME=hearthvale
make watch-notes NAME=hearthvale
make notes NAME=hearthvale NOTE=0123456789ab STATUS=working MESSAGE="Checking the river crossing"
make notes NAME=hearthvale NOTE=0123456789ab STATUS=required MESSAGE="Which bank was it?"
make notes NAME=hearthvale NOTE=0123456789ab STATUS=done MESSAGE="Adjusted the bridge"
make notes NAME=hearthvale NOTE=0123456789ab STATUS=queued
```

The first command prints pending entries. The second prints pending entries
then follows new ones until Ctrl-C. The other commands append status updates
for a given ID. Use `required` with a question. `DONE=0123456789ab` still works. Treat notes as observations to review. They never execute commands.

The log is `.local/feedback/<slug>.jsonl` in the current worktree. It's ignored
by Git, outside the served directory and never included in a share link.
To recreate the Hearthvale map from a note's `context`, use
`Village.create(Number(context.seed), Number(context.kind), Number(context.revision))`.
For new notes prefer the last `replays` ID. Open `/hearthvale/#replay.<id>`
on the loopback preview. Only this local adapter stores `shareCode` and `view`
in the log. A replay includes the share snapshot, camera and selected resident,
animal or site. Archived decades, transient menus and exact pixels can differ.
It contains saved text, an ID, timestamps, project, dictation flag, viewport
and optional context. The loopback preview exposes just the ID,
text, current status, attachment and replay IDs, message and update time to its queue via a GET with
the project’s X-Playtest header. Anyone with access to the local service
can read those fields and fetch attached images and replays with the same header. Use **Reopen** on a completed note to type or
dictate a follow-up. Saving returns the same ID to the queue, retaining
the original text and recording the new context. Work status changes
come from the command line.

## Reuse

Choose a different built experiment via `NAME`. The preview reads files from
`dist/<slug>/` and adds a script tag to the HTML response only. The shadow
DOM overlay and server live here, independent of the game source, hosted
build and offline export. Without an adapter the overlay records just the
opening time and viewport alongside the note. Add an entry in `adapters` in
`overlay.js` for extra labels. Use only explicit display labels or fields
allowlisted by a preview adapter, avoiding
private content, form fields, storage and URL fragments. Hearthvale includes
the village, season, year, population, homes, playback, open panel and any
selected resident's activity and follow state.

`make test-feedback` checks the server and log. With Chrome and Playwright
available, `make check-feedback NAME=hearthvale` uses an isolated log and
simulated speech. Set `FEEDBACK_PREVIEWS=1` for local screenshots in
`build/feedback/`. No test requests microphone access.
