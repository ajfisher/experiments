# The title is set at 3× size, then reduced before blending into the moving water.
fonts ?= /System/Library/Fonts/Supplemental
$(work)/credit.png: study/finish.mk
	mkdir -p $(work)
	$(guard) focused magick -limit thread 2 -size 2880x1224 xc:none \
	  -gravity NorthEast -fill '#fff4e0' \
	  -font "$(fonts)/Georgia Italic.ttf" -pointsize 61 \
	  -annotate +121+1002 'After Year Million' \
	  -font "$(fonts)/Georgia.ttf" -pointsize 40 \
	  -annotate +120+1090 'Introduction by Damien Broderick   ·   Atlas & Co., 2008' \
	  -resize 960x408 -depth 8 PNG32:"$@"

$(work)/Squeeze.mp4: $(work)/frames.done $(work)/credit.png assets/air.mp3 assets/passage.mp3 study/finish.mk study/finishing.ffgraph
	$(guard) build ffmpeg -hide_banner -nostdin -nostats -loglevel warning -y \
	  -filter_complex_threads 3 -framerate 24 -start_number 1 -threads 2 -i "$(work)/frames/%04d.png" \
	  -i assets/passage.mp3 -i assets/air.mp3 -loop 1 -framerate 24 -i "$(work)/credit.png" \
	  -filter_complex "$$(cat study/finishing.ffgraph)" -map '[picture]' -map '[sound]' \
	  -t 20 -c:v libx264 -crf 14 -preset slow -pix_fmt yuv420p -threads 4 -g 48 \
	  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -video_track_timescale 24000 \
	  -movflags +faststart -c:a aac -ar 48000 -b:a 256k \
	  -metadata title="The Other Hand — The Squeeze" \
	  -metadata comment="After Damien Broderick’s introduction to Year Million: Science at the Far Edge of Knowledge, edited by Damien Broderick (Atlas & Co., 2008)." \
	  $(work)/edit.mp4
	mv $(work)/edit.mp4 "$@"

verify: $(work)/Squeeze.mp4
	$(guard) focused python3 study/test_beat.py --movie

study: verify
	mkdir -p ../../exports
	cp $(work)/Squeeze.mp4 "../../exports/$(name).mp4"
	cp $(work)/Squeeze.blend "../../exports/$(name).blend"
