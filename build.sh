#!/usr/bin/env bash
# Builds dist/Catherine-Nightmare-Tower.mcaddon — double-click that file
# on a device with Minecraft Bedrock installed and it imports itself.
set -euo pipefail
cd "$(dirname "$0")"

mkdir -p dist
rm -f dist/Catherine-Nightmare-Tower.mcaddon

(cd packs && zip -r ../dist/Catherine-Nightmare-Tower.mcaddon CatherineBP -x '*.DS_Store')

echo "Built dist/Catherine-Nightmare-Tower.mcaddon"
