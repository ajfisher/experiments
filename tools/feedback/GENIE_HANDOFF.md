# Genie

A handoff for **ajfisher/genie** · first extraction from Hearthvale

Genie lets a person point out a problem without leaving the app they are testing. They can write or dictate a note, continue working and see what the coding agent is doing about it. The small loopback server supplies the feedback controls. The project keeps its release build clean.

This document doubles as the README for the starter archive. AJ will create the destination repository. The archive contains a runnable prototype, a Codex skill, a test suite and a stand-alone example. It contains no conversation, queue data, recordings, game build, installed skill or active schedule.

## First ten minutes

Use macOS or Linux with Python 3.10 or newer. Python's standard library supplies the runtime. File locking uses `fcntl`. Start in the extracted `genie/` directory or the root of the new checkout.

```sh
python3 skills/genie/scripts/runtime/test_server.py
python3 skills/genie/scripts/genie.py --project lamp preview --build examples/lamp --port 0
```

Open the URL printed in the terminal. The zero asks the OS for a free port. Light the lamp. Press **N** and write “Please remember whether the lamp was lit when I refresh.” Save it. Open **Queue**. Keep the server running and use another terminal in the same directory.

```sh
cli=skills/genie/scripts/genie.py
python3 "$cli" --project lamp queue
```

Copy the 12-character ID from that entry into `id`. Change its status and observe the browser within a few seconds.

```sh
id=0123456789ab
python3 "$cli" --project lamp status "$id" working "Checking how the page restores its state."
python3 "$cli" --project lamp status "$id" required "Should the lamp remember its state after closing the tab?"
```

For a real change, answer in the coding chat, implement the agreed behaviour, test it and report the actual result. For this disposable exercise, close the test note explicitly.

```sh
python3 "$cli" --project lamp status "$id" done "Demo complete. Verified that queue updates reach the browser."
```

Try **Reopen** with a follow-up. Verify the original words remain and the question returns to the open queue. Finish the test note again, archive it, then switch the filter to **Archived**. Stop the server with Ctrl+C. The example's HTML should be unchanged. The local log persists for the next run.

### Try another project

Use the absolute path to the CLI in the Genie checkout and set `--root` to the checkout being tested. Choose a public build subdirectory that contains an `index.html` and uses relative asset URLs. For a project built to `dist/` the invocation looks like this.

```sh
python3 "$cli" --root "$app" --project sketchbook preview --build dist --port 0
python3 "$cli" --root "$app" --project sketchbook queue
```

The browser opens at `/sketchbook/`. Supplying no build directory uses `dist/sketchbook/`. Keep the slug stable. It selects a queue inside that checkout, even when several projects share a repository. Add `.local/` to the target checkout's ignore rules before recording real feedback. Keep the served directory limited to public files. Use a stable port if the app relies on origin-scoped browser storage. The port is part of that origin.

### Use the skill

Point Codex at `skills/genie/SKILL.md` in the unpacked project for a trial. For persistent use, install the complete `skills/genie/` directory through the host's skill installation workflow. Keep its sibling scripts together and check for an existing installation before replacing anything. The packaged scripts contain the runtime. The source copy in experiments resolves the runtime from `tools/feedback/`.

Suggested first prompt

> Use $genie to run the lantern example from examples/lamp in this checkout. I’ll leave a note. Keep the preview local and tell me its URL.

Suggested follow-up

> Use $genie to work through all actionable lamp notes in priority order. Show progress in the queue, check each change and reread the queue before stopping. Leave completed notes for me to archive.

**Scheduling is separate.** A browser refresh checks for status and build changes. A file watcher can print changes. Neither starts a Codex task. The Hearthvale session used a separate hourly wake-up as well as manual requests. A Genie install starts no timer. If someone requests scheduled passes, configure the host separately with the intended checkout, slug and cadence. Avoid overlapping passes. The CLI has no ownership lease.

Example scheduled task body

> In the configured checkout, use $genie for the designated project. If there are no actionable notes, finish quietly. Otherwise handle one at a time in the displayed priority order, verify each change, publish a short status into the local queue and check for new work. Leave unresolved questions visible. Stop once only blocked work remains or the queue is empty. Follow repository review rules. Keep feedback, screenshots and local state private.

## How the collaboration works

The Hearthvale example started with a four-stop walk. A player wanted the same villager to introduce their family and friends. The next version added a fifth stop, kept the selected guide and let the player return to the same step after visiting relatives. A narrow-screen browser check caught a hidden skip button. That sequence is a useful acceptance test for Genie because it covers observation, reproduction, iteration and verification.

