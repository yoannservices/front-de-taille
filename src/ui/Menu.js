// Menus du jeu « Front de Taille » : un seul panneau gris, sur la scène 3D assombrie.
// Accueil : titre, une phrase, cinq actions au plus. Pause, réglages, engins, boutique, bilan et aide : même panneau.
// Chaque écran est rendu en entier à chaque clic (les boutons portent leur action dans data-*).
import { UPGRADES, GRADES } from '../economy/Economy.js';
import { SPECS } from '../machines/Machine.js';
import { WEATHER_LABEL } from '../world/Environment.js';
import { OPTIONS, LEVELS, Q, get, setOption, setLevel, setShared, levelName, levelKey } from '../settings.js';

const NAME = 'Front de Taille';
const KEYS = [
  ['Z S Q D', 'conduire (flèches aussi)'], ['Espace', 'frein à main'], ['C', 'vue : poursuite, éloignée, cabine'],
  ['R', 'replacer l’engin'], ['M', 'carte'], ['1 à 5', 'changer d’engin'], ['F', 'action : plein, atelier, pesée, tir'],
  ['A E', 'bras, lame ou benne (pelle : flèche)'], ['X V', 'godet'], ['H · L · G', 'klaxon · phares · gyrophare'],
  ['I', 'aide de l’engin actif'], ['Clic + glisser', 'tourner la caméra'], ['Molette', 'zoom'], ['Échap · Tab', 'ouvrir le menu'],
];
const TITLES = {
  main: 'Pause', gfx: 'Réglages', game: 'Heure et météo', fleet: 'Engins', shop: 'Améliorations', career: 'Bilan', help: 'Commandes',
};

const btn = (attrs, label, cls = '') => `<button type="button" class="pb ${cls}" ${attrs}><i class="led" aria-hidden="true"></i><span>${label}</span></button>`;
const choice = (attrs, label, on) => `<button type="button" class="pb choice" ${attrs} aria-pressed="${on}"><i class="led" aria-hidden="true"></i><span>${label}</span></button>`;
const lever = (attrs, label, on) => `<button type="button" class="lever${on ? ' on' : ''}" role="switch" aria-checked="${on}" ${attrs}><span class="track" aria-hidden="true"><i></i></span><span class="lbl">${label}</span></button>`;
const seg = (items) => `<div class="seg" role="group">${items.join('')}</div>`;
const ctl = (title, sub, control) => `<div class="ctl"><div class="ctl-name"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div>${control}</div>`;
const lamp = (text, cls = '') => `<span class="lamp ${cls}"><i aria-hidden="true"></i>${text}</span>`;

