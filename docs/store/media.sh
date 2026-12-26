#!/usr/bin/env bash
set -eu
# From the project root, after capture.mjs. Silent, 25 seconds each.
for lang in en es; do
  ffmpeg -loglevel error -y -framerate 1/5 -i "docs/store/$lang/%d.png" -vf "fps=25,fade=in:d=0.25,fade=out:st=24.6:d=0.4,format=yuv420p" -c:v libx264 -movflags +faststart "docs/store/$lang/trimcart.mp4"
  ffmpeg -loglevel error -y -framerate 1/3 -i "docs/store/$lang/%d.png" -filter_complex "scale=768:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse" -loop 0 "docs/store/$lang/preview.gif"
done
