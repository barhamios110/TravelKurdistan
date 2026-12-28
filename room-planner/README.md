# Zhûr (ژوور), 3D room planner

Type a room size in metres, get the room in 3D, furnish it at real size and see the cost in IQD or USD. Kurdish Sorani and English.
"Zhûr" (room) is a working name.

**All prices, shops and items are examples.** A shop replaces them in shop mode (top bar, "Shop").

Run it with any static web server, for example `python3 -m http.server` in this folder, then open the page. There is no build step.

| File | What it does |
|---|---|
| `js/catalog.js` | example items, sizes, prices, floors, paint |
| `js/furniture.js` | builds each item from its width, depth, height and colour |
| `js/view.js` | 3D room, light, camera, picking |
| `js/main.js` | placing, warnings, undo, cost, shop mode, saving |
| `js/i18n.js` | English and Kurdish text |

Rooms and shop catalogues are saved in the visitor's own browser. Many shops sharing one live catalogue needs a server, which does not exist yet.

| Part | Source | Licence |
|---|---|---|
| Floor, wood and fabric scans | polyhaven.com: laminate_floor_02, herringbone_parquet, wood_floor, marble_01, oak_veneer_01, walnut_veneer, dark_wood, rough_linen, velour_velvet | CC0 |
| Three.js 0.186.0 | threejs.org | MIT, `vendor/LICENSE` |
| Vazirmatn font | github.com/rastikerdar/vazirmatn | OFL, `assets/OFL-Vazirmatn.txt` |
| Furniture, carpets, picture, porcelain tile | made for this project | |
