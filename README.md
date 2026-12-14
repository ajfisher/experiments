# Experiments

Small games, instruments and other investigations by [AJ Fisher](https://ajfisher.me).

| Experiment | Source | What to try |
| --- | --- | --- |
| [BucketBench](https://experiments.ajf.io/bucketbench/) | [Code](experiments/bucketbench/) | Pit four AI models against a plastic bucket. |
| [Bucket Conversion Index](https://experiments.ajf.io/bucketindex/) | [Code](experiments/bucketindex/) | Time how long it takes to want one. |
| [GODBELLY](https://experiments.ajf.io/godbelly/) | [Code](experiments/godbelly/) | Steal the moon with help from your past self. |
| [Overclock](https://experiments.ajf.io/overclock/) | [Code](experiments/overclock/) | Fly over the Yarra to a synthesised score. Watch for flashing lights. |
| [Wrongwave FM](https://experiments.ajf.io/wrongwave/) | [Code](experiments/wrongwave/) | Tune into three parallel Melbournes and find the hidden caller. |

## Run locally

Use macOS or Linux with GNU Make, Python 3.10+, Node.js 24, FFmpeg with libmp3lame, and cwebp. A normal build uses no npm packages. On macOS, Homebrew provides the media tools in `ffmpeg` and `webp`.

```sh
make list
make check
make dev
```

Open [Wrongwave FM](http://127.0.0.1:8000/wrongwave/) or another experiment at its own path. The root currently lists the built folders. Ctrl-C stops the server.

**Bucket Conversion Index** uses a third-party video excluded from Git. Its [README](experiments/bucketindex/README.md) explains the local input. An ordinary checkout builds four projects and still runs the Bucket Index scoring and API tests. A missing video is reported explicitly. Use `make build-all` when a complete collection is required.

| Command | Behaviour |
| --- | --- |
| `make build` | Assemble available published and unlisted projects in a fresh root `dist/`. |
| `make build NAME=overclock` | Replace just `dist/overclock/`. Named builds also work for drafts and fail on missing inputs. |
| `make check` | Test collection behaviour, validate metadata, run project tests and build available projects. |
| `make browser` | Run each available project's hosted Chrome checks, with no production writes. |
| `make portable NAME=wrongwave` | Build the offline edition in `exports/`. Omit NAME for all available editions. |
| `make new NAME=radio-garden` | Create a draft with a minimal page, Makefile, metadata and README. |

Use `NAME=slug` to narrow browser checks, project checks, builds and exports. The collection tests always run with `make check`. Chrome checks require Google Chrome and Playwright. Install Playwright locally with `npm install --no-save --package-lock=false playwright` or set `NODE_PATH` to an existing installation. Set `AJF_HANDLERS` to the ajf.io handlers directory to exercise the edge policies in supported checks.

## Add an experiment

Keep the source in `experiments/<slug>/`. Each folder has a README, Makefile and `experiment.json`. The folder name and slug must match. Use lowercase letters, numbers and single hyphens. Set a title, description, ISO project date, type, tags and status. A published project needs a thumbnail path relative to its hosted output.

- `draft` stays out of collection builds. A named build can preview it.
- `unlisted` builds at its own path and stays out of future listings.
- `published` builds and is eligible for listing.

All committed files and their history are public, including drafts. Keep private inputs under the ignored root `.local/` directory. List their paths relative to it in `localInputs` when required for a build.

The project target `make dist` writes its hosted files, including `index.html`, to `EXPERIMENT_OUTPUT` when set. It defaults to the project's own output folder. Each project supplies a quick `test` target. Add `check-dist` for browser checks and `portable` for offline editions before including a project in those collection tasks. Use the shared guard for resource-intensive steps. The [agent instructions](AGENTS.md) cover the workflow.

## Publishing and credits

Building and checking never deploy anything. The `ajf.io` repository owns infrastructure, edge routing and the Bucket Index API. The review workflow checks the PR head in a fresh checkout without cloud credentials. Keep masters, recordings, standalone files, databases and generated build directories outside Git.

See each project's README and credits for artwork, third-party material and bundled font licences. The bucket projects use a generated illustration based on [MultiPail product photography](https://www.edgeconcepts.work/) and credit [852dude's demonstration](https://bsky.app/profile/852dude.bsky.social/post/3n4lqqdaqtc2p).
