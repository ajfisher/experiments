.NOTPARALLEL:
.PHONY: ready test build check dist check-dist portable card
ready: test check
test:
	python3 ../../tools/guard.py focused node tools/test.cjs
build:
	python3 ../../tools/guard.py build node tools/build.cjs
check: build
	python3 ../../tools/guard.py focused node tools/check.cjs

.PHONY: check-aws
check-aws: build
	python3 ../../tools/guard.py focused uv run --no-project --with 'moto[dynamodb]>=5.0,<6' node tools/check-aws.cjs

check-dist: check
card: check
	cp dist/preview.png src/preview.png
dist: build
portable: build
	mkdir -p ../../exports/bucketindex
	cp dist/index.html dist/demo.mp4 dist/preview.png ../../exports/bucketindex/
