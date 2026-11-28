import { BREEDS, BREED_KEYS } from '../entities/breeds.js';
import { music } from '../core/music.js';
import { lanBase, fillShareBox } from '../net/links.js';
import { getSettings, setSetting, TEXTURE_NAMES } from '../core/settings.js';
import { autoFullscreen, toggleFullscreen, fullscreenButtonUseful, isTouchDevice } from './fullscreen.js';
import { watchPacks, renderPackRows } from '../net/packs.js';
import { DEMO } from '../core/demo.js';
import { versionLine, whatsNewHtml, newsUnseen, markNewsSeen } from '../core/releases.js';
import { walk } from '../game/daily.js';
import { walkHtml } from './walkCard.js';
import { openDogStar, onSecretTaps, onSecretWord } from '../egg/secret.js';

const isPhone = () => matchMedia('(pointer: coarse)').matches;

// The in-game HUD doesn't exist yet on the title screen, so pop simple cards ourselves.
const titleCards = {
  showCard(html, buttons) {
    const c = document.createElement('div');
    c.className = 'big-card';
    c.innerHTML = `<div class="page">${html}<div class="btns"></div></div>`;
    for (const [label] of buttons) {
      const b = document.createElement('button');
      b.className = 'pill big';
      b.textContent = label;
      b.onclick = () => c.remove();
      c.querySelector('.btns').appendChild(b);
    }
    document.getElementById('hud').appendChild(c);
  },
  hideCard() {},
};

/**
 * The landing page shown every time the game opens.
 * Resolves with 'continue' | 'garden' | 'town'.
 */
