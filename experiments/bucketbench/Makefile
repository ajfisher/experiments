.NOTPARALLEL:
.PHONY: dist check ready
ready: dist check
dist:
	python3 tools/guard.py build node tools/pack.cjs
check:
	python3 tools/guard.py focused node tools/check.cjs
