// HUD : cadrans à aiguille (vitesse, carburant, état, charge), plaques pochoir (argent, commandes, concasseur, flotte),
// voyants (phares, gyrophare, frein), invite d'action, messages, mini-carte et carte complète (M), aide (I).
import { SPECS } from '../machines/Machine.js';
import { PLANT } from '../world/Plant.js';
import { ZONES } from '../world/Site.js';
import { N, CELL, HALF, tonnes } from '../core/terrain.js';
import { WEATHER_LABEL } from '../world/Environment.js';

const $ = (id) => document.getElementById(id);
const fmtT = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const CODE = { loader: 'CH', excavator: 'PE', dumper: 'TB', dozer: 'BO', truck: 'CB' };
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const dial = (id, v) => { const el = $(id); el.style.setProperty('--v', clamp01(v).toFixed(3)); };
const lamp = (id, on) => $(id).classList.toggle('on', !!on);

export class Hud {
  constructor(game) {
    this.g = game; this.mapOpen = false;
    $('hud').innerHTML = `
    <div id="topbar" class="hud plate">
      <div class="cell"><span class="lbl">Argent</span><b id="money">0 €</b></div>
      <div class="cell"><span class="lbl">Grade</span><b id="grade" class="stencil"></b><div class="bar"><i id="xpbar"></i></div></div>
      <span id="clock" class="clock"></span>
    </div>
    <div id="orders" class="hud"></div>
    <div id="plant" class="hud plate"></div>
    <div id="fleet" class="hud"></div>
    <div id="prompt" class="hud"></div>
    <div id="toasts"></div>
    <section id="side" class="hud plate">
      <div class="side-head"><b id="mName" class="stencil"></b><span id="mView" class="lbl"></span></div>
      <div class="dials">
        <figure><div class="dial" id="fuelDial" role="img" aria-label="Carburant"><i></i></div><figcaption><span class="lbl">Carburant</span><span id="fuelTxt"></span></figcaption></figure>
        <figure><div class="dial" id="dmgDial" role="img" aria-label="État de l’engin"><i></i></div><figcaption><span class="lbl">État</span><span id="dmgTxt"></span></figcaption></figure>
        <figure><div class="dial" id="cargoDial" role="img" aria-label="Charge"><i></i></div><figcaption><span class="lbl">Charge</span></figcaption></figure>
      </div>
      <div class="row"><span id="cargoLabel" class="lbl">Godet</span><span id="cargoTxt"></span></div>
      <div class="small" id="toolTxt"></div>
    </section>
    <div id="drive" class="hud plate">
      <div id="status"><span id="lightS" class="lamp"><i></i>Phares</span><span id="beaconS" class="lamp warn"><i></i>Gyrophare</span><span id="handS" class="lamp bad"><i></i>Frein</span></div>
      <div class="speedo"><div class="dial big" id="spdDial" role="img" aria-label="Vitesse"><i></i></div><div class="readout"><span id="kmh">0</span><small>km/h</small></div></div>
    </div>
    <canvas id="minimap" class="hud" width="200" height="200"></canvas>
    <div id="help" class="hud hidden"></div>
    <div id="maparea"><canvas id="mapfull" width="760" height="760"></canvas></div>`;
    this.mini = $('minimap').getContext('2d'); this.full = $('mapfull').getContext('2d');
    this.terr = document.createElement('canvas'); this.terr.width = this.terr.height = N; this.terrCtx = this.terr.getContext('2d'); this.terrT = 0; this.terrVer = -1;
    $('fleet').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this.g.switchTo(b.dataset.id); });
    $('fleet').style.pointerEvents = 'auto';
  }
  toast(msg, kind = '') {
    const el = document.createElement('div'); el.className = `toast ${kind}`; el.textContent = msg;
    $('toasts').prepend(el); while ($('toasts').children.length > 4) $('toasts').lastChild.remove();
    setTimeout(() => el.classList.add('out'), 4200); setTimeout(() => el.remove(), 4800);
  }
  toggleMap() { this.mapOpen = !this.mapOpen; $('maparea').style.display = this.mapOpen ? 'flex' : 'none'; }
  toggleHelp() { $('help').classList.toggle('hidden'); }
  helpHtml() {
    const id = this.g.active.id;
    const per = {
      loader: '<kbd>A</kbd> <kbd>E</kbd> bras · <kbd>X</kbd> <kbd>V</kbd> godet<br>Godet au ras du tas, avance : il se remplit. Relève, puis va vider (camion client, tombereau, trémie).',
      excavator: '<kbd>←</kbd> <kbd>→</kbd> pivoter · <kbd>↑</kbd> <kbd>↓</kbd> balancier · <kbd>A</kbd> <kbd>E</kbd> flèche · <kbd>X</kbd> <kbd>V</kbd> godet<br>Plonge le godet dans l’éboulis et ferme-le (X) : il se remplit. Roche en place : fais un tir de mine.',
      dozer: '<kbd>A</kbd> <kbd>E</kbd> baisser / lever la lame<br>Lame basse, avance : tu pousses l’éboulis devant toi.',
      dumper: '<kbd>A</kbd> <kbd>E</kbd> baisser / lever la benne<br>Recule jusqu’à la trémie, lève la benne : la roche tombe dans le concasseur.',
      truck: '<kbd>A</kbd> <kbd>E</kbd> baisser / lever la benne<br>Charge du gravier au tas, roule jusqu’au pont-bascule et appuie sur <kbd>F</kbd> pour vendre.',
    }[id];
    return `<b class="stencil">${this.g.active.s.name}</b><br><kbd>Z S Q D</kbd> conduire · <kbd>Espace</kbd> frein à main · <kbd>H</kbd> klaxon · <kbd>L</kbd> phares · <kbd>G</kbd> gyrophare<br><kbd>C</kbd> vue · <kbd>R</kbd> replacer · <kbd>1</kbd> à <kbd>5</kbd> changer d’engin · <kbd>F</kbd> action<br>${per}<br><kbd>Clic + glisser</kbd> caméra · <kbd>molette</kbd> zoom · <kbd>M</kbd> carte · <kbd>Échap</kbd> menu · <kbd>I</kbd> aide<br><b>Chaîne</b> : roche, trémie, concasseur, tas de gravier, camion client, pesée.`;
  }
  terrainMap() {
    const t = this.g.terrain, id = this.terrCtx.createImageData(N, N), d = id.data;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, h = t.H[k] + t.L[k], s = 0.45 + h * 0.045, o = k * 4, L = t.L[k] > 0.2;
      d[o] = (L ? (t.G[k] > 0.5 ? 205 : 110) : 150) * s; d[o + 1] = (L ? (t.G[k] > 0.5 ? 190 : 100) : 145) * s; d[o + 2] = (L ? (t.G[k] > 0.5 ? 140 : 90) : 125) * s; d[o + 3] = 255;
    }
    this.terrCtx.putImageData(id, 0, 0);
  }
  drawMap(ctx, size, full) {
    const g = this.g, a = g.active, S = size / (N * CELL);
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    if (!full) { ctx.translate(size / 2, size / 2); ctx.scale(2.2, 2.2); ctx.translate(-(a.x + HALF) * S, -(a.z + HALF) * S); }
    ctx.imageSmoothingEnabled = false; ctx.drawImage(this.terr, 0, 0, size, size);
    const P = (x, z) => [(x + HALF) * S, (z + HALF) * S];
    const dot = (x, z, c, r, sq) => { const [px, pz] = P(x, z); ctx.fillStyle = c; if (sq) ctx.fillRect(px - r, pz - r, r * 2, r * 2); else { ctx.beginPath(); ctx.arc(px, pz, r, 0, 7); ctx.fill(); } };
    const hp = PLANT.hopper; dot((hp.x0 + hp.x1) / 2, 0, '#3b82f6', 4.5 * (full ? 1 : 0.5), true); dot(PLANT.stock.x, PLANT.stock.z, '#facc15', 4 * (full ? 1 : 0.5), true);
    dot(ZONES.fuel.x, ZONES.fuel.z, '#ef4444', 4, true); dot(ZONES.workshop.x, ZONES.workshop.z + 6, '#22c55e', 4, true); dot(ZONES.weigh.x, ZONES.weigh.z, '#a3a3a3', 4, true); dot(ZONES.kiosk.x, ZONES.kiosk.z, '#fb923c', 4, true);
    for (const m of g.world.machines) if (m !== a) dot(m.x, m.z, m.ai ? '#ffffff' : '#f2b705', full ? 4 : 2.2);
    const [px, pz] = P(a.x, a.z); ctx.translate(px, pz); ctx.rotate(-a.h); ctx.fillStyle = '#22c55e'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, 7 * (full ? 1 : 0.5)); ctx.lineTo(-5 * (full ? 1 : 0.5), -6 * (full ? 1 : 0.5)); ctx.lineTo(5 * (full ? 1 : 0.5), -6 * (full ? 1 : 0.5)); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  update(info) {
    const g = this.g, e = g.economy, a = g.active, mods = g.mods, env = g.env;
    $('money').textContent = `${Math.round(e.d.money).toLocaleString('fr-FR')} €`; $('grade').textContent = e.grade; $('xpbar').style.width = `${e.xpProgress() * 100}%`;
    $('clock').textContent = `${env.clock} · ${WEATHER_LABEL[env.weather]}`;
    $('orders').innerHTML = g.orders.list.length ? g.orders.list.map((o) => `<div class="ord ${o.late ? 'late' : ''}"><b>${o.client}</b><span>${Math.round(o.done)} / ${o.qty} t · +${o.bonus} %</span><div class="bar"><i style="width:${o.done / o.qty * 100}%"></i></div><small>${o.late ? 'En retard : prime réduite' : fmtT(o.left)}</small></div>`).join('') : '<div class="ord"><small>Pas de commande : un client appellera bientôt.</small></div>';
    const pl = g.plant, sh = g.terrain.height(PLANT.stock.x, PLANT.stock.z);
    $('plant').innerHTML = `<div class="row"><b class="stencil">Concasseur</b><span class="${pl.running ? 'on' : ''}">${pl.running ? 'EN MARCHE' : pl.full ? 'STOCK PLEIN' : 'ARRÊTÉ'}</span></div><div class="row"><span>Trémie</span><span>${pl.hopper.toFixed(0)} / ${PLANT.hopper.cap} m³</span></div><div class="bar"><i style="width:${pl.hopper / PLANT.hopper.cap * 100}%"></i></div><div class="row"><span>Tas de gravier</span><span>${sh.toFixed(1)} m</span></div><div class="bar"><i style="width:${Math.min(1, sh / PLANT.stockMax) * 100}%"></i></div>`;
    $('fleet').innerHTML = g.world.machines.filter((m) => !m.ai).map((m) => `<button data-id="${m.id}" class="${m === a ? 'sel' : ''}${m.running ? '' : ' dead'}"><span class="code">${CODE[m.id]}</span><kbd>${m.s.key}</kbd></button>`).join('');
    $('mName').textContent = a.s.short; $('mView').textContent = g.rig.name;
    const fm = a.fuelMax(mods), fuelF = a.fuel / fm;
    $('fuelTxt').textContent = `${Math.round(a.fuel)}/${Math.round(fm)} L`; dial('fuelDial', fuelF); $('fuelDial').classList.toggle('low', fuelF < 0.15);
    $('dmgTxt').textContent = `${Math.round((1 - a.damage) * 100)} %`; dial('dmgDial', 1 - a.damage); $('dmgDial').classList.toggle('low', a.damage > 0.6);
    const cap = a.capacity(mods);
    $('cargoLabel').textContent = a.s.bed ? 'Benne' : a.id === 'dozer' ? 'Lame' : 'Godet';
    if (cap) { $('cargoTxt').textContent = `${a.cargo.vol.toFixed(1)}/${cap.toFixed(1)} m³ · ${tonnes(a.cargo.vol, a.cargo.g).toFixed(1)} t ${a.cargo.vol > 0.05 ? (a.cargo.g > 0.5 ? '(gravier)' : '(roche)') : ''}`; dial('cargoDial', a.cargo.vol / cap); }
    else { $('cargoTxt').textContent = a.tool.blade < 0.55 ? 'Basse : pousse' : 'Relevée'; dial('cargoDial', 1 - a.tool.blade); }
    $('toolTxt').textContent = a.dead ? a.dead : !a.running ? (a.fuel <= 0 ? 'Panne sèche : station-service (F)' : 'Hors service : atelier (F)') : '';
    const kmh = Math.abs(a.speed) * 3.6;
    $('kmh').textContent = Math.round(kmh); dial('spdDial', kmh / 60);
    lamp('lightS', a.lights); lamp('beaconS', a.beacon); lamp('handS', info.hand);
    const pr = $('prompt'); pr.textContent = info.prompt || ''; pr.classList.toggle('show', !!info.prompt);
    if (!$('help').classList.contains('hidden')) { const h = this.helpHtml(); if ($('help').dataset.k !== h) { $('help').dataset.k = h; $('help').innerHTML = h; } }
    this.terrT -= info.dt;
    if (this.terrT <= 0) { this.terrT = 1.2; if (this.terrVer !== g.terrain.version || this.mapOpen) { this.terrVer = g.terrain.version; this.terrainMap(); } }
    this.drawMap(this.mini, 200, false); if (this.mapOpen) this.drawMap(this.full, 760, true);
  }
}
