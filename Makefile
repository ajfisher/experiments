.NOTPARALLEL:
.DEFAULT_GOAL := help
export NAME
.PHONY: help list new gallery gallery-card check-gallery build build-all check browser portable dev test deploy-plan
.PHONY: feedback-build feedback notes watch-notes check-feedback test-feedback genie-starter

help:
	@echo 'make list | new NAME=slug | deploy-plan | gallery | check-gallery | gallery-card | build | build-all | check | browser | portable | dev'
	@echo 'Select one experiment with NAME=slug. build-all requires all local inputs.'
	@echo 'Local playtesting with NAME=slug: feedback | notes [DONE=id] | watch-notes | check-feedback'
	@echo 'Export the standalone feedback starter: genie-starter'

gallery:
	python3 tools/guard.py build python3 tools/collection.py gallery

check-gallery: gallery
	python3 tools/guard.py focused node tools/check-gallery.cjs

gallery-card: gallery
	python3 tools/guard.py focused node tools/check-gallery.cjs --card

list new build build-all browser portable:
	python3 tools/collection.py $@

deploy-plan: build
	python3 tools/guard.py build python3 tools/deploy.py

test: test-feedback
	python3 tools/guard.py focused python3 tools/test_collection.py
	python3 tools/guard.py focused python3 tools/test_deploy.py

check: test
	python3 tools/collection.py check

dev: build
	python3 -m http.server 8000 --bind 127.0.0.1 --directory dist

test-feedback:
	python3 tools/guard.py focused python3 tools/feedback/test_server.py
	python3 tools/guard.py focused python3 tools/feedback/test_genie.py
	python3 tools/guard.py focused node --check tools/feedback/overlay.js

genie-starter:
	python3 tools/guard.py build python3 tools/feedback/pack_genie.py

feedback-build:
	@test -n "$$NAME" || { echo 'Supply NAME=slug'; exit 1; }
	python3 tools/collection.py build

feedback: feedback-build
	python3 tools/feedback/server.py

check-feedback: feedback-build
	python3 tools/guard.py focused python3 tools/feedback/check_browser.py

notes:
	python3 tools/feedback/notes.py

watch-notes:
	python3 tools/feedback/notes.py --watch
