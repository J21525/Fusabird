#!/bin/sh
# Lists the videos that are likely to play badly, and why. It only reads: nothing is converted or modified.
# It reads the headers and about 20 seconds of each file, one file at a time and with low priority.
#
# On the server, with the ffprobe that the Fusabird container already has:
#   docker exec -i fusabird sh < check-videos.sh
# Anywhere else with ffmpeg installed:
#   ./check-videos.sh /path/to/MusicVideos
ROOT="${1:-/videos}"
MAX_KBPS="${MAX_KBPS:-8000}"
MAX_KEYFRAME_GAP="${MAX_KEYFRAME_GAP:-6}"

command -v ffprobe >/dev/null 2>&1 || { echo "ffprobe not found (it comes with ffmpeg)." >&2; exit 1; }
[ -d "$ROOT" ] || { echo "Folder not found: $ROOT" >&2; exit 1; }
renice -n 19 -p $$ >/dev/null 2>&1

find "$ROOT" -type f -iname '*.mp4' | sort | {
  total=0
  flagged=0
  while IFS= read -r file; do
    total=$((total + 1))
    info=$(ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,pix_fmt,width,height:format=bit_rate \
      -of default=noprint_wrappers=1 "$file" </dev/null 2>/dev/null | tr -d '\r')
    value() { printf '%s\n' "$info" | sed -n "s/^$1=//p" | head -n 1; }
    codec=$(value codec_name)
    if [ -z "$codec" ]; then
      flagged=$((flagged + 1))
      printf '%s\n    - it cannot be read: damaged, or without video\n' "${file#"$ROOT"/}"
      continue
    fi
    width=$(value width)
    height=$(value height)
    pixels=$(value pix_fmt)
    kbps=$(value bit_rate)
    case "$kbps" in '' | *[!0-9]*) kbps=0 ;; *) kbps=$((kbps / 1000)) ;; esac
    first=$(ffprobe -v trace "$file" </dev/null 2>&1 | grep -m 1 -oE "type:'(moov|mdat)'")
    # Longest time between keyframes, which is what the browser may have to decode after a seek
    gap=$(ffprobe -v error -select_streams v:0 -read_intervals '%+20' -show_entries packet=pts_time,flags -of csv=p=0 "$file" </dev/null 2>/dev/null |
      awk -F, '{ if ($2 ~ /K/) { if (seen && $1 - last > max) max = $1 - last; last = $1; seen = 1 } if ($1 > end) end = $1 }
        END { if (end - last > max) max = end - last; printf "%.0f", max }')

    problems=""
    add() { problems="$problems    - $1
"; }
    [ "$codec" = h264 ] || add "$codec video: many devices decode it without hardware help (H.264 is the safe choice)"
    case "$pixels" in yuv420p | yuvj420p) ;; *) add "$pixels color: browsers may not decode it in hardware, or at all" ;; esac
    [ "$first" = "type:'mdat'" ] && add "index at the end of the file: slower start (fixed without converting, see README.md)"
    [ "$kbps" -gt "$MAX_KBPS" ] && add "$kbps kbit/s: heavy for Wi-Fi or remote use"
    [ "${gap:-0}" -gt "$MAX_KEYFRAME_GAP" ] && add "$gap s between keyframes: slow seeking"
    if [ -n "$problems" ]; then
      flagged=$((flagged + 1))
      printf '%s  (%s, %sx%s, %s kbit/s)\n%s' "${file#"$ROOT"/}" "$codec" "$width" "$height" "$kbps" "$problems"
    fi
  done
  echo
  echo "$flagged of $total videos have something to review."
}