export function showTitle(save) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'title-screen';
    const where = save.chapter === 'town' ? 'the neighbourhood' : save.found?.length && !save.escaped ? 'the garden' : null;
    const done = save.yardDone || save.escaped;
    const s = getSettings();
    // Merry and Pippin, plus a few different friends each time.
    const rest = BREED_KEYS.filter((k) => k !== 'merry' && k !== 'pippin').sort(() => Math.random() - 0.5);
    const featured = ['merry', 'pippin', ...rest.slice(0, 4)];
    // Big buttons that say it in a picture and a word or two (the small print underneath is for grown-ups):
    // ▶ Play with your dog, 🐾 New dog, 🏘️ Town (left out when ▶ Play goes to town anyway).
    const dog = save.profile && BREEDS[save.profile.breed] ? save.profile : null;
    const swatch = (k) => `<span class="sw">${BREEDS[k].swatch.map((c) => `<i style="background:${c}"></i>`).join('')}</span>`;
    const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); // (names are typed by players)
    const play = !where ? '' : `<button class="pill big play" data-c="continue">▶ ${dog
      ? `Play with ${swatch(dog.breed)}<b class="dn">${esc(dog.name || BREEDS[dog.breed].dogName)}</b>` : 'Play'}<small>in ${where}</small></button>`;
    const town = !done
      ? `<p class="locked">🔒 🏘️ Town${DEMO ? '' : ' (and friends)'}: escape a garden first!</p>`
      : where === 'the neighbourhood' ? ''
        : `<button class="pill big" data-c="town">🏘️ Town<small>${DEMO ? 'the woods, the farm, the beach…' : 'play with friends'}</small></button>`;
    el.innerHTML = `
      <div class="page">
        <div class="paws">🐾 🐾 🐾</div>
        <h1>Merry's Big Escape</h1>
        <p class="tag">A muddy-pawed adventure for dogs who follow their noses.</p>
        <p class="version"><span class="beta">${versionLine()}</span> · <button class="link news-btn">✨ What’s new${newsUnseen() ? ' <b class="new">New!</b>' : ''}</button></p>
        <div class="pack">${featured.map((k) => `<span title="${BREEDS[k].breed}">${BREEDS[k].swatch.map((c) => `<i style="background:${c}"></i>`).join('')}<b>${BREEDS[k].dogName}</b></span>`).join('')}<span class="more">…and ${BREED_KEYS.length - featured.length} more dogs!</span></div>
        <div class="friends hidden"><h3>👥 Friends playing now</h3><div class="list"></div></div>
        <div class="choices">
          ${play}
          <button class="pill big" data-c="garden">🐾 New dog<small>pick a dog · escape a garden</small></button>
          ${town}
        </div>
        <p class="walk-line"><button class="link walk-btn">📅 Today’s walk: ${walk.doneCount} of 3 done${walk.unseen ? ' <b class="new">New!</b>' : ''}</button></p>
        <div class="extras">
          <button class="link phone-btn">📱 Play on a phone or tablet</button> ·
          ${fullscreenButtonUseful() ? '<button class="link fs-link">⛶ Full screen</button> ·' : ''}
          <button class="link settings-btn">⚙️ Settings</button>
        </div>
        ${isTouchDevice() && innerHeight > innerWidth ? '<p class="tip">📱 Tip: turn your phone sideways for a bigger view!</p>' : ''}
        ${DEMO ? '<p class="tip">🐾 A web demo for one dog. In the home version, friends on the same Wi-Fi play together in a pack! · <a href="/">About Merry’s Big Escape</a></p>' : ''}
        <div class="phone hidden"><p>${DEMO ? 'Scan this with a phone’s camera:' : 'On the same Wi-Fi, scan this with the phone’s camera:'}</p><div class="box"></div></div>
        <div class="settings hidden">
          <label><input type="checkbox" data-s="debug" ${s.debug ? 'checked' : ''}> Show speed info (frames per second)</label>
          <label><input type="checkbox" data-s="styles" ${s.styles ? 'checked' : ''}> Show the art style picker</label>
          <label><input type="checkbox" data-s="autoFullscreen" ${s.autoFullscreen ? 'checked' : ''}> Go full screen when playing (phones &amp; tablets)</label>
          <label><input type="checkbox" data-s="haptics" ${s.haptics ? 'checked' : ''}> Buzz on phones (vibration)</label>
          <label><input type="checkbox" data-s="music" ${s.music ? 'checked' : ''}> Music</label>
          <label>Paint texture <select class="tex">${Object.entries(TEXTURE_NAMES).map(([k, n]) => `<option value="${k}" ${s.texture === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        </div>
      </div>`;
    document.getElementById('hud').appendChild(el);
    let stop = () => {};
    // 🤫 Something hides in the paws up top (see egg/secret.js).
    const secrets = [onSecretTaps(el.querySelector('.paws'), 5, () => openDogStar()), onSecretWord('sirius', () => openDogStar())];
    const finish = (v) => { stop(); secrets.forEach((f) => f()); autoFullscreen(); el.remove(); resolve(v); };
    el.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => finish(b.dataset.c)));
    // Live list of open neighbourhoods on this Wi-Fi: one tap to join.
    const friends = el.querySelector('.friends');
    stop = watchPacks((list) => {
      const n = renderPackRows(friends.querySelector('.list'), list, {
        onJoin: (p) => finish({ pack: p.code }),
        joinLabel: (p) => (done ? `Join ${p.host}` : `Join ${p.host} (escape your garden first!)`),
      });
      friends.classList.toggle('hidden', !n);
    });
    el.querySelector('.fs-link')?.addEventListener('click', () => toggleFullscreen(titleCards));
    // ✨ What's new (in this beta): the latest versions, and what's on the way.
    el.querySelector('.news-btn').onclick = (e) => {
      markNewsSeen();
      e.currentTarget.querySelector('.new')?.remove();
      titleCards.showCard(whatsNewHtml(), [['Lovely!']]);
    };

    // 📅 Today's walk: the day's three goals.
    el.querySelector('.walk-btn').onclick = (e) => {
      walk.markSeen();
      e.currentTarget.querySelector('.new')?.remove();
      titleCards.showCard(walkHtml(), [['Let’s go!']]);
    };

    const phone = el.querySelector('.phone'), settings = el.querySelector('.settings');
    const showPhone = async (show) => {
      phone.classList.toggle('hidden', !show);
      if (show && !phone.dataset.ready) { phone.dataset.ready = '1'; await fillShareBox(phone.querySelector('.box'), await lanBase()); }
    };
    el.querySelector('.phone-btn').onclick = () => showPhone(phone.classList.contains('hidden'));
    el.querySelector('.settings-btn').onclick = () => settings.classList.toggle('hidden');
    el.querySelectorAll('[data-s]').forEach((c) => (c.onchange = () => { setSetting(c.dataset.s, c.checked); if (c.dataset.s === 'music') music.setEnabled(c.checked); }));
    el.querySelector('.tex').onchange = (e) => setSetting('texture', e.target.value);
    // On the computer, show the phone QR straight away — that's what you'd want to hand round.
    if (!isPhone()) showPhone(true);
  });
}
