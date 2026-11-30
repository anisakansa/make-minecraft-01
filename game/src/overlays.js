// Skyfall Isles — title, pause and end screen switching.
// R4: overlays unchanged; the win screen they fill is the fourth screenshot again (see shots.js).
// Title, pause and end screens: shows the right overlay, fills the end screen's run
// summary and reports which button the player pressed. All copy lives in index.html.
// Key exports: class Overlays (show/showEnd/hide) and formatClock(seconds).
// The end card carries the run's real numbers — crystals, blocks placed, time, integrity and
// score — so a loss still reads as a scored attempt rather than a dead stop.

export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export class Overlays {
  constructor({ onPlay, onResume, onRestart }) {
    this.start = document.getElementById('screen-start');
    this.end = document.getElementById('screen-end');
    this.pause = document.getElementById('screen-pause');
    this.seedLabel = document.getElementById('seed-label');

    document.getElementById('play-button').addEventListener('click', onPlay);
    document.getElementById('again-button').addEventListener('click', onRestart);
    document.getElementById('resume-button').addEventListener('click', onResume);
  }

  setSeed(seed) {
    this.seedLabel.textContent = String(seed);
  }

  hideStart() {
    this.start.classList.add('hidden');
  }

  showStart() {
    this.start.classList.remove('hidden');
    this.end.classList.add('hidden');
    this.pause.classList.add('hidden');
  }

  showPause() {
    this.pause.classList.remove('hidden');
  }

  hidePause() {
    this.pause.classList.add('hidden');
  }

  showEnd(summary) {
    const won = summary.won;
    document.getElementById('end-eyebrow').textContent = won ? 'All six crystals banked' : 'Run over';
    const title = document.getElementById('end-title');
    title.textContent = won ? 'SKY RECLAIMED' : 'LOST TO THE VOID';
    title.classList.toggle('win', won);
    document.getElementById('end-reason').textContent = summary.reason;
    document.getElementById('end-crystals').textContent = `${summary.crystals}/${summary.crystalTotal}`;
    document.getElementById('end-placed').textContent = String(summary.placed);
    document.getElementById('end-time').textContent = formatClock(summary.elapsed);
    document.getElementById('end-integrity').textContent = `${Math.round(summary.integrity * 100)}%`;
    document.getElementById('end-score').textContent = String(summary.score);
    this.end.classList.remove('hidden');
    this.pause.classList.add('hidden');
  }

  hideEnd() {
    this.end.classList.add('hidden');
  }
}
