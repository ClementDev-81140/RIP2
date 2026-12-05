import './ui/style.css';
import { SIM } from './data/battle.ts';
import { Camera, type CameraMode } from './render/camera.ts';
import { Renderer } from './render/renderer.ts';
import {
  H_DROPPED,
  H_GENERATION,
  H_MAX_X,
  H_MAX_Y,
  H_MIN_X,
  H_MIN_Y,
  H_SIM_MS,
  H_SIM_TIME,
  H_TICK,
  H_STEPS,
  H_TEAM0,
  H_TEAM1,
  H_COUNT,
  type ToWorker,
} from './sim/protocol.ts';
import { BenchRunner, formatBenchResult, parseBenchParam, type BenchResult } from './ui/bench.ts';
import { Hud } from './ui/hud.ts';
import { CameraInput } from './ui/input.ts';

declare global {
  interface Window {
    /** Résultat du banc d'essai (lu par les scripts de mesure automatisés). */
    __RIP2_BENCH__?: BenchResult;
    /** État exposé pour les vérifications automatisées. */
    __RIP2__?: { ready: boolean; frames: number; snapshots: number; units: number; camera: CameraMode };
  }
}

function showError(message: string): void {
  const e = document.getElementById('erreur');
  if (e) {
    e.textContent = message;
    e.hidden = false;
  }
}

function start(): void {
  const params = new URLSearchParams(location.search);
  const benchUnits = parseBenchParam(location.search);
  const units = benchUnits ?? SIM.defaultUnits;
  const seed = SIM.defaultSeed;

  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  let renderer: Renderer;
  try {
    renderer = new Renderer(canvas);
  } catch (err) {
    showError(
      "Impossible de démarrer l'affichage : ce navigateur ou cet appareil ne prend pas en charge WebGL2. " +
        "Essayez un navigateur récent (Firefox, Chrome, Edge, Safari) avec l'accélération matérielle activée.",
    );
    console.error(err);
    return;
  }

  const camera = new Camera();
  if (params.get('camera') === '3d') camera.mode = '3d';
  const hud = new Hud();
  hud.setGpu(renderer.gpuName);
  const state = { ready: false, frames: 0, snapshots: 0, units, camera: camera.mode };
  window.__RIP2__ = state;

  const worker = new Worker(new URL('./sim/worker.ts', import.meta.url), { type: 'module' });
  const send = (m: ToWorker): void => worker.postMessage(m);
  const tickMs = 1000 / SIM.tickHz;
  let generation = 1; // le worker numérote ses réinitialisations à partir de 1
  let framed = false;
  let lastSnapshotAt = performance.now();
  let paused = false;
  const bounds = new Float32Array(4);
  const bench = benchUnits !== null ? new BenchRunner(benchUnits) : null;

  worker.onmessage = (e: MessageEvent<ArrayBuffer>): void => {
    const buf = e.data;
    const snap = new Float32Array(buf);
    if (snap[H_GENERATION] === generation) {
      renderer.upload(snap);
      lastSnapshotAt = performance.now();
      state.snapshots++;
      hud.setCounts(snap[H_COUNT]!, snap[H_TEAM0]!, snap[H_TEAM1]!);
      const steps = snap[H_STEPS]!;
      hud.onSnapshot(snap[H_SIM_MS]!, steps, snap[H_TICK]!, snap[H_SIM_TIME]!);
      bench?.onSnapshot(snap[H_SIM_MS]!, steps, snap[H_DROPPED]!, snap[H_TICK]!, snap[H_SIM_TIME]!);
      if (!framed) {
        bounds[0] = snap[H_MIN_X]!;
        bounds[1] = snap[H_MIN_Y]!;
        bounds[2] = snap[H_MAX_X]!;
        bounds[3] = snap[H_MAX_Y]!;
        renderer.setBounds(bounds[0], bounds[1], bounds[2], bounds[3]);
        renderer.resize(canvas, camera);
        const mode = camera.mode;
        camera.frame(bounds[0], bounds[1], bounds[2], bounds[3]);
        camera.mode = mode;
        framed = true;
        state.ready = true;
      }
    }
    // Rend le tampon au worker pour qu'il le réutilise (aucune allocation côté simulation).
    worker.postMessage(buf, [buf]);
  };
  worker.onerror = (e): void => {
    showError(`Erreur de la simulation : ${e.message}`);
  };

  const setMode = (mode: CameraMode): void => {
    camera.setMode(mode);
    state.camera = mode;
    document.getElementById('btn-2d')?.classList.toggle('actif', mode === '2d');
    document.getElementById('btn-3d')?.classList.toggle('actif', mode === '3d');
  };
  const frame = (): void => {
    camera.frame(bounds[0]!, bounds[1]!, bounds[2]!, bounds[3]!);
  };
  const restart = (): void => {
    generation++;
    framed = false;
    send({ type: 'init', units, seed });
  };
  const pauseBtn = document.getElementById('btn-pause');
  const togglePause = (): void => {
    paused = !paused;
    send({ type: 'pause', paused });
    if (pauseBtn) {
      pauseBtn.textContent = paused ? 'Reprendre' : 'Pause';
      pauseBtn.classList.toggle('actif', paused);
    }
  };
  const input = new CameraInput(canvas, camera, {
    toggleCamera: () => setMode(camera.mode === '2d' ? '3d' : '2d'),
    frame,
    restart,
    togglePause,
  });
  document.getElementById('btn-2d')?.addEventListener('click', () => setMode('2d'));
  document.getElementById('btn-3d')?.addEventListener('click', () => setMode('3d'));
  document.getElementById('btn-cadrer')?.addEventListener('click', frame);
  document.getElementById('btn-recommencer')?.addEventListener('click', restart);
  pauseBtn?.addEventListener('click', togglePause);
  setMode(camera.mode);

  // Banc d'essai.
  const benchPanel = document.getElementById('bench');
  const benchState = document.getElementById('bench-etat');
  const benchOut = document.getElementById('bench-resultat');
  if (bench && benchPanel) benchPanel.hidden = false;

  send({ type: 'init', units, seed });

  let lastFrame = performance.now();
  let benchLabelAt = 0;
  const loop = (now: number): void => {
    const dtMs = now - lastFrame;
    lastFrame = now;
    renderer.resize(canvas, camera);
    input.update(Math.min(0.1, dtMs / 1000));
    const alpha = paused ? 1 : Math.min(1, (performance.now() - lastSnapshotAt) / tickMs);
    renderer.render(camera, alpha);
    state.frames++;
    hud.onFrame(now, paused);

    if (bench && state.ready && bench.phase !== 'termine') {
      if (bench.onFrame(now, dtMs)) {
        const r = bench.finish(now, {
          camera: camera.mode,
          resolution: `${camera.width}x${camera.height}`,
          gpu: renderer.gpuName,
        });
        window.__RIP2_BENCH__ = r;
        console.info('[RIP2 banc d’essai]', JSON.stringify(r));
        if (benchState) benchState.textContent = 'Mesure terminée.';
        if (benchOut) benchOut.textContent = formatBenchResult(r);
      } else if (benchState && now - benchLabelAt > 250) {
        benchLabelAt = now;
        const label = bench.phase === 'prechauffage' ? 'Préchauffage' : 'Mesure';
        benchState.textContent = `${label}… ${Math.max(0, bench.remainingS(now)).toFixed(1)} s · ${units.toLocaleString('fr-FR')} unités`;
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

start();
