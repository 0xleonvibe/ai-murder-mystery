#!/usr/bin/env bash
# case-art.sh <caseId> <theme> — paints everything a case needs, makes it ready to ship, and finds the objects to tap.
# Safe to run again: only pictures whose description changed are painted again. Prints ids and numbers only.
cd "$(dirname "$0")/../.." || exit 1
ID=$1; THEME=$2
node scripts/assets/image-jobs.mjs "$ID" "$THEME" || exit 1
node scripts/assets/run-jobs.mjs ".asset-runs/$ID.jobs.json" --concurrency "${CONCURRENCY:-8}" | grep -v ' ok '
for pass in 1 2 3; do
  node scripts/assets/locate-hotspots.mjs "$ID"
  [ "$(cat ".asset-runs/$ID.repair.jobs.json" 2>/dev/null)" = "[]" ] || [ "$pass" = 3 ] && break
  rm -f .asset-runs/raw/"$ID"/repair/*.png
  node scripts/assets/run-jobs.mjs ".asset-runs/$ID.repair.jobs.json" | grep -v ' ok '
  # The stamp of the scene stays: it still says which description the picture belongs to.
  for fixed in .asset-runs/raw/"$ID"/repair/*.png; do [ -f "$fixed" ] && mv "$fixed" ".asset-runs/raw/$ID/scenes/$(basename "$fixed")"; done
done
# Items are painted after the scene they lie in, so a corrected scene can mean a corrected item.
node scripts/assets/run-jobs.mjs ".asset-runs/$ID.jobs.json" --concurrency "${CONCURRENCY:-8}" | grep -v ' ok '
node scripts/assets/build-images.mjs "$ID"
# Where the lights and the pencil rings go shows only in the finished pictures.
node scripts/assets/place-marks.mjs "$ID"
node scripts/assets/place-details.mjs "$ID"
node scripts/assets/contact-sheet.mjs "$ID"
