#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
project_root="$(cd -- "$script_dir/.." && pwd)"
map_dir="$project_root/map"
deployment_dir="$project_root/dist"

if [[ ! -d "$map_dir" ]]; then
  printf 'Required publish directory was not found: %s\n' "$map_dir" >&2
  exit 1
fi

if [[ ! -f "$map_dir/data/spots.geojson" ]]; then
  printf 'Required map data file was not found: %s\n' "$map_dir/data/spots.geojson" >&2
  exit 1
fi

mkdir -p "$deployment_dir"
cp -R "$map_dir" "$deployment_dir/"

printf 'Deployment files are ready in: %s/map\n' "$deployment_dir"
printf 'Upload this map/ folder, preserving its data/ subfolder.\n'
