# Video compressor

Creates a light copy of each music video: `Title.mp4` → `Title.lite.mp4` (H.264, 480p at most, no audio, about a third of the size).

It is independent from the app and the server: they don't run it or include it, and work without it. When a lite version exists next to a video, the web client uses it for the small views.

```bash
./make-lite-videos.sh /path/to/MusicVideos
```

Requires `ffmpeg` and Bash. The top of the script has a Docker variant. Originals are never modified, and videos that already have a lite version are skipped.
