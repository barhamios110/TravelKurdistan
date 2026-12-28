#!/bin/sh
# The 4096 px city light maps are too big for ktx2-encoder; use the Khronos ktx tool (v4.4).
# pack_far.sh TEX_DIR ASSET_DIR
ktx create --format R8G8B8_SRGB --assign-tf srgb --assign-primaries bt709 --encode basis-lz --clevel 1 --qlevel 230 "$1/lm_far.png" "$2/lm_far.ktx2"
ktx create --format R8G8B8_UNORM --assign-tf linear --assign-primaries bt709 --encode basis-lz --clevel 1 --qlevel 200 "$1/sun_far.png" "$2/sun_far.ktx2"
