# Bucket Conversion Index

## Local media

The original third-party clip is kept out of Git. For a full build, put an authorised copy at `.local/bucketindex-original.mp4` in the repository root. Its SHA-256 must be `2b0da63af1dfb0a33cd5ef9cd07d17eac8b50ba0f212bc969c607064df4f6a08`. Run `make test` in this directory to exercise the scoring and SQLite API without a video.

## AWS launch

Only the hosted build offers the collection's optional Google Analytics. Its start and completion events are separate from the study checkbox. They carry no measurement of the reaction time, outcome or study identifier. The local edition has no Google tag.

Run `make build` in this folder to prepare `aws-dist/` and the local edition. The existing experiments.ajf.io distribution serves the page, two fonts, video and preview from S3. Only `/bucketindex/api/results` goes to the uncached HTTP API, Lambda and DynamoDB in Sydney. Infrastructure belongs to the ajf.io repository.

1. Confirm permission to rehost the demonstration before publishing. The source is credited below.
2. Use the appropriate AWS profile and set `EXPERIMENTS_ACCOUNT` and `EXPERIMENTS_DISTRIBUTION` to the expected account number and CloudFront distribution ID. Keep these values in local configuration.
3. From this folder, preview the upload with `bash tools/publish.sh`. When ready to go live, run `bash tools/publish.sh --publish`. It checks the account, waits for CloudFront and verifies that GET returns 545 counters. It then uploads assets first, HTML last, and requests invalidation for the study paths only. No synthetic votes are submitted. If the wait times out, check the rollout before retrying.
4. Once invalidation completes, open [the study](https://experiments.ajf.io/bucketindex) and check Results. Uncheck participation for a practice run.

To switch new page loads to personal reports, run `bash tools/publish.sh --pause`. This replaces the HTML and invalidates the study paths. Already open tabs and the API can still submit. Data and infrastructure remain intact.

## Live data

The browser sends a random identifier and a time or end-of-clip code on the first participating run. A DynamoDB transaction stores a hashed receipt separately from the aggregate counters. The app does not write IP addresses to the table. Only totals are returned. The results dialog refreshes every 15 seconds while visible. If the API is unavailable, the personal report and share image still work.

This is an informal poll. Clearing storage allows another entry. API throttling targets 30 requests per second and a burst of 60 per route across viewers. Requests, storage and video transfer can incur charges. Throttling does not cap spend.

## Local versions

Open `dist/index.html` beside demo.mp4 for personal results without a server. For local development only, Node 24 can run `node server/index.cjs` at [localhost](http://127.0.0.1:8080/bucketindex/). Its SQLite database stores an ID and time locally and is independent of AWS. Never upload the whole working folder.

## Sources and scoring

[852dude’s original post](https://bsky.app/profile/852dude.bsky.social/post/3n4lqqdaqtc2p) is credited on the page. The clip is a local fast-start remux of that public post’s 720 × 1280 MP4 with the original audio and captions. The poster is a still at 1.53 seconds. Public availability does not establish redistribution rights. Confirm permission to host the clip before a public launch. The report uses the same generated bucket illustration as [BucketBench](../bucketbench/), based on [MultiPail photography](https://www.edgeconcepts.work/).

The timer reads media playback time. Introduction begins at 0, dustpan at 6.7, tray at 15.1, spout at 25.2, bottom grip at 32.5, markings at 39.5 and nesting at 45.9 seconds. Boundaries approximate the spoken introductions. Tick 544 denotes completion without tapping. The median excludes non-conversions. Comparisons count only strictly earlier taps. The distribution counts conversions per second and shows non-converters separately.

## Development

Edit src/ and run the following from this folder with ffmpeg, cwebp, Chrome and Playwright installed. The build verifies the SHA-256 of ../../.local/bucketindex-original.mp4 before repackaging it.

```sh
NODE_PATH="$HOME/dev/tools/node_modules" make ready
```

The resource guard serialises unit checks, packaging and browser tests. The browser check generates both preview images and uses an in-memory database. Run `make card` to update the saved card in `src/preview.png` after artwork changes. Run the additional AWS simulation with uv installed and AJF_INFRA pointing at the ajf.io checkout containing the API.

```sh
AJF_INFRA="$HOME/dev/ajf.io" NODE_PATH="$HOME/dev/tools/node_modules" make check-aws
```

Chrome intercepts all page requests locally. The check runs the edge rewrite and response handlers and replays the browser's requests through the Python Lambda using emulated DynamoDB. The tests leave production untouched.
