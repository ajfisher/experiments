.NOTPARALLEL:
.PHONY: dist portable test test-design test-hash check-dist
export EXPERIMENT_OUTPUT ?= dist
guard = python3 ../../tools/guard.py

dist:
	$(guard) build node build.cjs

portable:
	$(guard) build node build.cjs --portable

test-hash:
	$(guard) focused node --test --test-name-pattern='share hash' design.test.cjs

test-design:
	$(guard) focused node --test design.test.cjs

test: test-design
	$(guard) focused node --check browser.cjs
	$(guard) focused node build.cjs --check

check-dist: dist portable browser

.PHONY: browser
browser:
	$(guard) build node browser.cjs

.PHONY: preview
preview: dist
	$(guard) build node browser.cjs --preview

.PHONY: placement resize
placement resize:
	$(guard) focused node browser.cjs --$@
