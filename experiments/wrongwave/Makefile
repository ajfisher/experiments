.NOTPARALLEL:
.DEFAULT_GOAL := help

guard = python3 ../../tools/guard.py

.PHONY: help dist check-dist check-live portable
help:
	@echo 'make dist         Build dist/ for experiments.ajf.io/wrongwave/'
	@echo 'make check-dist   Test the hosted URLs, broadcasts and tape box locally'
	@echo 'make check-live   Compare the live site with dist/ and play through it'
	@echo 'make portable     Build ../../exports/Wrongwave FM.html for offline listening'

dist:
	$(guard) build node tools/dist.mjs

check-dist: dist
	$(guard) focused node tools/check-dist.cjs

check-live:
	$(guard) focused node tools/check-dist.cjs --live

portable:
	$(guard) build node pack.mjs

.PHONY: test
test:
	$(guard) focused node --check tools/check-dist.cjs
