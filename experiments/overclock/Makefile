.NOTPARALLEL:
.DEFAULT_GOAL := help

guard = python3 ../../tools/guard.py
out = build
sources = $(sort $(wildcard src/*.js) src/bands.js)
fonts = $(wildcard assets/*.woff2 assets/*.txt)
audio = assets/overclock.mp3

.PHONY: help movie portable dist card check check-dist playthrough stills
help:
	@echo 'make dist         Build dist/ for experiments.ajf.io/overclock'
	@echo 'make card         Capture the title screen for social previews'
	@echo 'make check-dist   Test the hosted paths and playback locally'
	@echo 'make portable     Build ../../exports/Overclock.html'
	@echo 'make movie        Render build/Overclock.mp4 at 1080p60'
	@echo 'make check        Exercise desktop and touch controls'
	@echo 'make playthrough  Check sustained playback with steering and boost'
	@echo 'make stills       Render a contact set to checks/'

$(out) checks ../../exports:
	mkdir -p $@

$(out)/overclock.wav: tools/score.mjs | $(out)
	$(guard) build node tools/score.mjs $@

src/bands.js: $(out)/overclock.wav tools/bands.cjs
	$(guard) build node tools/bands.cjs $< $@

$(audio): $(out)/overclock.wav
	@if command -v lame >/dev/null; then \
		$(guard) build lame --silent -V 1 --noreplaygain --id3v2-only --tt Overclock $< $@; \
	elif command -v ffmpeg >/dev/null; then \
		$(guard) build ffmpeg -nostdin -hide_banner -loglevel error -y -i $< -c:a libmp3lame -q:a 1 -metadata title=Overclock $@; \
	else \
		echo 'Overclock needs lame or FFmpeg with libmp3lame to encode its soundtrack' >&2; exit 1; \
	fi

portable: ../../exports/Overclock.html
../../exports/Overclock.html: $(sources) $(audio) assets/boot.png $(fonts) style.css index.html tools/pack.mjs | ../../exports
	$(guard) build node tools/pack.mjs

card: $(sources) $(audio)
	$(guard) focused node tools/card.cjs

dist: $(sources) $(audio) assets/boot.png assets/overclock-card.jpg $(fonts) style.css index.html tools/dist.mjs
	$(guard) build node tools/dist.mjs

check-dist: dist | checks
	$(guard) focused node tools/acceptance.cjs --dist

# A fresh work directory keeps an interrupted stream separate from finished video.
$(out)/overclock.h264: $(filter-out src/title.js src/player.js,$(sources)) tools/stage.html tools/render.cjs tools/browser.cjs | $(out)
	work=$$(mktemp -d "$(out)/render.XXXXXX") && \
	$(guard) build node tools/render.cjs "$$work/video.h264" && \
	mv "$$work/video.h264" $@ && rmdir "$$work"

movie: $(out)/Overclock.mp4
$(out)/Overclock.mp4: $(out)/overclock.wav $(out)/overclock.h264
	$(guard) build ffmpeg -nostdin -hide_banner -loglevel warning -y -framerate 60 -r 60 -i $(out)/overclock.h264 -i $< -c:v copy -bsf:v 'setts=ts=N/(60*TB):duration=1/(60*TB)' -c:a aac -b:a 256k -movflags +faststart -metadata title=OVERCLOCK -video_track_timescale 60000 $@
	$(guard) build ffprobe -v error -count_packets -show_entries stream=codec_name,nb_read_packets,duration,r_frame_rate $@

check: portable | checks
	$(guard) focused node tools/acceptance.cjs
	$(guard) focused node tools/touch.cjs

playthrough: portable
	$(guard) focused node tools/playthrough.cjs

stills: dist | checks
	$(guard) focused node tools/stills.cjs

.PHONY: test
test:
	$(guard) focused node --check src/player.js
