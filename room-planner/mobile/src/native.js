// What the phone app adds to the website: the phone's own share sheet, saving pictures through it, and the Android back button.
import { App } from '@capacitor/app';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
const quiet = e => { if (!/cancel/i.test(e?.message || '')) throw e; };
window.native = {
  share: url => Share.share({ title: 'Malakam', url }).catch(quiet),
  async picture(dataUrl) { const f = await Filesystem.writeFile({ path: 'malakam-room.jpg', data: dataUrl.split(',')[1], directory: Directory.Cache }); await Share.share({ files: [f.uri] }).catch(quiet); },
};
App.addListener('backButton', () => { const d = [...document.querySelectorAll('dialog[open]')].at(-1); if (d) { if (d.id !== 'start' || !d.dataset.first) d.close(); else App.minimizeApp(); } else if (document.body.classList.contains('show')) document.querySelector('#leave').click(); else if (document.body.classList.contains('walk')) document.querySelector('[data-mode="3d"]').click(); else if (!document.body.matches('.home,.intro')) window.app.goHome(); else App.minimizeApp(); });