export class Menu {
  constructor(game) {
    this.g = game; this.el = document.getElementById('menu'); this.open = false; this.tab = 'home'; this.flash = null; this.last = null;
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      const a = b.dataset;
      if (a.tab) { this.tab = a.tab; this.flash = null; this.render(); this.el.querySelector('.box-body')?.scrollTo(0, 0); return; }
      this.last = [...b.attributes].filter((x) => x.name.startsWith('data-')).map((x) => [x.name, x.value]);
      if (a.act === 'resume') return this.toggle(false);
      if (a.act === 'tuto') { this.g.tuto.start(); return this.toggle(false); }
      if (a.pick) { this.g.switchTo(a.pick); return this.toggle(false); }
      if (a.buy) { const err = this.g.economy.buy(a.buy); this.flash = err ? { k: 'bad', t: err } : { k: 'ok', t: `${UPGRADES[a.buy].name} : acheté` }; this.g.applyUpgrades(); }
      if (a.level) { setLevel(a.level); this.g.applyGfx(); }
      if (a.opt) { setOption(a.opt, JSON.parse(a.v)); this.g.applyGfx(); }
      if (a.shared) setShared(a.shared, JSON.parse(a.v));
      if (a.weather) { this.g.env.auto = a.weather === 'auto'; if (a.weather !== 'auto') this.g.env.setWeather(a.weather); }
      if (a.hour) this.g.env.setHour(+a.hour);
      if (a.speed) this.g.timeSpeed = +a.speed;
      if (a.act === 'reset') {
        if (!a.sure) { b.dataset.sure = '1'; b.querySelector('span').textContent = 'Confirmer : tout effacer'; return; }
        this.g.newCareer();
      }
      this.render();
    });
    for (const ev of ['keydown', 'keyup']) this.el.addEventListener(ev, (e) => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); });
    // bouton pause du jeu (hors du HUD, qui se masque avec le menu)
    document.getElementById('pause-btn')?.addEventListener('click', (e) => { e.currentTarget.blur(); this.toggle(true); });
  }
  toggle(v = !this.open) {
    this.open = v; this.el.style.display = v ? 'flex' : 'none';
    for (const id of ['hud', 'touch', 'pause-btn']) { const n = document.getElementById(id); if (n) n.hidden = v; }
    if (v) { this.tab = this.g.started ? 'main' : 'home'; this.flash = null; this.render(); this.el.querySelector('.go, .pb')?.focus({ preventScroll: true }); }
    this.sync();
  }
  // la barre du site ne reste visible que sur l'accueil (classe lue par style.css)
  sync() { document.documentElement.classList.toggle('at-home', this.open && this.tab === 'home'); }
  render() {
    this.el.innerHTML = this.tab === 'home' ? this.home() : this.box(this.tab);
    this.sync();
    if (this.last) {
      const hit = [...this.el.querySelectorAll('button')].find((x) => this.last.every(([n, v]) => x.getAttribute(n) === v));
      hit?.focus({ preventScroll: true }); this.last = null;
    }
  }
  home() {
    return `<section class="home" aria-labelledby="home-title">
      <div class="home-panel">
        <p class="kicker">Carrière · exploitation</p>
        <h1 id="home-title" class="title"><small class="genre" style="display:block;font-size:max(14px,.32em);letter-spacing:.04em;line-height:1.6">Engins de chantier</small>${NAME}</h1>
        <p class="lede">Abattage, chargement, transport et livraison : une carrière à faire tourner.</p>
        <nav class="home-nav">
          ${btn('data-act="resume"', 'Jouer', 'go big')}
          ${btn('data-tab="gfx"', 'Réglages')}
          ${btn('data-tab="help"', 'Commandes')}
          ${btn('data-act="tuto"', 'Tutoriel')}
        </nav>
        <p class="fine">Clavier AZERTY · Échap ou Tab : menu pendant la partie</p>
      </div>
    </section>`;
  }
  box(t) {
    const e = this.g.economy, env = this.g.env, root = this.g.started ? 'main' : 'home';
    let body = '';
    if (t === 'main') body = `<div class="lamps">${lamp(e.grade, 'on')}${lamp(`Argent ${Math.round(e.d.money).toLocaleString('fr-FR')} €`)}${lamp(`En service : ${this.g.active.s.short}`, 'on')}${lamp(`Météo : ${WEATHER_LABEL[env.weather]}`)}</div>
      <div class="pb-grid">
        ${btn('data-act="resume"', 'Retour au poste', 'go')}
        ${btn('data-tab="fleet"', 'Engins')}
        ${btn('data-tab="gfx"', 'Réglages')}
        ${btn('data-tab="game"', 'Heure et météo')}
        ${btn('data-tab="shop"', 'Améliorations')}
        ${btn('data-tab="career"', 'Bilan')}
        ${btn('data-tab="help"', 'Commandes')}
        ${btn('data-act="tuto"', 'Tutoriel')}
      </div>`;
    if (t === 'help') body = `<section class="panel-sec"><h3>Conseils</h3>
        <p class="note">La roche abattue (tir de mine, cabine orange) est creusée par la pelle ou la chargeuse, versée dans un tombereau puis dans la trémie du concasseur. Le gravier s’accumule en tas au bout du convoyeur : charge-le dans les camions clients pour livrer les commandes.</p>
        <p class="note">Le bouteur rassemble les éboulis. La roche en place ne se creuse presque pas : déclenche un tir de mine (F à la cabine, 250 €, engins à plus de 35 m du front). Fais le plein à la station, répare à l’atelier, vends du gravier au pont-bascule avec le camion benne.</p></section>
      <section class="panel-sec"><h3>Touches (AZERTY)</h3>
        <dl class="keys">${KEYS.map(([k, v]) => `<div><dt><kbd>${k}</kbd></dt><dd>${v}</dd></div>`).join('')}</dl>
        <p class="note">Pelle : ← → pivoter, ↑ ↓ balancier. Manette : RT accélère, LT freine, Start pause.</p></section>`;
    if (t === 'fleet') body = `<div class="plates">${Object.values(SPECS).map((s) => {
        const m = this.g.world.machines.find((x) => x.id === s.id), here = m === this.g.active;
        return `<article class="sign"><span class="no">${s.key}</span><h3>${s.name}</h3>
          <p>Carburant ${Math.round(m.fuel)} L · état ${Math.round((1 - m.damage) * 100)} %</p>
          <div class="sign-foot">${lamp(here ? 'En service' : 'Au parc', here ? 'on' : '')}${here ? '' : btn(`data-pick="${s.id}"`, 'Prendre', 'go')}</div></article>`;
      }).join('')}</div>`;
    if (t === 'gfx') {
      const lv = levelName();
      body = `<section class="panel-sec"><h3>Qualité</h3>
          <p class="note">${lv === 'auto' ? `Auto : s’adapte aux images par seconde (niveau actuel : ${LEVELS[levelKey()].name}).` : 'Règle tout d’un coup, puis ajuste chaque option.'}</p>
          ${seg([['auto', 'Auto'], ['haut', 'Haut'], ['moyen', 'Moyen'], ['bas', 'Bas']].map(([k, n]) => choice(`data-level="${k}"`, n, lv === k)))}</section>
        <section class="panel-sec"><h3>Affichage</h3>
          ${ctl('Ombres', 'ombres projetées', lever(`data-shared="shadows" data-v="${!Q.shadows}"`, Q.shadows ? 'Oui' : 'Non', Q.shadows))}
          ${ctl('Petits objets lointains', 'cailloux, piquets, panneaux', lever(`data-shared="small" data-v="${!Q.small}"`, Q.small ? 'Oui' : 'Non', Q.small))}
          ${ctl('Distance d’affichage', 'plus long = plus de décor', seg([['court', 'Courte'], ['normal', 'Normale'], ['long', 'Longue']].map(([k, n]) => choice(`data-shared="dist" data-v='"${k}"'`, n, Q.dist === k))))}
          ${ctl('Images par seconde', '30 soulage la carte graphique', seg([[false, '60'], [true, '30']].map(([v, n]) => choice(`data-shared="fps30" data-v="${v}"`, n, Q.fps30 === v))))}</section>
        <section class="panel-sec"><h3>Rendu du chantier</h3>
          ${Object.entries(OPTIONS).map(([k, o]) => {
            const cur = get(k);
            if (typeof o.values[0][0] === 'boolean') return ctl(o.label, '', lever(`data-opt="${k}" data-v="${!cur}"`, cur ? 'Oui' : 'Non', cur));
            return ctl(o.label, '', seg(o.values.map(([v, n]) => choice(`data-opt="${k}" data-v='${JSON.stringify(v)}'`, n, cur === v))));
          }).join('')}</section>`;
    }
    if (t === 'game') body = `<section class="panel-sec"><h3>Ciel</h3>
        ${ctl('Météo', 'Auto : elle change toute seule', seg([['auto', 'Auto'], ['clear', 'Dégagé'], ['rain', 'Pluie'], ['fog', 'Brouillard']].map(([k, n]) => choice(`data-weather="${k}"`, n, k === 'auto' ? env.auto : !env.auto && env.weather === k))))}
        ${ctl('Heure', `Il est ${env.clock}`, seg([[7, 'Matin'], [12, 'Midi'], [18.5, 'Soir'], [23, 'Nuit']].map(([h, n]) => choice(`data-hour="${h}"`, n, false))))}
        ${ctl('Écoulement du temps', '0 = heure figée', seg([[0, 'Figé'], [1, 'Normal'], [3, 'Rapide']].map(([v, n]) => choice(`data-speed="${v}"`, n, this.g.timeSpeed === v))))}</section>`;
    if (t === 'shop') body = `${this.flash ? `<p class="flash ${this.flash.k}" role="status">${this.flash.t}</p>` : ''}
        <p class="note">Argent : <b>${Math.round(e.d.money).toLocaleString('fr-FR')} €</b> · grade : ${e.grade}</p>
        <div class="plates">${Object.entries(UPGRADES).map(([id, u]) => {
          const n = e.d.up[id], full = n >= u.max, lock = e.gradeIndex < u.grade;
          return `<article class="sign"><h3>${u.name}</h3><p>${u.desc}</p>
            <div class="pips" aria-label="${n} sur ${u.max}">${Array.from({ length: u.max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>
            ${lock ? `<p class="lock">${GRADES[u.grade].name} requis</p>` : ''}
            <div class="sign-foot"><span class="price">${full ? 'Acquis' : `${e.price(id)} €`}</span>${btn(`data-buy="${id}"${full || lock ? ' disabled' : ''}`, full ? 'Acquis' : 'Acheter', 'go')}</div></article>`;
        }).join('')}</div>`;
    if (t === 'career') body = `<article class="ticket">
        <header><b>PONT-BASCULE</b><span>Bon de pesée</span><small>${NAME} · ${env.clock}</small></header>
        <dl>
          ${[['Grade', e.grade], ['XP', e.d.xp], ['Camions chargés', e.d.trucks], ['Tonnes vendues', `${Math.round(e.d.sold)} t`], ['Commandes finies', e.d.orders], ['Tirs de mine', e.d.blasts], ['Concassé', `${Math.round(e.d.crushed)} m³`]]
            .map(([k, v]) => `<div class="tl"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}
        </dl>
        <p class="sum"><span>Total à payer</span><b>${Math.round(e.d.soldMoney)} €</b></p>
        <p class="tgrades">Grades : ${GRADES.map((g) => `${g.name} (${g.xp} XP)`).join(' · ')}</p>
        <p class="sign">Visa du conducteur</p>
      </article>`;
    return `<section class="box box-${t}" aria-labelledby="box-title">
      <div class="box-head"><p class="kicker">${NAME}</p><h2 id="box-title">${TITLES[t]}</h2></div>
      <div class="box-body">${body}</div>
      ${t === 'main' ? '' : `<div class="box-foot">${t === 'career' ? btn('data-act="reset"', 'Nouvelle carrière', 'danger') : ''}${btn(`data-tab="${root}"`, 'Retour', 'ghost')}</div>`}
    </section>`;
  }
}
