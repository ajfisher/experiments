.NOTPARALLEL:
.DEFAULT_GOAL := help
export NAME
.PHONY: help list new build build-all check browser portable dev test

help:
	@echo 'make list | new NAME=slug | build | build-all | check | browser | portable | dev'
	@echo 'Select one experiment with NAME=slug. build-all requires all local inputs.'

list new build build-all browser portable:
	python3 tools/collection.py $@

test:
	python3 tools/guard.py focused python3 tools/test_collection.py

check: test
	python3 tools/collection.py check

dev: build
	python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
