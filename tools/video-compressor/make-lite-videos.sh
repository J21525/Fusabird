#!/usr/bin/env bash
# Creates a lite version of every video in MusicVideos: "Title.mp4" -> "Title.lite.mp4" (480p, no audio, ~1/3 of the size).
# The app uses it in the mini player and left column (Settings > Video > Video quality) and keeps the original for the
# large video view. Videos that already have a lite version are skipped.
#
# Usage: ./make-lite-videos.sh [folder]        (default: ./MusicVideos)
# Requires ffmpeg. Without a local install, use Docker:
#   docker run --rm -v "/path/to/MusicVideos:/videos" -v "$PWD:/tool:ro" --entrypoint bash jrottenberg/ffmpeg:6-alpine /tool/make-lite-videos.sh /videos
set -euo pipefail

ROOT="${1:-MusicVideos}"
# Low priority and half of the cores, so other services on the machine keep working
cores="$(nproc 2>/dev/null || echo 2)"
THREADS="${THREADS:-$((cores > 1 ? cores / 2 : 1))}"
renice -n 19 -p $$ >/dev/null 2>&1 || true

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "ffmpeg not found. Install it or use the Docker variant (see the top of this file)." >&2
  exit 1
fi

created=0
skipped=0

while IFS= read -r -d '' file; do
  lite="${file%.*}.lite.mp4"
  if [[ -f "$lite" ]]; then
    skipped=$((skipped + 1))
    continue
  fi
  echo "→ $file"
  # -an: the app plays the song audio instead; capped at 480p and 30 fps; +faststart: playback can begin before the full download
  if ffmpeg -nostdin -loglevel error -y -i "$file" -an \
      -vf "scale=-2:'min(480,ih)',fps=fps=30:round=down" \
      -threads "$THREADS" -c:v libx264 -preset slow -crf 28 -pix_fmt yuv420p -g 48 -movflags +faststart "$lite.part.mp4"; then
    mv "$lite.part.mp4" "$lite"
    created=$((created + 1))
  else
    rm -f "$lite.part.mp4"
    echo "  ✗ Could not convert: $file" >&2
  fi
done < <(find "$ROOT" -type f \( -iname '*.mp4' -o -iname '*.m4v' -o -iname '*.mov' -o -iname '*.webm' \) ! -iname '*.lite.*' -print0)

echo "Done: $created lite versions created, $skipped already existed."
echo "Next, in the app: scan the library from the Administration page."
