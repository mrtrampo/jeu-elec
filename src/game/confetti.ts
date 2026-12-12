/**
 * Confettis et serpentins : overlay canvas 2D au-dessus de toute l'interface,
 * pour la célébration de fin de niveau. Non interactif, il se détruit lui-même
 * à la fin de sa durée de vie.
 */

const COLORS = ['#ffb74d', '#f4c95d', '#ff7043', '#7ee08a', '#79c8ff', '#ff8a75', '#ffffff'];
const N_CONFETTI = 150;
const N_STREAMERS = 16;

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vrot: number;
  color: string;
  /** Phase de tangage : le rectangle « bascule » périodiquement. */
  swing: number;
}

interface Streamer {
  x: number;
  y: number;
  vy: number;
  amp: number;
  freq: number;
  phase: number;
  len: number;
  width: number;
  color: string;
}

const rand = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)]!;

function spawnConfetti(w: number, h: number): Confetti[] {
  return Array.from({ length: N_CONFETTI }, () => ({
    x: rand(0, w),
    y: rand(-0.5 * h, -10),
    vx: rand(-40, 40),
    vy: rand(160, 420),
    w: rand(5, 11),
    h: rand(3, 7),
    rot: rand(0, Math.PI * 2),
    vrot: rand(-6, 6),
    color: pick(COLORS),
    swing: rand(0, Math.PI * 2),
  }));
}

function spawnStreamers(w: number, h: number): Streamer[] {
  return Array.from({ length: N_STREAMERS }, () => ({
    x: rand(0.05, 0.95) * w,
    y: rand(-0.4 * h, -20),
    vy: rand(220, 420),
    amp: rand(14, 34),
    freq: rand(5, 9),
    phase: rand(0, Math.PI * 2),
    len: rand(70, 150),
    width: rand(3, 6),
    color: pick(COLORS),
  }));
}

/**
 * Lance une pluie de confettis et de serpentins pendant `durationMs` :
 * chute + dérive, fondu sur le dernier quart du temps, puis nettoyage.
 * Silencieux si l'utilisateur demande à limiter les animations.
 */
export function burstConfetti(durationMs = 2000): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  document.getElementById('confetti')?.remove();
  const canvas = document.createElement('canvas');
  canvas.id = 'confetti';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);

  const confetti = spawnConfetti(w, h);
  const streamers = spawnStreamers(w, h);
  const t0 = performance.now();
  let raf = 0;

  // Positions calculées en fonction directe du temps écoulé : la pluie tombe
  // à la bonne vitesse même si la machine rend peu d'images par seconde.
  const frame = (now: number) => {
    const t = now - t0;
    const k = Math.min(1, t / durationMs);
    const tt = t / 1000;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = k > 0.75 ? Math.max(0, 1 - (k - 0.75) * 4) : 1;

    for (const c of confetti) {
      const swing = c.swing + tt * 7;
      const flap = 0.35 + 0.65 * Math.abs(Math.cos(swing));
      ctx.save();
      ctx.translate(c.x + c.vx * tt, c.y + c.vy * tt);
      ctx.rotate(c.rot + c.vrot * tt);
      ctx.scale(1, flap);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }

    for (const s of streamers) {
      const y = s.y + s.vy * tt;
      const phase = s.phase + tt * 4;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const f = i / 12;
        const px = s.x + Math.sin(phase + y / s.amp + f * s.freq) * s.amp * (1 - f * 0.4);
        const py = y - f * s.len;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    if (k < 1) raf = requestAnimationFrame(frame);
    else done();
  };
  const done = (): void => {
    cancelAnimationFrame(raf);
    canvas.remove();
  };
  raf = requestAnimationFrame(frame);
}
