# Video compressor

Creates lighter copies of each music video, in H.264 and without audio, because the app plays the song instead:

| File | Picture | Used in |
|---|---|---|
| `Title.medium.mp4` | 720p at most, up to 3.5 Mbit/s | The large view, on small screens or slow connections |
| `Title.lite.mp4` | 480p at most, up to 1.5 Mbit/s | The mini player and the left column |

It is independent from the app and the server: they don't run it or include it, and work without it.

```bash
./make-versions.sh /path/to/MusicVideos
```

It runs with low priority and half of the processor cores, so other services keep working; set `THREADS=1` to use even less. It requires `ffmpeg` and Bash. The top of the script has a Docker variant. Originals aren't modified and versions that already exist are skipped, so it can be stopped and run again. Videos of 720p or less only get a lite version. When it finishes, scan the library from the Administration page.

| Option | What it does |
|---|---|
| `--only medium` or `--only lite` | Creates only that version |
| `--encoder nvenc`, `qsv`, `vaapi` or `amf` | Uses the graphics card: NVIDIA, Intel, Intel or AMD on Linux, and AMD on Windows. It is faster, and the files may be larger. The default is `cpu` |
| `--repair` | Creates nothing. Rewrites the originals that have their index at the end, as explained below |

## Checking the videos

*Administration → Videos → Video health* lists the videos that may play badly, and why. `check-videos.sh` gives a similar report in the terminal. It only reads a part of each file and changes nothing:

```bash
docker exec -i fusabird sh < check-videos.sh
```

A video with its **index at the end** is repaired in seconds and without losing quality, because nothing is converted:

```bash
./make-versions.sh --repair /path/to/MusicVideos
```

This is the only option that replaces the original files. Each one is replaced only when its copy is complete, and keeps its date. Chapters and subtitles inside the file aren't copied. Make a backup first if you don't have one.

The other problems need the lighter versions made with the script above.
