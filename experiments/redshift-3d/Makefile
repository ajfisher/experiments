.NOTPARALLEL:
.PHONY: dist portable test card check-dist
export EXPERIMENT_OUTPUT ?= dist
guard = python3 ../../tools/guard.py

dist:
	$(guard) build node build.cjs

portable:
	$(guard) build node build.cjs --portable

test:
	$(guard) focused node --test viewer.test.cjs
	$(guard) focused node --check browser.cjs

card:
	$(guard) focused node card.cjs

check-dist: dist portable
	$(guard) focused node browser.cjs
