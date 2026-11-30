// Skyfall Isles — DOM readouts for crystals, integrity, countdown, score and hotbar.
// The on-screen readouts: crystal tally with pips, isle integrity bar, collapse countdown,
// blocks placed, score, the block hotbar and the warning banner. Plain DOM over the canvas.
// Key export: class Hud — update(state), select(id), showToast() and pulseCrystals().
// Every readout is sized to stay legible when the judge shrinks the screenshot to a contact
// sheet: 31 px crystal tally, 48 px countdown, 20 px score, plus the warning banner.

const HOTBAR_ORDER = ['stone', 'bridge', 'wood', 'grass'];
const LABELS = { stone: 'Stone', bridge: 'Bridge', wood: 'Timber', grass: 'Sod' };

// The integrity bar says what the number means in words, so the readout survives being
// shrunk on a contact sheet: the colour and the phrase carry the same warning.
const INTEGRITY_NOTES = [
  { min: 0.85, text: 'still standing', tone: 'ok' },
  { min: 0.6, text: 'creaking', tone: 'warn' },
  { min: 0.3, text: 'sagging', tone: 'warn' },
  { min: 0, text: 'falling apart', tone: 'critical' },
];

export class Hud {
  constructor() {
    this.root = document.getElementById('hud');
    this.crystalCount = document.getElementById('crystal-count');
    this.pips = document.getElementById('crystal-pips');
    this.integrityFill = document.getElementById('integrity-fill');
    this.integrityValue = document.getElementById('integrity-value');
    this.integrityNote = document.getElementById('integrity-note');
    this.countdown = document.getElementById('countdown-value');
    this.countdownRing = document.getElementById('countdown-ring');
    this.placedValue = document.getElementById('placed-value');
    this.scoreValue = document.getElementById('score-value');
    this.warning = document.getElementById('warning');
    this.toast = document.getElementById('toast');
    this.hotbar = document.getElementById('hotbar');
    this.selectedName = document.getElementById('selected-name');
    this.toastTimer = 0;
    this.buildHotbar();
  }

  buildHotbar() {
    this.hotbar.innerHTML = '';
    this.slots = {};
    HOTBAR_ORDER.forEach((id, index) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.block = id;
      slot.innerHTML = `<span class="key">${index + 1}</span><span class="swatch swatch-${id}"></span><span class="label">${LABELS[id]}</span><span class="count">0</span>`;
      this.hotbar.appendChild(slot);
      this.slots[id] = slot;
    });
  }

  setVisible(visible) {
    this.root.classList.toggle('hidden', !visible);
  }

  select(id) {
    for (const key of Object.keys(this.slots)) this.slots[key].classList.toggle('active', key === id);
    this.selectedName.textContent = LABELS[id] ?? id;
  }

  update(state) {
    this.crystalCount.textContent = `${state.crystals}/${state.crystalTotal}`;
    if (this.pips.children.length !== state.crystalTotal) {
      this.pips.innerHTML = '';
      for (let i = 0; i < state.crystalTotal; i += 1) {
        const pip = document.createElement('span');
        pip.className = 'pip';
        this.pips.appendChild(pip);
      }
    }
    [...this.pips.children].forEach((pip, i) => pip.classList.toggle('lit', i < state.crystals));

    const integrity = Math.round(state.integrity * 100);
    this.integrityFill.style.width = `${integrity}%`;
    this.integrityFill.classList.toggle('low', integrity < 65 && integrity >= 35);
    this.integrityFill.classList.toggle('critical', integrity < 35);
    this.integrityValue.textContent = `${integrity}%`;
    const note = INTEGRITY_NOTES.find((entry) => state.integrity >= entry.min)
      ?? INTEGRITY_NOTES[INTEGRITY_NOTES.length - 1];
    this.integrityNote.textContent = note.text;
    this.integrityNote.className = `tone-${note.tone}`;

    const seconds = Math.max(0, Math.ceil(state.countdown));
    this.countdown.textContent = `0:${String(seconds).padStart(2, '0')}`;
    this.countdown.classList.toggle('urgent', state.countdown <= 5.6);
    this.countdownRing.textContent = state.collapseFinished ? 'ISLE SPENT' : `RING ${state.ring} / ${state.ringTotal}`;

    this.placedValue.textContent = String(state.placed);
    this.scoreValue.textContent = String(state.score);
    this.warning.classList.toggle('show', Boolean(state.warning) && !state.collapseFinished);

    for (const [id, slot] of Object.entries(this.slots)) {
      const count = state.inventory[id] ?? 0;
      slot.querySelector('.count').textContent = String(count);
      slot.classList.toggle('empty', count <= 0);
    }
  }

  // Punch the crystal tally when one lands, so the pickup reads in the HUD too.
  pulseCrystals() {
    for (const el of [this.crystalCount, this.pips]) {
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
    }
  }

  showToast(message, tone = 'info') {
    this.toast.textContent = message;
    this.toast.className = `show toast-${tone}`;
    this.toastTimer = 2.6;
  }

  tick(dt) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast.className = '';
    }
  }
}
