.NOTPARALLEL:
.PHONY: dist test check-dist portable card
export EXPERIMENT_OUTPUT ?= dist
guard = python3 ../../tools/guard.py

dist:
	$(guard) build node build.cjs

portable:
	$(guard) build node build.cjs --portable

card:
	$(guard) focused node card.cjs

test:
	$(guard) focused node --test audio.test.cjs
	$(guard) focused node --test input.test.cjs
	$(guard) focused node --test race.test.cjs
	$(guard) focused node --check browser.cjs

check-dist: dist portable
	$(guard) focused node browser.cjs
