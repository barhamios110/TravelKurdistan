# Rope Walk

A 3D balancing game for phone and PC (Three.js, runs in the browser). Cross a rope between two rooftops on a warm evening while wind and pigeons push you.

## Play
Serve this folder with any web server, for example `python3 -m http.server`, and open it. It cannot run from a double-clicked file.

| | Phone | PC |
|---|---|---|
| Balance | hold the left or right side | A / D or arrow keys |
| Stop and steady | hold both sides | S or down arrow |
| Climb back after a slip (once per crossing) | tap fast | Space |
| Pause | pause button | Esc or P |

Picture quality is Automatic, Low, Medium or High (pause menu). Automatic also lowers the resolution when the frame rate drops. Add `?grey` to the address to see the scene with plain grey materials.

## Files
- `js/main.js` game rules, camera, controls, quality. `js/walker.js` body, feet and hands (IK). `js/city.js` city, plants, birds. `js/env.js` baked light, haze, windows, colour grade. `js/audio.js` sounds.
- `tools/` rebuilds the assets: `scene.py` (sizes and layout, metres) -> `bake.py` (light, Blender Cycles) -> `lightmaps.py`, `textures.py`, `walker.py`, `pigeon.py`, `small.py` -> `pack.mjs` and `pack_far.sh` (KTX2 and meshopt). Python needs `bpy numpy scipy pillow oidn tbb`; Node needs `ktx2-encoder pngjs meshoptimizer @gltf-transform/{core,extensions,functions}`.
- If the layout changes, the light must be baked again, or shadows land in the wrong place.

## Where everything came from
| What | Source | Licence |
|---|---|---|
| Walker (`Sports_Male_04`) | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) | MIT, see `LICENSES.md` |
| Brick, plaster, stone, concrete, roof felt, gravel, asphalt, paving, wood, painted metal, cloth: `brick_wall_006`, `red_bricks_04`, `painted_plaster_wall`, `sandstone_blocks_04`, `concrete_wall_007`, `bitumen`, `gravel_floor_02`, `asphalt_02`, `concrete_pavement_02`, `rough_wood`, `green_metal_rust`, `hessian_230` | [Poly Haven](https://polyhaven.com/textures) | CC0 |
| Three.js 0.186 | [threejs.org](https://threejs.org) | MIT, `vendor/LICENSE` |
| Basis texture decoder | [Basis Universal](https://github.com/BinomialLLC/basis_universal) | Apache 2.0 |
| Barlow Condensed font | Google Fonts | OFL 1.1 |
| City, rope, pigeon, sky, plants, room pictures, all sounds | made for this game | yours |
