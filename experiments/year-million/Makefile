.NOTPARALLEL:
.PHONY: test test-edit stills sample movie portable dist check-dist
export EXPERIMENT_OUTPUT ?= dist
guard = python3 ../../tools/guard.py
sources = $(wildcard src/*.js assets/*.webp) render.cjs ../evergreen/vendor/three.min.js \
          ../evergreen/vendor/cormorant.woff2 ../../gallery/fonts/schibsted-grotesk-latin-wght-normal.woff2
film = build/The-Other-Hand.mp4

dist: build/web.mp4
	mkdir -p "$(EXPERIMENT_OUTPUT)"
	cp src/index.html src/transcript.txt "$(EXPERIMENT_OUTPUT)"
	cp assets/ice.webp "$(EXPERIMENT_OUTPUT)/poster.webp"
	cp build/web.mp4 "$(EXPERIMENT_OUTPUT)/film.mp4"

build:
	mkdir -p build

test-edit:
	$(guard) focused node --test --test-name-pattern='every frame' film.test.cjs

test:
	$(guard) focused node --test film.test.cjs
	$(guard) focused node --check render.cjs
	$(guard) focused node --check browser.cjs

stills: | build
	$(guard) build node render.cjs --stills $(TIMES)

sample: | build
	$(guard) build node render.cjs --sample

build/film.h264: $(sources) | build
	work=$$(mktemp -d "build/render.XXXXXX") && \
	$(guard) build node render.cjs "$$work/frames.h264" && \
	mv "$$work/frames.h264" "$@" && rmdir "$$work"

$(film): build/film.h264 assets/score.mp3 assets/air.mp3 Makefile
	$(guard) build ffmpeg -nostdin -loglevel warning -y -probesize 16M -framerate 24 -r 24 -i "$<" \
	  -i assets/score.mp3 -i assets/air.mp3 \
	  -filter_complex "[1:a]volume=5dB[score];[2:a]asplit=2[air][tail];[air]volume=14dB,volume='if(isnan(t),1,clip(max(26.7-t,t-32)*2,0,1))':eval=frame[fx];[tail]atrim=end=8,afade=t=out:st=5:d=3,volume=14dB,adelay=105500:all=1[cloth];[score][fx][cloth]amix=inputs=3:duration=first:normalize=0[mix]" \
	  -map 0:v -map '[mix]' -c:v copy -bsf:v 'setts=ts=N/(24*TB):duration=1/(24*TB)' \
	  -c:a aac -b:a 256k -movflags +faststart -video_track_timescale 24000 \
	  -metadata title="The Other Hand" \
	  -metadata comment="After Damien Broderick’s introduction to Year Million, Atlas & Co., 2008" \
	  build/mux.mp4
	mv build/mux.mp4 "$@"

movie: $(film)

build/web.mp4: $(film)
	$(guard) build ffmpeg -hide_banner -nostdin -loglevel warning -stats -stats_period 5 -y -threads 3 -i "$<" \
	  -c:v libx264 -threads 4 -preset fast -crf 19 -g 48 -maxrate 6500k -bufsize 13000k \
	  -movflags +faststart -c:a copy build/web-mux.mp4
	mv build/web-mux.mp4 "$@"

portable: movie build/web.mp4
	mkdir -p ../../exports
	cp "$(film)" "../../exports/The Other Hand.mp4"
	cp build/web.mp4 "../../exports/The Other Hand - Web.mp4"

check-dist: dist
	$(guard) focused node browser.cjs
