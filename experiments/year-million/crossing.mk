.NOTPARALLEL:
.DEFAULT_GOAL := metre
.PHONY: test-rail test proofs sample movie verify metre without-captions
guard = python3 ../../tools/guard.py
CLEAN ?= no
ifeq ($(CLEAN),yes)
suffix = -clean
endif
edition = $(if $(suffix), (No captions))
negative = build/metre$(suffix).h264
film = build/One-Metre$(suffix).mp4
sources = $(wildcard crossing/*.js src/*.js assets/*.webp) render.cjs ../evergreen/vendor/three.min.js \
          ../evergreen/vendor/cormorant.woff2 ../../gallery/fonts/schibsted-grotesk-latin-wght-normal.woff2
render = $(guard) build node render.cjs --crossing$(suffix)

build:
	mkdir -p build

test-rail:
	$(guard) focused node --test --test-name-pattern='metres and changes' crossing/test.cjs

test:
	$(guard) focused node --test crossing/test.cjs

.PHONY: sheet
sheet:
	@test -n "$(TIMES)" || (echo 'Specify proof times with TIMES="7 17 37"'; exit 1)
	$(guard) build magick montage $(foreach t,$(TIMES),build/$(if $(suffix),clean,metre)-$(t).jpg) -tile 3x -thumbnail 555x236 -background black -geometry +2+2 build/metre-proof$(suffix).jpg

proofs: | build
	$(render) --stills $(TIMES)

sample: | build
	$(render) --sample

$(negative): $(sources) | build
	work=$$(mktemp -d "build/metre.XXXXXX") && \
	$(render) "$$work/frames.h264" && \
	mv "$$work/frames.h264" "$@" && rmdir "$$work"

$(film): $(negative) assets/passage.mp3 assets/air.mp3 crossing/mix.ffgraph crossing.mk
	$(guard) build ffmpeg -nostdin -loglevel warning -y -probesize 16M -framerate 24 -r 24 -i "$<" \
	  -i assets/passage.mp3 -i assets/air.mp3 -filter_complex "$$(cat crossing/mix.ffgraph)" \
	  -map 0:v -map '[mix]' -c:v copy -bsf:v 'setts=ts=N/(24*TB):duration=1/(24*TB)' \
	  -c:a aac -b:a 256k -movflags +faststart -video_track_timescale 24000 \
	  -metadata title="The Other Hand — One Metre$(edition)" \
	  -metadata comment="After Year Million: Science at the Far Edge of Knowledge, edited and introduced by Damien Broderick, Atlas & Co., 2008" \
	  build/metre-mux$(suffix).mp4
	mv build/metre-mux$(suffix).mp4 "$@"

movie: $(film)

verify: movie
	CLEAN="$(CLEAN)" VERIFY_MOVIE="$(film)" $(guard) build node --test crossing/test.cjs

metre: verify
	mkdir -p ../../exports
	cp "$(film)" "../../exports/The Other Hand - One Metre$(edition).mp4"

without-captions:
	$(MAKE) -f crossing.mk metre CLEAN=yes
