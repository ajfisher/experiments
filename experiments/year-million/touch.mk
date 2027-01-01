.NOTPARALLEL:
.PHONY: fetch prepare proof bake
guard = python3 ../../tools/guard.py
BLENDER ?= /Applications/Blender.app/Contents/MacOS/Blender
blender = $(guard) build "$(BLENDER)" -b --factory-startup -t 10 --python-exit-code 1
shoot = $(blender) -P touch/take.py --
work = build/touch
FRAMES ?= 26 99
WIDTH ?= 900
SAMPLES ?= 8

fetch:
	$(guard) build python3 touch/source.py --fetch

prepare:
	mkdir -p $(work)/left $(work)/right $(work)/probe
	$(guard) focused python3 touch/source.py

proof: prepare
	$(shoot) proof $(WIDTH) $(SAMPLES) $(FRAMES)

$(work)/Reply.blend: $(filter-out touch/test_%.py touch/window.py,$(wildcard touch/*.py)) | prepare
	$(shoot) bake 1280 20

bake: $(work)/Reply.blend

.PHONY: test-gesture test-asset test probe photograph
test-gesture:
	$(guard) focused python3 touch/test_reply.py Timing.test_timing
test-asset:
	$(guard) focused python3 touch/test_reply.py Assets.test_unverified_file_stays_out_of_cache
test:
	$(guard) focused python3 touch/test_reply.py
probe: $(work)/Reply.blend touch/window.py
	$(blender) "$<" -P touch/window.py -o "//probe/####" -f 99 -- right
	$(guard) focused python3 touch/test_reply.py --probe

$(work)/%.done: $(work)/Reply.blend touch/window.py
	$(blender) "$<" -P touch/window.py -o "//$*/####" -a -- $*
	$(guard) focused python3 touch/test_reply.py --frames $*
	touch "$@"

photograph: $(work)/left.done $(work)/right.done

include touch/finish.mk
