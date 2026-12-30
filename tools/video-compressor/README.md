# Video compressor

Creates a light copy of each music video: `Title.mp4` → `Title.lite.mp4` (H.264, 480p at most, no audio, about a third of the size).

It is independent from the app and the server: they don't run it or include it, and work without it. When a lite version exists next to a video, the web client uses it for the small views.

```bash
./make-lite-videos.sh /path/to/MusicVideos
```

It runs with low priority and half of the processor cores, so other services keep working; set `THREADS=1` to use even less. Requires `ffmpeg` and Bash. The top of the script has a Docker variant. Originals are never modified, and videos that already have a lite version are skipped.

## Checking the videos

`check-videos.sh` lists the videos that may play badly and why: codec, bit rate, distance between keyframes and position of the index. It only reads a small part of each file and changes nothing. On the server, with the container running:

```bash
docker exec -i fusabird sh < check-videos.sh
```

A video with its **index at the end** is fixed in seconds and without losing quality, because nothing is converted:

```bash
ffmpeg -i "Title.mp4" -c copy -movflags +faststart "Title.fixed.mp4"    # check it, then replace the original
```

The other problems need a conversion, or a lite version made with the script above.
