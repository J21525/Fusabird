#!/usr/bin/env bash
# Creates the lighter versions of every video in MusicVideos, without audio because the app plays the song instead:
#   "Title.mp4" -> "Title.medium.mp4"  720p, for the large view on small screens or slow connections
#   "Title.mp4" -> "Title.lite.mp4"    480p, for the mini player and left column
# Originals are never converted, and versions that already exist are skipped.
#
# Usage: ./make-versions.sh [options] [folder]        (default: ./MusicVideos)
#   --only medium|lite    Creates only one of the versions
#   --encoder NAME        cpu (default), nvenc (NVIDIA), qsv (Intel), vaapi (Intel and AMD on Linux)
#                         or amf (AMD on Windows)
#   --repair              Creates nothing. Rewrites the originals whose index is at the end, so they start sooner.
#                         The picture and the sound are copied as they are
# Requires ffmpeg. Without a local install, use Docker:
#   docker run --rm -v "/path/to/MusicVideos:/videos" -v "$PWD:/tool:ro" --entrypoint bash jrottenberg/ffmpeg:6-alpine /tool/make-versions.sh /videos
set -euo pipefail

usage() { sed -n '2,/^set /p' "$0" | sed -n 's/^# \{0,1\}//p'; }
ROOT=""
VERSIONS="medium lite"
ENCODER="cpu"
REPAIR=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --only) VERSIONS="${2:-}"; shift ;;
    --encoder) ENCODER="${2:-}"; shift ;;
    --repair) REPAIR=1 ;;
    -h | --help) usage; exit 0 ;;
    -*) echo "Unknown option: $1" >&2; exit 1 ;;
    *) ROOT="$1" ;;
  esac
  shift || { echo "The last option needs a value." >&2; exit 1; }
done
ROOT="${ROOT:-MusicVideos}"

[[ "$VERSIONS" =~ ^(medium|lite|medium\ lite)$ ]] || { echo "--only accepts medium or lite." >&2; exit 1; }
[[ "$ENCODER" =~ ^(cpu|nvenc|qsv|vaapi|amf)$ ]] || { echo "--encoder accepts cpu, nvenc, qsv, vaapi or amf." >&2; exit 1; }
[[ -d "$ROOT" ]] || { echo "Folder not found: $ROOT" >&2; exit 1; }
for program in ffmpeg ffprobe; do
  command -v "$program" >/dev/null 2>&1 || { echo "$program not found. Install ffmpeg or use the Docker variant (see the top of this file)." >&2; exit 1; }
done

# Low priority and half of the cores, so other services on the machine keep working
cores="$(nproc 2>/dev/null || echo 2)"
THREADS="${THREADS:-$((cores > 1 ? cores / 2 : 1))}"
VAAPI_DEVICE="${VAAPI_DEVICE:-/dev/dri/renderD128}"
renice -n 19 -p $$ >/dev/null 2>&1 || true

# encode <video> <output> <height> <quality: lower is better> <largest kbit/s>
encode() {
  local filter="scale=-2:'min($3,ih)',fps='min(30,source_fps)':round=down" device=() codec
  local limit=(-maxrate "$5k" -bufsize "$(($5 * 2))k")
  case "$ENCODER" in
    cpu) codec=(-c:v libx264 -preset slow -crf "$4" "${limit[@]}" -threads "$THREADS") ;;
    nvenc) codec=(-c:v h264_nvenc -preset p6 -rc vbr -cq "$4" -b:v 0 "${limit[@]}") ;;
    qsv) codec=(-c:v h264_qsv -preset slower -global_quality "$4" "${limit[@]}") ;;
    amf) codec=(-c:v h264_amf -quality quality -rc vbr_peak -b:v "$(($5 * 2 / 3))k" "${limit[@]}") ;;
    vaapi)
      device=(-vaapi_device "$VAAPI_DEVICE")
      codec=(-c:v h264_vaapi -rc_mode QVBR -global_quality "$4" -b:v "$(($5 * 2 / 3))k" "${limit[@]}")
      ;;
  esac
  if [[ "$ENCODER" == vaapi ]]; then filter="$filter,format=nv12,hwupload"; else filter="$filter,format=yuv420p"; fi
  # A keyframe about every second, so jumps are fast; +faststart: playback can begin before the full download
  ffmpeg -nostdin -loglevel error -y "${device[@]+"${device[@]}"}" -i "$1" -map 0:v:0 -an -map_metadata -1 -vf "$filter" \
    "${codec[@]}" -g 30 -movflags +faststart "$2"
}

height_of() { ffprobe -v error -select_streams v:0 -show_entries stream=height -of csv=p=0 "$1" </dev/null | tr -dc '0-9\n' | head -n 1; }
index_is_last() { [[ "$(ffprobe -v trace "$1" </dev/null 2>&1 | grep -m 1 -oE "type:'(moov|mdat)'")" == "type:'mdat'" ]]; }

created=0
skipped=0
failed=0

while IFS= read -r -d '' file; do
  if [[ -n "$REPAIR" ]]; then
    index_is_last "$file" || { skipped=$((skipped + 1)); continue; }
    echo "→ $file"
    # The date is kept, so the app doesn't have to analyze the video again
    if ffmpeg -nostdin -loglevel error -y -i "$file" -map 0:v -map '0:a?' -c copy -movflags +faststart "$file.part.mp4" &&
      touch -r "$file" "$file.part.mp4" && mv "$file.part.mp4" "$file"; then
      created=$((created + 1))
    else
      rm -f "$file.part.mp4"
      failed=$((failed + 1))
      echo "  ✗ Could not repair: $file" >&2
    fi
    continue
  fi
  height=""
  for version in $VERSIONS; do
    output="${file%.*}.$version.mp4"
    if [[ -f "$output" ]]; then
      skipped=$((skipped + 1))
      continue
    fi
    [[ -n "$height" ]] || height="$(height_of "$file" || true)"
    # 720p would add nothing to a video that is already that small
    if [[ "$version" == medium && -n "$height" && "$height" -le 720 ]]; then
      skipped=$((skipped + 1))
      continue
    fi
    echo "→ $file ($version)"
    if [[ "$version" == medium ]]; then settings=(720 24 3500); else settings=(480 28 1500); fi
    if encode "$file" "$output.part.mp4" "${settings[@]}"; then
      mv "$output.part.mp4" "$output"
      created=$((created + 1))
    else
      rm -f "$output.part.mp4"
      failed=$((failed + 1))
      echo "  ✗ Could not convert: $file" >&2
    fi
  done
done < <(find "$ROOT" -type f -iname '*.mp4' ! -iname '*.lite.mp4' ! -iname '*.medium.mp4' ! -iname '*.part.mp4' -print0)

if [[ -n "$REPAIR" ]]; then
  echo "Done: $created videos repaired, $skipped didn't need it, $failed failed."
else
  echo "Done: $created versions created, $skipped not needed or already there, $failed failed."
fi
echo "Next, in the app: scan the library from the Administration page."