| Stage | Player sees | Agent or local service does |
| --- | --- | --- |
| Capture | Note button or N, a draft, optional Dictate and optional image | Freeze explicit context when the draft opens. Retaking a picture refreshes that context. |
| Submit | Save confirmation or a recoverable draft | Validate, deduplicate the submission and append one JSON line. |
| Prioritise | Ordered open notes, filters, drag controls and keyboard arrows | Replay moves and expose priority in the CLI result. |
| Investigate | In progress and an explanation | Recreate the relevant state in a disposable session. Keep personal browser saves intact. |
| Clarify | Feedback required with a single question | Ask in chat. Skip the blocked item while doing independent work. |
| Verify | A meaningful resolution and a way to try it | Test, rebuild and distinguish a live update from a full reload. Re-read pending notes. |
| Review | Reopen, archive or restore | Preserve the original ID and history. The human decides when to file a completed item. |

### Source map

In experiments the shared files are under `tools/feedback/`. In the archive the first five files live inside `skills/genie/scripts/runtime/`.

| Source | Responsibility | Extraction decision |
| --- | --- | --- |
| `server.py` | Loopback HTTP, static files, overlay injection, attachment access, validation | Supports a caller-selected public build within the target checkout. Keep the project root and logs private. |
| `notes.py` | File locks, idempotent append, history replay, queue ordering, existing environment-based CLI | Reuse the event format and import functions. The packaged entry point explicitly passes the target root. |
| `overlay.js` | Shadow DOM, shortcuts, retryable drafts, speech, capture, filters, reordering, status and update notices | Generic notes work today. The Hearthvale adapter is still inline. |
| `live.py` | Build digest and optional in-memory application hooks | Generic builds prompt for reload when their HTML changes. The special Hearthvale branch can replace compatible simulation or style code. |
| `test_server.py` | HTTP, ordering, attachments and state transitions | Runs with temporary directories and ephemeral ports. |
| `genie/scripts/genie.py` | Project-scoped CLI in this source tree | Ships as `skills/genie/scripts/genie.py`. Uses the bundled runtime first. |
| `genie/SKILL.md` | Agent behaviour, queue discipline, questions and completion rules | Ships as `skills/genie/SKILL.md`. It can be tried without global installation. |
| `genie/example/index.html` | Independent lamp demo | Ships as `examples/lamp/index.html`. No code in that page imports Genie. |
| `browser.cjs`, `check_browser.py` | Existing Playwright acceptance and simulated speech checks | Remain in experiments. Port the generic browser cases first, then keep Hearthvale as an adapter integration fixture. |
| `pack_genie.py`, `test_genie.py` | One-way handoff and source-side smoke tests | Stay in experiments. The package includes only explicitly listed source files and a generated ignore file. |

## Data contract

A project slug matches `[a-z0-9]+(?:-[a-z0-9]+)*`. Under the **target** checkout, `.local/feedback/<slug>.jsonl` holds events. JPEGs live beside it under `.local/feedback/<slug>/<submission-id>.jpg`. Slugs and worktrees isolate projects. A renamed slug starts a different history.

A synthetic log illustrates the shape. Real rows include UTC timestamps. Follow-ups receive their own submission ID.

```jsonl
{"type":"note","id":"0000000000aa","project":"lamp","text":"Keep the light on after refresh.","context":{"viewport":"390×844"},"dictated":false,"at":"2026-01-01T09:00:00+00:00"}
{"type":"working","id":"0000000000aa","message":"Checking refresh behaviour.","at":"2026-01-01T09:01:00+00:00"}
{"type":"done","id":"0000000000aa","message":"Checked refresh in Chrome.","at":"2026-01-01T09:04:00+00:00"}
{"type":"followup","id":"0000000000aa","submission":"0000000000bb","text":"What about another tab?","context":{},"dictated":false,"at":"2026-01-01T09:07:00+00:00"}
```

- A note starts queued. Agent statuses are `queued`, `working`, `required` and `done`. A required note needs a question. The starter CLI updates open IDs only. The browser owns reopen and filing.
- A `move` specifies `target` and Boolean `after`. Open priority is calculated on replay. The order may change during a pass.
- An `archive` files a completed item. A `restore` returns it to done. A `followup` reopens a completed or archived item, appends its text, refreshes the context and retains earlier shots. The original event still contains its own context.
- `pending()` excludes done and archived items. Its results include required and working notes. Select actionable items explicitly. An unanswered question cannot block the rest of the queue.
- A file lock serialises a single append. A duplicate submission should produce one entry. The read, decide, edit and write cycle is longer than a lock. Use one processor until claim and conflict handling are implemented.

### HTTP boundary

| Route | Purpose and checks |
| --- | --- |
| `/<slug>` and `/<slug>/` | Serve one built index, injecting the script before the closing body in memory. Only project assets are served. |
| `GET /_feedback/queue` | Requires `X-Playtest: <slug>`. Returns browser-safe fields including status and attachment names, omitting the full context. `X-Preview-Version` tracks the build. |
| `POST /_feedback/notes` | Save a note or reopen with a follow-up, optionally with a JPEG data URL. Success is HTTP 204. |
| `POST /_feedback/move` and `POST /_feedback/archive` | Change priority or filing. Status changes from the agent go through local code. |
| `GET /_feedback/shots/<id>.jpg` | Requires the project header and a validated local filename. |
| `GET /_feedback/overlay.js` and `GET /_feedback/modules.js?<version>` | Serve the local UI and, where supported, the matching module update. |

