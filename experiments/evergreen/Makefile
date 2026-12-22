.NOTPARALLEL:
.PHONY: dist portable test test-design test-hash check-dist
export EXPERIMENT_OUTPUT ?= dist
guard = python3 ../../tools/guard.py

dist:
	$(guard) build node build.cjs

portable:
	$(guard) build node build.cjs --portable

.PHONY: test-light
test-light:
	$(guard) focused node --test --test-name-pattern='branch light' design.test.cjs

.PHONY: test-circle
test-circle:
	$(guard) focused node --test --test-name-pattern='circle' design.test.cjs

test-hash:
	$(guard) focused node --test --test-name-pattern='share hash' design.test.cjs

test-design:
	$(guard) focused node --test design.test.cjs

.PHONY: test-bake
test-bake:
	$(guard) focused node --test bake.test.cjs

.PHONY: test-glb glb
test-glb:
	$(guard) focused node --test glb.test.cjs

glb:
	$(guard) build node browser.cjs --glb

test: test-design test-bake test-glb
	$(guard) focused node --check card.cjs
	$(guard) focused node --check browser.cjs
	$(guard) focused node build.cjs --check

check-dist: dist portable browser

.PHONY: browser
browser:
	$(guard) build node browser.cjs

.PHONY: card
card: portable
	$(guard) focused node card.cjs

.PHONY: preview
preview: dist
	$(guard) build node browser.cjs --preview

.PHONY: placement resize circle photo movement
placement resize circle photo movement:
	$(guard) focused node browser.cjs --$@
