// Sends a finished Android app bundle (.aab) to Google Play. Run by GitHub: node play.mjs path/to/app.aab
// PLAY_SERVICE_ACCOUNT holds the JSON key of a Google service account that was invited in Play Console.
import { readFileSync } from 'node:fs'; import { createSign } from 'node:crypto';
const APP = 'com.malakam.app', GOOGLE = process.env.PLAY_URL || 'https://androidpublisher.googleapis.com', rel = JSON.parse(readFileSync(new URL('release.json', import.meta.url))), aab = readFileSync(process.argv[2]);
if (!['internal', 'alpha'].includes(rel.track)) throw new Error('Only test tracks are sent from here. Release to everyone by hand in Play Console.');
let sa; try { sa = JSON.parse(process.env.PLAY_SERVICE_ACCOUNT); if (!sa.client_email || !sa.private_key) throw 0; } catch { throw new Error('PLAY_SERVICE_ACCOUNT is not a service account JSON key'); }
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1e3), aud = process.env.PLAY_URL ? GOOGLE + '/token' : 'https://oauth2.googleapis.com/token';
const claim = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud, iat: now, exp: now + 3600 })}`, jwt = claim + '.' + createSign('RSA-SHA256').update(claim).sign(sa.private_key, 'base64url');
const go = async (what, url, o) => { const r = await fetch(url, o), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${what}: ${r.status} ${j.error?.message || j.error_description || ''}`); return j; };
const { access_token } = await go('Sign in', aud, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) });
const H = { Authorization: 'Bearer ' + access_token }, J = { ...H, 'Content-Type': 'application/json' }, E = `/androidpublisher/v3/applications/${APP}/edits`;
const { id } = await go('Open the app in Play Console', GOOGLE + E, { method: 'POST', headers: J, body: '{}' });
const b = await go('Upload', `${GOOGLE}/upload${E}/${id}/bundles?uploadType=media`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/octet-stream' }, body: aab });
await go('Choose the test track', `${GOOGLE}${E}/${id}/tracks/${rel.track}`, { method: 'PUT', headers: J, body: JSON.stringify({ track: rel.track, releases: [{ name: `${rel.version} (${b.versionCode})`, versionCodes: [String(b.versionCode)], status: rel.status, releaseNotes: [{ language: 'en-US', text: rel.notes }] }] }) });
await go('Save', `${GOOGLE}${E}/${id}:commit`, { method: 'POST', headers: H });
console.log(`Version ${rel.version} (${b.versionCode}) is in Play Console, track ${rel.track}, status ${rel.status}.`);
