// The pages of the app beside the 3D room: home, shops, profile, settings, and the way in (welcome, new account, log in).
// They only make HTML. main.js decides what to show and listens to the buttons.
import { t, lang, LANGS } from './i18n.js';
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const VERSION = '1.2';
const I = { home: 'M4 20V10l4.500-5L12 9l3.500-4L20 10v10M10 20v-4a2 2 0 0 1 4 0v4', shops: 'M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M10 20v-5h4v5', room: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9', me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-4 3.500-6 8-6s8 2 8 6', set: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5', plus: 'M12 5v14M5 12h14', wand: 'M5 19 15 9M17 3v4M15 5h4M19 11v3M17.500 12.500h3M8 4v3M6.500 5.500h3', walk: 'M12 6a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3M12 9v6l3 6M12 15l-3 6M8 12l4-3 4 3', list: 'M5 4h14v17l-3-2-2 2-2-2-2 2-2-2-3 2zM9 9h6M9 13h6', edit: 'M4 20h4L19 9l-4-4L4 16z', out: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4', help: 'M4 5h16v12H9l-5 4z', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3' };
export const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`;
const NEXT = '<svg class="next" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
export const row = (at, a, b, ic) => `<li><button ${at}>${ic ? `<i class="ic">${icon(ic)}</i>` : ''}<span><b>${a}</b>${b ? `<small>${b}</small>` : ''}</span>${NEXT}</button></li>`;
export const link = (href, a, ic, out) => `<li><a href="${href}" ${out ? 'target="_blank" rel="noopener"' : ''}><i class="ic">${icon(ic)}</i><span><b>${a}</b></span>${NEXT}</a></li>`;
export const title = (a, back) => `<div class="ptop">${back ? `<button class="back" data-go="${back}" aria-label="${t('back')}">${NEXT}</button>` : ''}<h1 tabindex="-1">${a}</h1></div>`;
const face = (me, big) => `<span class="face${big ? ' big' : ''}" aria-hidden="true">${me ? esc([...me.name][0] || '') : icon('me')}</span>`;
export const tabs = pg => [['home', 'goHome'], ['shops', 'tShops'], ['room', 'tRoom'], ['me', 'tMe'], ['set', 'tSet']].map(([k, n]) => `<button data-go="${k}" ${pg === k ? 'aria-current="page"' : ''}>${icon(k)}<span>${t(n)}</span></button>`).join('');

export function home({ me, name, size, total, shot, plans, items, shops }) {
  const quick = (at, ic, k) => `<button ${at}><i class="ic">${icon(ic)}</i>${t(k)}</button>`;
  return `<div class="hello"><p>${me ? esc(t('hello', { n: me.name.split(' ')[0] })) : t('brand')}<small>${t('helloS')}</small></p><button data-go="me" aria-label="${t('tMe')}">${face(me)}</button></div>
  <button class="hero" id="h-open"><img alt="" ${shot ? `src="${shot}"` : ''}><span><b>${esc(name)}</b><small><bdi dir="ltr">${size}</bdi> · <bdi>${total}</bdi></small></span><em class="btn main">${t('open3d')}</em></button>
  <div class="quick">${quick('id="h-add"', 'plus', 'newRoom')}${quick('id="h-furnish"', 'wand', 'furnish')}${quick('id="h-in"', 'walk', 'walkMine')}${quick('id="h-walk"', 'shops', 'qShow')}</div>
  <h2>${t('rooms')}</h2><div class="plans">${plans}<button class="plan new" data-new>${icon('plus')}${t('newRoom')}</button></div>
  <button class="btn main only-wide" data-open3d>${t('openThis')}</button>
  <div class="h2row"><h2>${t('goodItems')}</h2><button data-go="shops">${t('seeAll')}</button></div><div class="strip">${items}</div>
  ${shops ? `<h2>${t('shopsH')}</h2><ul class="go">${shops}</ul>` : ''}`;
}
export const shopsPage = ({ shops, chips, query }) => `${title(t('tShops'))}<input id="p-q" type="search" placeholder="${t('search')}" aria-label="${t('search')}" value="${esc(query)}"><div class="chips" id="p-groups">${chips}</div>${shops ? `<h2>${t('shopsH')}</h2><ul class="go">${shops}</ul>` : `<p class="note">${t('noShops')}</p>`}<h2>${t('items')}</h2><div class="pgrid" id="p-grid"></div>`;
export const itemPage = ({ img, name, shop, size, price, ex, sku, rep }) => `${title('', 'shops')}<div class="item">${img}<h1>${name}</h1>${shop ? `<p class="from">${shop}</p>` : ''}<p class="big">${price}${ex ? ` <i>${t('exTag')}</i>` : ''}</p><p class="mute">${t('dims3')}: <bdi dir="ltr">${size}</bdi></p><button class="btn main" data-put="${sku}">${t('toMine')}</button>${rep ? `<button class="btn quiet" data-rep="${sku}">${t('more')}</button>` : ''}</div>`;

export const mePage = ({ me, rooms, site }) => `${title(t('tMe'))}
  ${me ? `<div class="who2">${face(me, 1)}<p><b>${esc(me.name)}</b><bdi dir="ltr">+${esc(me.phone)}</bdi></p></div><p class="mute" id="synced"></p>` : `<div class="card2"><h2>${t('guestT')}</h2><p>${t('guestS')}</p><div class="row"><button class="btn main" data-auth="new">${t('signup')}</button><button class="btn" data-auth="in">${t('login')}</button></div></div>`}
  <ul class="go">${row('data-go="home"', t('rooms'), t('nRooms', { n: rooms }), 'home')}${me ? row('data-go="mine"', t('myReq'), t('myReqS'), 'list') + row('data-go="acc"', t('myAcc'), t('myAccS'), 'edit') : ''}</ul>
  <h2>${t('forShops')}</h2><ul class="go">${row('id="h-shop"', t('myShop'), t('haveShopS'), 'shops')}</ul>
  <h2>${t('helpH')}</h2><ul class="go">${link('mailto:support@malakam.com', t('writeUs'), 'help')}${link(site + 'privacy.html', t('privacy'), 'lock', site)}</ul>
  ${me ? `<button class="btn wide" id="p-out">${t('logout')}</button>` : ''}`;

export const setPage = ({ set, hidden }) => { const seg = (k, L, v) => `<div class="seg" role="group" aria-label="${t(k)}">${L.map(([a, b]) => `<button data-set="${k}" data-v="${a}" aria-pressed="${a === v}">${b}</button>`).join('')}</div>`;
  return `${title(t('tSet'))}<h2>${t('language')}</h2>${seg('lang', Object.entries(LANGS), lang)}<h2>${t('money')}</h2>${seg('cur', [['IQD', t('iqd')], ['USD', t('usd')]], set.cur)}<label class="rate">${t('rate')}<input id="p-rate" inputmode="numeric" dir="ltr" value="${set.rate}"></label><label class="check"><input type="checkbox" id="p-extras" ${set.extras ? 'checked' : ''}>${t('include')}</label>
  <h2>${t('look')}</h2>${seg('theme', [['', t('auto')], ['light', t('light1')], ['dark', t('dark1')]], set.theme || '')}${hidden ? `<h2>${t('shopsH')}</h2><button class="btn wide" id="p-unhide">${t('unhide', { n: hidden })}</button>` : ''}<p class="mute ver">Malakam ${VERSION}</p>`; };

const pw = (id, k, ac) => `<div><label for="${id}">${t(k)}</label><span class="pw"><input id="${id}" type="password" autocomplete="${ac}"><button type="button" data-eye>${t('peekShow')}</button></span></div>`;
export const accPage = me => `${title(t('myAcc'), 'me')}<form id="f-name" class="form"><label>${t('yourName')}<input id="a-name" autocomplete="name" maxlength="60" value="${esc(me.name)}"></label><p class="err" role="alert"></p><button class="btn main">${t('saveIt')}</button></form>
  <h2>${t('newPassH')}</h2><form id="f-pass" class="form">${pw('a-old', 'oldPass', 'current-password')}${pw('a-new', 'newPassL', 'new-password')}<p class="err" role="alert"></p><button class="btn">${t('newPassH')}</button></form>
  <h2>${t('delAcc')}</h2><p class="mute">${t('delAccS')}</p><form id="f-del" class="form">${pw('a-del', 'password', 'off')}<p class="err" role="alert"></p><button class="btn bad">${t('delAcc')}</button></form>`;
export const minePage = html => `${title(t('myReq'), 'me')}${html}`;

export const auth = (step, shot, site) => `<div class="arch"><i>${shot ? `<img alt="" src="${shot}">` : ''}</i></div><div class="in">${step === 'hi' ? `<h1 tabindex="-1">${t('hiT')}</h1><p class="mute">${t('hiS')}</p><div class="acts"><button class="btn main" data-auth="new">${t('signup')}</button><button class="btn" data-auth="in">${t('login')}</button><button class="btn quiet" data-auth="skip">${t('asGuest')}</button></div>`
  : `<div class="ptop"><button class="back" data-auth="back" aria-label="${t('back')}">${NEXT}</button><h1 tabindex="-1">${t(step === 'new' ? 'signup' : 'welcomeB')}</h1></div><form id="f-me" class="form">${step === 'new' ? `<label>${t('yourName')}<input id="m-name" autocomplete="name" maxlength="60"></label>` : ''}<label>${t('yourPhone')}<input id="m-phone" type="tel" dir="ltr" autocomplete="username" placeholder="0750 123 4567"></label>${pw('m-pass', 'password', step === 'new' ? 'new-password' : 'current-password')}${step === 'new' ? `<p class="help">${t('passTip')}</p>` : ''}<p class="err" role="alert"></p><button class="btn main">${t(step === 'new' ? 'signup' : 'login')}</button></form>
  <p class="help">${step === 'new' ? `<a href="${site}privacy.html" target="_blank" rel="noopener">${t('privacy')}</a>` : `${t('helpLogin')} <a href="mailto:support@malakam.com">${t('writeUs')}</a>`}</p><p class="help swap">${t(step === 'new' ? 'haveAcc' : 'noAcc')} <button data-auth="${step === 'new' ? 'in' : 'new'}">${t(step === 'new' ? 'login' : 'signup')}</button></p>`}</div>`;
