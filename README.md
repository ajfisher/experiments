# Experiments

Small games, instruments and other investigations by [AJ Fisher](https://ajfisher.me).

| Experiment | Source | What to try |
| --- | --- | --- |
| [BucketBench](https://experiments.ajf.io/bucketbench/) | [Code](experiments/bucketbench/) | Pit four AI models against a plastic bucket. |
| [Bucket Conversion Index](https://experiments.ajf.io/bucketindex/) | [Code](experiments/bucketindex/) | Time how long it takes to want one. |
| [Cabin Loops](https://experiments.ajf.io/cabin-loops/) | [Code](experiments/cabin-loops/) | Layer synth loops and take the beat offline. |
| [GODBELLY](https://experiments.ajf.io/godbelly/) | [Code](experiments/godbelly/) | Steal the moon with help from your past self. |
| [Hearthvale](https://experiments.ajf.io/hearthvale/) | [Code](experiments/hearthvale/) | Follow a medieval villager to work, meet their family and watch the village change over multiple generations. |
| [Overclock](https://experiments.ajf.io/overclock/) | [Code](experiments/overclock/) | Fly over the Yarra to a synthesised score. Watch for flashing lights. |
| [Wrongwave FM](https://experiments.ajf.io/wrongwave/) | [Code](experiments/wrongwave/) | Tune into three parallel Melbournes and find the hidden caller. |
| [YSSY](https://experiments.ajf.io/yssy/) | [Code](experiments/yssy/) | Follow live flights into Sydney Airport or fly under the Harbour Bridge. |

## Run locally

Use macOS or Linux with GNU Make, Python 3.10+ and Node.js 24. A normal build uses no npm packages. The collection build and GitHub Actions use `lame` for Overclock's MP3 and `cwebp` for BucketBench. On macOS, install both with `brew install lame webp`.

Overclock can also use an existing FFmpeg with libmp3lame if `lame` is missing. Only the optional Overclock movie and the local Bucket Conversion Index video build require FFmpeg.

```sh
make list
make check
make dev
```

Open the [gallery](http://127.0.0.1:8000/) or go directly to [Wrongwave FM](http://127.0.0.1:8000/wrongwave/). Ctrl-C stops the server.

**Bucket Conversion Index** uses a third-party video excluded from Git. Its [README](experiments/bucketindex/README.md) explains the local input. An ordinary checkout skips the video build and still runs the Bucket Index scoring and API tests. A missing video is reported explicitly. Use `make build-all` when a complete collection is required.

| Command | Behaviour |
| --- | --- |
| `make deploy-plan` | Build locally and print the upload order and cache paths. No AWS credentials or writes. |
| `make gallery` | Build the homepage, JSON and gallery assets in `build/gallery/` using existing hosted experiment URLs. |
| `make check-gallery` | Exercise the standalone gallery in Chrome with local routing and artwork. |
| `make check-analytics` | Check consent, events and both public URL forms locally. Use `NAME=slug` to exercise one project's actual start control. |
| `make gallery-card` | Capture the gallery social preview in `gallery/share.jpg`. Rebuild the gallery to include it. |
| `make build` | Assemble the gallery and available published and unlisted projects in a fresh root `dist/`. |
| `make build NAME=overclock` | Replace just `dist/overclock/`. Named builds also work for drafts and fail on missing inputs. |
| `make check` | Test collection behaviour, validate metadata, run project tests and build available projects. |
| `make browser` | Run each available project's hosted Chrome checks, with no production writes. |
| `make portable NAME=wrongwave` | Build the offline edition in `exports/`. Omit NAME for all available editions. |
| `make new NAME=radio-garden` | Create a draft with a minimal page, Makefile, metadata and README. |

Use `NAME=slug` to narrow browser checks, project checks, builds and exports. The collection tests always run with `make check`. Chrome checks require Google Chrome and Playwright. Install Playwright locally with `npm install --no-save --package-lock=false playwright` or set `NODE_PATH` to an existing installation. Set `AJF_HANDLERS` to the ajf.io handlers directory to exercise the edge policies in supported checks.

## Experiment analytics

The gallery and hosted projects share the blog's GA4 web stream. The **Experiments · Reach, starts and outcomes** exploration groups activity by `experiment_slug`. Read **Starts per 100 views** on each project row. The gallery has no start action. **People by action** counts distinct users, while **Action counts** includes repeated shares and downloads. **Discovery** separates entry route from session source. **Launch week** uses days 1–7 from the catalogue date in Melbourne, within the selected report dates.

Google Analytics loads on the production host after opt-in. Change the choice in the gallery footer. Global Privacy Control, Do Not Track, local previews, embedded frames, offline visits and portable editions stay out. Counts therefore cover a subset of traffic. CloudFront separately records requests, including automated traffic, on the hosting side.

* `experiment_select` records the destination of a gallery card or blog link. The blog uses its own existing Google tag. Both sites suppress referrers. A normal gallery click stores the destination slug and timestamp in the tab. The matching project records that selection once on arrival within 30 seconds. Opening in another tab or blocking storage uses a best-effort click event instead. Blog attribution can be inferred from the cross-domain linker.
* `experiment_start` and `experiment_complete` each fire at most once per measured page load. A completion requires an observed start. Open-ended projects have no completion event.
* `experiment_download` counts a requested download. `experiment_share` counts a successful clipboard write or opening a social composer. Neither verifies what someone did afterwards.

| Project | First action | Completion |
| --- | --- | --- |
| BucketBench | Run the benchmark | Results ready |
| Bucket Conversion Index | Video plays | Report appears |
| Cabin Loops | Playback starts | — |
| Evergreen | Start decorating or edit a tree | Open showcase |
| Godbelly | Launch a flight | Win |
| Hearthvale | Enter a village or interact with a restored one | — |
| Overclock | Playback starts | Reach the end |
| Redshift | Start a run | Finish a leg |
| Redshift 3D | Take control of playback, comparison or camera | — |
| Wrongwave | Start the receiver | Discover the return station |
| YSSY | Choose a starting mode | — |

For a new project, call `globalThis.experimentAction?.('start')` at the first meaningful action. Use `complete`, `download` or `share` where applicable. Pass only the action. Never send scores, uploaded files, IDs, saved state or full URLs. The build adds the loader to hosted indexes. Keep it out of project source templates and portable files.

The browser check intercepts requests locally. By default it stubs the Google script. Set `GA_TAG_FIXTURE` to a local copy of the public Google tag to verify batched requests too. The YSSY start test uses the same local scene packs as its browser check. Bucket Index requires the local video and still follows its [manual release procedure](experiments/bucketindex/README.md#aws-launch).

## Add an experiment

Keep the source in `experiments/<slug>/`. Each folder has a README, Makefile and `experiment.json`. The folder name and slug must match. Use lowercase letters, numbers and single hyphens. Set a title, description, ISO project date, type, tags and status. A published project needs a thumbnail path relative to its hosted output.

- `draft` stays out of collection builds. A named build can preview it.
- `unlisted` builds at its own path and stays out of the gallery and JSON.
- `published` builds and appears in the gallery.

All committed files and their history are public, including drafts. Keep private inputs under the ignored root `.local/` directory. List their paths relative to it in `localInputs` when required for a build.

The project target `make dist` writes its hosted files, including `index.html`, to `EXPERIMENT_OUTPUT` when set. It defaults to the project's own output folder. Each project supplies a quick `test` target. Add `check-dist` for browser checks and `portable` for offline editions before including a project in those collection tasks. Use the shared guard for resource-intensive steps. The [agent instructions](AGENTS.md) cover the workflow.

## Gallery

Edit the template, styles and browser behaviour in `gallery/`. The Python renderer in `tools/gallery.py` reads project metadata. The static page works without JavaScript. A script adds filters, a list view, a light theme and the waveform. Tap the waveform to remix it or use the play and stop control to toggle the slow drift. Reduced motion starts the waveform stopped. Filter and view state travel in the URL, for example `/?topic=sound&view=list`.

- The gallery opens on **All**, with featured projects first. Within each group, newer dates come first and slugs break ties.
- Set `featured` to `true` to include an experiment in [Featured](https://experiments.ajf.io/?topic=featured). New projects default to `false`. The filter appears when at least one published project is featured. A tag named `featured` has no effect on this selection.
- Add any of `sound`, `games`, `visuals` and `satire` to `tags` to include the project in those filters. Other tags are preserved in the feed.
- Set `timeline` to `true` to opt a published project into `/experiments.json`. This is independent of featuring. New projects default to off. Version 1 contains a numeric `version` and an `experiments` array ordered by date, newest first. Each entry has a stable `slug`, `title`, ISO `date`, `excerpt`, absolute `url` and `image`, `type` and `tags`. No local input paths are exported.

Named builds only replace the chosen project. Use a full build to refresh the local gallery. Published experiments missing local media still link to the hosted edition. The standalone gallery always uses hosted links, so publish the corresponding experiment and thumbnail before listing it.

Recreate the share image with `make gallery-card` when changing the featured artwork, especially before removing an entry.

The gallery uses Schibsted Grotesk and Bitter from AJ's 2026 slide theme. Their SIL Open Font Licences are bundled in [gallery/fonts](gallery/fonts/).

## Publishing from GitHub

**A push to main releases the site.** This includes the merge that installs the
[Publish experiments workflow](.github/workflows/publish.yml). There is no second
approval. Use a PR to review both the code and the planned uploads before merging.

### One-time setup

1. Apply the reviewed GitHub OIDC provider and deploy role from the infrastructure
   repository. The role trusts only this repository's immutable main branch identity.
2. In this repository's Actions secrets, set `EXPERIMENTS_ROLE_ARN` to the role ARN
   and `EXPERIMENTS_DISTRIBUTION` to the experiments.ajf.io CloudFront distribution ID.
   The workflow exchanges its GitHub identity for temporary AWS credentials.
3. Merge the workflow last and watch the first run under Actions. Keep branch
   identity intact if changing the workflow. Adding a GitHub environment changes
   the OIDC subject.

### What goes live

The [review workflow](.github/workflows/review.yml) runs tests, builds and stages
the site without AWS credentials. PRs stop there. On main, a separate runner
downloads that run's static files, checks the commit is still current, and
assumes the publishing role. Production runs are serialised.

- Published and unlisted projects ship under their own paths. Drafts stay out.
- Anything with `localInputs` stays under manual management, even if the input
  exists locally. For a published manual project, its live page and thumbnail
  must respond before the first upload. Publish those separately before listing
  a new one. The Bucket Index video, poll and API stay untouched.
- Assets upload first, followed by project HTML, `experiments.json`, then the
  homepage. The workflow invalidates the gallery paths and the released project
  paths, waits for CloudFront and compares the served homepage, feed and project
  pages (both slash variants) to the artifact.
- There is no deletion step. Removing a listing or changing its slug does not
  remove the old URL. Arrange removals separately.

### Recovery

Uploads are sequential. An interrupted run can leave a partial release. After
correcting a transient issue, run **Publish experiments** on main again to
republish the current revision. To roll back code, merge a revert PR. A rerun of
an older commit cannot overwrite a newer main revision. Check the logs for the
last successful upload or verification. The **Collection review** workflow can
be run separately for a credential-free rehearsal.

## Credits

Building and checking never deploy anything. The `ajf.io` repository owns infrastructure, edge routing and the Bucket Index API. The review workflow checks the PR head in a fresh checkout without cloud credentials. Keep masters, recordings, standalone files, databases and generated build directories outside Git.

See each project's README and credits for artwork, third-party material and bundled font licences. The bucket projects use a generated illustration based on [MultiPail product photography](https://www.edgeconcepts.work/) and credit [852dude's demonstration](https://bsky.app/profile/852dude.bsky.social/post/3n4lqqdaqtc2p).
