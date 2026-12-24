# The two regions share 80 pixels in camera space. Preserve 16-bit input
# through the blend and grade. Add a hint of grain to the viewing copy.
export_name = The Other Hand - The Reply
common = -map_metadata -1 -metadata title="The Other Hand — The Reply" \
  -metadata comment="$$(cat $(work)/credits.txt)" -colorspace bt709 \
  -color_trc bt709 -color_primaries bt709 -video_track_timescale 24000 -t 6 -threads 4
.PHONY: verify reply
$(work)/edit.done: $(work)/left.done $(work)/right.done touch/grade.ffgraph touch/finish.mk assets/air.mp3
	$(guard) build ffmpeg -hide_banner -nostdin -loglevel warning -y -filter_complex_threads 3 \
	  -threads 2 -framerate 24 -start_number 1 -i "$(work)/left/%04d.png" \
	  -threads 2 -framerate 24 -start_number 1 -i "$(work)/right/%04d.png" \
	  -i assets/air.mp3 -filter_complex "$$(cat touch/grade.ffgraph)" \
	  -map '[screen]' -map '[air]' -c:v libx264 -preset slow -crf 12 -g 24 -pix_fmt yuv420p \
	  -movflags +faststart -c:a aac -ar 48000 -b:a 224k $(common) $(work)/view.mp4 \
	  -map '[master]' -map '[room]' -c:v prores_ks -profile:v 3 -pix_fmt yuv422p10le \
	  -c:a pcm_s24le -ar 48000 $(common) $(work)/edit.mov
	mv $(work)/view.mp4 $(work)/Reply.mp4
	mv $(work)/edit.mov $(work)/Reply.mov
	touch $@

verify: $(work)/edit.done
	$(guard) focused python3 touch/test_reply.py --movie

reply: verify
	mkdir -p ../../exports
	cp $(work)/Reply.mp4 "../../exports/$(export_name).mp4"
	cp $(work)/Reply.mov "../../exports/$(export_name).mov"
	cp $(work)/Reply.blend "../../exports/$(export_name).blend"
	cp $(work)/credits.txt "../../exports/$(export_name) - credits.txt"

# The two passes should agree within the denoiser's residual. Exclude the
# outer 8 px of each crop, where the filter loses neighbours.
.PHONY: overlap
overlap: $(work)/left.done $(work)/right.done
	$(guard) build ffmpeg -hide_banner -nostdin -nostats -filter_complex_threads 2 \
	  -threads 2 -framerate 24 -start_number 1 -i "$(work)/left/%04d.png" \
	  -threads 2 -framerate 24 -start_number 1 -i "$(work)/right/%04d.png" \
	  -filter_complex "[0:v]crop=64:640:608:0,format=gbrp16le[l];[1:v]crop=64:640:8:0,format=gbrp16le[r];[l][r]ssim=stats_file=$(work)/overlap.log" \
	  -frames:v 144 -f null -
