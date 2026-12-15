.NOTPARALLEL:
.DEFAULT_GOAL := help

guard = python3 ../../tools/guard.py

.PHONY: help dist check-dist card portable site check
help:
	@echo 'make dist         Build dist/ for experiments.ajf.io/godbelly'
	@echo 'make check-dist   Test the S3 build locally with CloudFront routing'
	@echo 'make card         Capture a new social preview from the title screen'
	@echo 'make portable     Rebuild the offline GODBELLY.html'
	@echo 'make site         Build the root-hosted Sites edition in build/'
	@echo 'make check        Run the deterministic flight checks'

dist:
	$(guard) build node tools/dist.mjs

check-dist: dist
	$(guard) focused node checks/hosted.cjs

card: portable
	$(guard) focused node tools/card.cjs

portable:
	$(guard) build node make-portable.cjs

site:
	$(guard) build node tools/dist.mjs --site

check:
	$(guard) focused node checks/flight.cjs

.PHONY: test
test: check
