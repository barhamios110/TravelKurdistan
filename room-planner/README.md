# Malakam (ماڵەکەم), 3D room planner

Type a room size in metres, get the room in 3D, furnish it at real size and see the cost in IQD or USD. Walk through it, furnish it automatically to a budget, or walk a showroom of every item. Kurdish Sorani, Arabic and English.
**malakam.com**

**All prices, shops and items are examples.** A shop replaces them in shop mode (top bar, "Shop").

## Run it

Only the app, everything saved on the device: `python3 -m http.server` in this folder.

With shop logins, live catalogues, customer requests and room links (Node 20 or newer, no packages to install):

    INVITE_CODE=choose-a-secret node server/server.js

| Setting | Meaning |
|---|---|
| `INVITE_CODE` | the code you give a shop so it can join; without it nobody can join |
| `PORT`, `HOST` | default 8080 on every address |
| `DATA_DIR` | where shops, requests and rooms are kept, default `server/data`. Put it on a disk that survives restarts, and back it up: it holds customers' names and phone numbers |
| `TRUST_PROXY=1` | set only behind your host's own proxy, so limits count real visitors |

On a VPS, `sudo bash server/install.sh` does all of this: own user, own data folder, free local port, start on boot, daily backup. Run it again to update.

Put it behind HTTPS before real shops use it. Not made yet: password reset, payments, deleting old requests automatically, notifications on the phone.

### 3D models from a shop's photos

A shop adds 1 to 4 photos of an item. The server sends them to [Meshy](https://docs.meshy.ai/api/v2/multi-image-to-3d), waits, and keeps the finished GLB file. The shop turns it, compares it with the photo and accepts it. The app then stretches it to the exact size the shop typed and makes the file light for phones. Until a model has loaded, the drawn furniture stands in for it. A shop can also add its own GLB file, which costs nothing.

| Setting | Meaning |
|---|---|
| `ADMIN_CODE` | opens `/admin.html`: reports from customers, remove an item, pause a shop. The installer makes one |
| `MESHY_API_KEY` | from meshy.ai, needs their Pro plan. Empty: photos to 3D is off, own GLB files still work |
| `MODELS_PER_SHOP` | new models per shop per month, default 10 |
| `MODELS_PER_MONTH` | for all shops together, default 60. One model costs about 30 Meshy credits |

On the VPS these are in `/etc/malakam.env`; after a change run `systemctl restart malakam`.

## Phone apps

`mobile/` wraps this same website with Capacitor for the App Store and Google Play. Needs Node 24. `npm ci`, then `npm run ios` (Mac with Xcode) or `npm run android` (Android Studio). GitHub builds both on every push, and gives an Android test file under Actions.

| File | What it does |
|---|---|
| `js/catalog.js` | example items, sizes, prices, floors, paint |
| `js/furniture.js` | builds each item from its width, depth, height and colour |
| `js/view.js` | 3D room, light, camera, picking |
| `js/main.js` | placing, warnings, undo, walking, furnish for me, showroom, cost, shop pages, saving |
| `js/online.js` | talks to the server; without it the app stays on the device |
| `js/model3d.js` | real 3D models: loading, true size, lighter files, the check view |
| `server/server.js` | the server |
| `server/make3d.js` | photos to 3D: queue, limits, files |
| `privacy.html` | privacy page, needed by both app stores |
| `js/i18n.js` | English, Kurdish and Arabic text |

Customers see a shop's items only when the item is shown and has the shop's own price.

| Part | Source | Licence |
|---|---|---|
| Floor, wood and fabric scans | polyhaven.com: laminate_floor_02, herringbone_parquet, wood_floor, marble_01, oak_veneer_01, walnut_veneer, dark_wood, rough_linen, velour_velvet | CC0 |
| Three.js 0.186.0 | threejs.org | MIT, `vendor/LICENSE` |
| Vazirmatn font | github.com/rastikerdar/vazirmatn | OFL, `assets/OFL-Vazirmatn.txt` |
| Furniture, carpets, picture, porcelain tile | made for this project | |

### Google Play

`mobile/release.json` holds the version. Changing it makes GitHub sign the app and send it to a test track with `mobile/play.mjs`. `code` must go up by 1 every time. It needs three GitHub secrets: `ANDROID_KEY` and `ANDROID_KEY_PASSWORD` (made by `mobile/make-key.sh`, on your own computer) and `PLAY_SERVICE_ACCOUNT`. Texts and pictures for the store are in `store/`.
