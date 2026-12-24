.NOTPARALLEL:
.PHONY: dist test preview check-dist browser-full portable base pin check-assets publish-assets verify-assets fetch-assets
export EXPERIMENT_OUTPUT ?= dist
guard = python3 ../../tools/guard.py

dist:
	$(guard) build node tools/build.mjs

test:
	$(guard) focused node --test --test-concurrency=1 tools/test.mjs tools/feed.test.mjs tools/fleet.test.mjs

preview: dist
	node tools/preview.mjs

check-dist: dist fetch-assets check-assets
	$(guard) build node tools/browser.cjs

browser-full: dist fetch-assets check-assets
	$(guard) build node tools/browser.cjs --full

portable:
	@echo 'YSSY requires live aircraft and hosted map data.'

# Maintenance only. Ordinary builds never fetch, modify or publish assets.
base:
	$(guard) build uv run --no-project --with 'rasterio>=1.4,<2' --with pillow --python 3.12 python -B tools/base.py

pin:
	$(guard) build python3 tools/assets.py pin

check-assets publish-assets verify-assets fetch-assets:
	$(guard) build python3 tools/assets.py $(@:-assets=)
