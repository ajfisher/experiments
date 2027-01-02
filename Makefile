.NOTPARALLEL:
.DEFAULT_GOAL := help
export NAME
.PHONY: help list new gallery gallery-card check-gallery check-analytics build build-all check browser portable dev test deploy-plan

help:
	@echo 'make list | new NAME=slug | deploy-plan | gallery | check-gallery | check-analytics | gallery-card | build | build-all | check | browser | portable | dev'
	@echo 'Select one experiment with NAME=slug. build-all requires all local inputs.'

gallery:
	python3 tools/guard.py build python3 tools/collection.py gallery

check-gallery: gallery
	python3 tools/guard.py focused node tools/check-gallery.cjs

check-analytics: build
	python3 tools/guard.py focused node tools/check-analytics.cjs $(if $(NAME),--start="$$NAME")

gallery-card: gallery
	python3 tools/guard.py focused node tools/check-gallery.cjs --card

list new build build-all browser portable:
	python3 tools/collection.py $@

deploy-plan: build
	python3 tools/guard.py build python3 tools/deploy.py

test:
	python3 tools/guard.py focused node --check tools/check-analytics.cjs
	python3 tools/guard.py focused node --test tools/site-analytics.test.cjs
	python3 tools/guard.py focused python3 tools/test_collection.py
	python3 tools/guard.py focused python3 tools/test_deploy.py

check: test
	python3 tools/collection.py check

dev: build
	python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
