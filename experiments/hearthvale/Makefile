.NOTPARALLEL:
.PHONY: dist portable test test-life check-dist preview
export EXPERIMENT_OUTPUT ?= dist
guard = python3 ../../tools/guard.py

dist:
	$(guard) build node build.cjs

portable:
	$(guard) build node build.cjs --portable

test-life:
	$(guard) focused node --test --test-name-pattern='generations' village.test.cjs

test:
	$(guard) focused node --test motion.test.cjs
	$(guard) focused node --test activities.test.cjs
	$(guard) focused node --test play.test.cjs
	$(guard) focused node --test village.test.cjs
	$(guard) focused node --check browser.cjs

check-dist: dist portable
	$(guard) focused node browser.cjs --activities
	$(guard) focused node browser.cjs --files
	$(guard) focused node browser.cjs --memories
	$(guard) focused node browser.cjs --square
	$(guard) focused node browser.cjs --poll
	$(guard) focused node browser.cjs --neighbours
	$(guard) focused node browser.cjs

preview: dist
	$(guard) focused node browser.cjs --preview
