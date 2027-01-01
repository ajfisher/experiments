.NOTPARALLEL:
.PHONY: hands proofs test-gesture test bake photograph study verify
guard = python3 ../../tools/guard.py
BLENDER ?= /Applications/Blender.app/Contents/MacOS/Blender
blender = $(guard) build "$(BLENDER)" --background --factory-startup -t 12 --python-exit-code 1
model = $(blender) --python study/film.py --
FRAMES ?= 3 43 157 241 357 465
WIDTH ?= 960
SAMPLES ?= 6
work = build/gesture
name = The Other Hand - The Squeeze

hands proofs:
	mkdir -p $(work)
	$(model) $@ $(WIDTH) $(SAMPLES) $(FRAMES)

test-gesture:
	$(guard) focused python3 study/test_beat.py Timing.test_double_press

test:
	$(guard) focused python3 study/test_beat.py

$(work)/Squeeze.blend: $(filter-out study/test_beat.py,$(wildcard study/*.py)) study.mk
	mkdir -p $(work)/frames
	$(model) bake 960 6

bake: $(work)/Squeeze.blend

$(work)/frames.done: $(work)/Squeeze.blend
	$(blender) "$<" -o "//frames/####" -a
	$(guard) focused python3 study/test_beat.py --frames
	touch "$@"

photograph: $(work)/frames.done

include study/finish.mk
