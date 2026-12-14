.NOTPARALLEL:
.PHONY: ready test build check
ready: test build check
test:
	python3 tools/guard.py focused node tools/test.cjs
build:
	python3 tools/guard.py build node tools/build.cjs
check:
	python3 tools/guard.py focused node tools/check.cjs

.PHONY: check-aws
check-aws:
	python3 tools/guard.py focused uv run --no-project --with 'moto[dynamodb]>=5.0,<6' node tools/check-aws.cjs
