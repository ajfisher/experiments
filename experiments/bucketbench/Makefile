.NOTPARALLEL:
.PHONY: dist check ready portable check-dist card
ready: check
portable: dist
	mkdir -p ../../exports
	cp dist/index.html ../../exports/BucketBench.html
dist:
	python3 ../../tools/guard.py build node tools/pack.cjs
check: portable
	python3 ../../tools/guard.py focused node tools/check.cjs

check-dist: check
card: check
	cp dist/results.png src/results.png

.PHONY: test
test:
	python3 ../../tools/guard.py focused node --check src/app.js
