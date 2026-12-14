# BucketBench

Run `make portable` in this folder, then open `../../exports/BucketBench.html` offline. The site and the share card use a static render based on [MultiPail’s product photography](https://www.edgeconcepts.work/). The original rotation experiment is in archive/ and is excluded from the build.

## Deploy

Run `make dist` here to build `dist/index.html` and copy the saved card from `src/results.png`. Upload the social card first so the preview is available when the page goes live.

```sh
aws s3 cp dist/results.png s3://experiments.ajf.io/bucketbench/results.png --content-type image/png &&
aws s3 cp dist/index.html s3://experiments.ajf.io/bucketbench/index.html --content-type 'text/html; charset=utf-8'
```

Open [BucketBench](https://experiments.ajf.io/bucketbench/) and [its social preview](https://experiments.ajf.io/bucketbench/results.png) after uploading. The page embeds the product image, CSS and scripts. If hosting elsewhere, update og:image in src/index.html and rebuild.

The Bluesky button opens a draft. It never sends a post. Scores are scripted satire. One optional custom test and its scores travel in the URL fragment. There is no submission database.

## Rebuild and check

Run from this directory with Node, Python 3, cwebp, Chrome and Playwright installed. For AJ’s local dependencies and CloudFront handlers use

```sh
NODE_PATH="$HOME/dev/tools/node_modules" AJF_HANDLERS="$HOME/dev/ajf.io/code/handlers" make ready
```

The browser checks generate a fresh 1200 × 630 share image in dist/ and a printable paper in checks/. Run `make card` to update the versioned card after artwork changes. They intercept hosted requests locally and exercise the URL rewrites and security headers without contacting production. Only deploy after a successful exit.