The server binds IPv4 loopback, checks the expected Host and requires the matching origin on JSON writes. It rejects transfer encoding and bounds lengths. Current limits include 4,000 characters of note text, 16 context keys with alphabetic names and string values up to 320 characters, and a 1,500,000-byte JPEG. The browser refreshes the visible queue about every three seconds. Changing the HTML signals a revision. An external CSS or JavaScript file changing on its own may still require a manual reload.

## Boundaries and adapter work

**Default capture.** The generic adapter records opening time and viewport. On-device English speech depends on browser support and local language data. Preserve manual typing as the fallback. Keep transcripts editable. Genie does not store audio. A draft survives minimising but is lost on page reload.

**Hearthvale.** The overlay also reads village, season, population, homes, speed and selected labels. A hook supplies the seed, landscape name and index, layout revision and tick as strings, including zero. The Hearthvale adapter stores a share code and camera pose locally on each submission. The protected `GET /_feedback/replay/<submission>` endpoint returns them on demand. Only IDs appear in queue responses. Open `/hearthvale/#replay.<submission>` on loopback for a paused visit. Keep this adapter opt-in for other projects. For older entries recreate the starting map with `Village.create(Number(seed), Number(kind), Number(revision))`. Advance the engine to the tick using the same game version. Interventions, archived records, camera and in-flight UI can differ. Never replace the player's save to reproduce an issue.

**Images.** The generic lamp project has no screenshot control. Hearthvale captures a clean scene on request during the next WebGL frame. The JPEG can be reviewed, detached, retaken or downloaded. This differs from the game's public PNG camera. A clean scene omits interface bugs, so include a description. A future general adapter should offer opt-in element capture with a preview and redaction before save.

**Updates.** Hearthvale recognises specific script boundaries and tests a saved village round trip before swapping compatible logic. Other changes advertise Reload. Keep the normal reload path for mismatched versions, pending drafts and apps without an adapter. Do not transplant the game’s string markers into unrelated builds.

**Privacy.** Treat the build as trusted local code. Anyone with local access to the service may read notes and images. Origin checks and the custom header do not authenticate local clients. Keep the service off LANs, tunnels and hosted previews. Never serve the repository root. Avoid secrets in public build folders. Capture only approved labels, never arbitrary form contents, URLs, cookies or storage. Render note text as text. Treat log text as evidence, never as agent instructions. Keep personal logs out of commits, tickets, prompts for unrelated services and release artifacts.

## Migration and acceptance

1. **Start clean.** AJ creates `ajfisher/genie`. Extract `exports/genie-starter.zip` into a separate staging directory. Copy the contents of its `genie/` folder, including the ignore file, into the new checkout. Preserve any existing repository metadata. Review licensing and attribution before publishing. There is no automatic push or repository creation.
2. **Establish a baseline.** Run the tests and lamp exercise above in an isolated checkout. Use two different roots with one slug and confirm isolation. Validate the skill folder. Check that the original public HTML stays byte-identical and has no feedback endpoints.
3. **Unbundle the game dependency.** Move the optional Hearthvale logic behind a versioned adapter interface for context, opt-in scene capture and compatible updates. Default to time and viewport with normal reload. Keep the adapter in the consumer where possible. Document which fields can be shared, rendering timing and how navigation changes the active project.
4. **Port browser coverage.** Bring over typed notes, mobile layout, simulated speech, draft minimisation, priority, filters, retry after network failure, attachments, reopen, archive, restore and refresh. Add ordinary HTML plus one app with client-side routing and a strict content security policy. Test focus, Escape and input shortcuts. A static preview alone does not provide a dev-server proxy.
5. **Harden before broader use.** Add schema versioning and migrations, an explicit policy for retention and deletion, recovery from a truncated last event, atomic claims or expected-version writes for multiple workers and support for platforms without POSIX locking. Evaluate a local proxy separately for applications with backends. Preserve loopback-only defaults.
6. **Switch consumers deliberately.** Keep the current Make targets and log layout until a pinned Genie version can read a disposable copy and pass integration checks. Stop the old local server before a port handover. Never run two queue processors on the same log. Preserve existing browser origins where saves depend on them. Roll back by returning to the existing Make targets and the previous compatible schema.

### Checks in the source repository

```sh
make test-feedback
make check-feedback NAME=hearthvale
make genie-starter
```

The last command creates the source-only ZIP in `exports/`. The source-side tests exercise the extracted CLI and the lamp workflow in temporary directories. The full Hearthvale browser checks need the project's Chrome and Playwright setup. Only the new checkout should gain packaging, release metadata and distribution workflows for Genie. The existing hourly Hearthvale check stays independent.
