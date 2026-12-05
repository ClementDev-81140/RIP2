import './ui/style.css';
import { DUEL_PRESETS, FIELD, SIM, type DuelArmy } from './data/battle.ts';
import { ORDER_NAMES } from './data/combat.ts';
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
  H_PHASE,
  H_BATTLE_TIME,
  H_VALUE0,
  H_VALUE1,
  H_START_VALUE0,
  H_START_VALUE1,
  H_PROJ_COUNT,
  H_DEATHS,
  type ToWorker,
} from './sim/protocol.ts';
import { formatDuelQuery, parseDuelQuery } from './sim/duelspec.ts';
import { type BattleSetup, demoSetup, duelSetup, setupUnitCount } from './sim/setup.ts';
import { PHASE_EGALITE, PHASE_EN_COURS, PHASE_VICTOIRE_CYAN, PHASE_VICTOIRE_MAGENTA } from './sim/world.ts';
import { DuelPanel } from './ui/duel.ts';
import { BenchRunner, formatBenchResult, parseBenchParam, type BenchResult } from './ui/bench.ts';
import { Hud } from './ui/hud.ts';
import { CameraInput } from './ui/input.ts';

declare global {
  interface Window {
    /** Résultat du banc d'essai (lu par les scripts de mesure automatisés). */
    __RIP2_BENCH__?: BenchResult;
    /** État exposé pour les vérifications automatisées. */
    __RIP2__?: {
      ready: boolean;
      frames: number;
      snapshots: number;
      units: number;
      camera: CameraMode;
      /** PHASE_* de la bataille en cours, temps de bataille, morts, projectiles affichés, éclats. */
      phase: number;
      battleTime: number;
      deaths: number;
      projectiles: number;
      particles: number;
      maxProjectiles: number;
    };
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
  const seedParam = Math.floor(Number(params.get('graine') ?? params.get('seed') ?? SIM.defaultSeed));
  let seed = Number.isFinite(seedParam) ? seedParam : SIM.defaultSeed;
  let duelArmies: readonly [DuelArmy, DuelArmy] | null = null;
  let duelError = '';
  if (benchUnits === null) {
    try {
      const d = parseDuelQuery(location.search);
      if (d) {
        duelArmies = d.armies;
        if (d.seed !== null) seed = d.seed;
      }
    } catch (err) {
      duelError = err instanceof Error ? err.message : String(err);
    }
  }
  const makeSetup = (): BattleSetup => {
    if (benchUnits !== null) return demoSetup(benchUnits, seed, FIELD.ecartBanc);
    if (duelArmies) return duelSetup(duelArmies[0], duelArmies[1], seed);
    return demoSetup(SIM.defaultUnits, seed);
  };
  let setup = makeSetup();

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
  const state = {
    ready: false,
    frames: 0,
    snapshots: 0,
    units: setupUnitCount(setup),
    camera: camera.mode,
    phase: PHASE_EN_COURS,
    battleTime: 0,
    deaths: 0,
    projectiles: 0,
    particles: 0,
    maxProjectiles: 0,
  };
  window.__RIP2__ = state;

  const worker = new Worker(new URL('./sim/worker.ts', import.meta.url), { type: 'module' });
  const send = (m: ToWorker): void => worker.postMessage(m);
  const tickMs = 1000 / SIM.tickHz;
  let generation = 0; // restart() passe à 1, comme le premier init du worker
  let framed = false;
  let lastSnapshotAt = performance.now();
  let paused = false;
  const bounds = new Float32Array(4);
  const bench = benchUnits !== null ? new BenchRunner(benchUnits) : null;

  // Bandeau de fin de bataille.
  const banner = document.getElementById('bandeau')!;
  const bannerTitle = document.getElementById('bandeau-titre')!;
  const bannerDetail = document.getElementById('bandeau-detail')!;
  const fr = (v: number, d = 0): string => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const PHASE_TEXT: Record<number, string> = {
    [PHASE_EN_COURS]: 'en cours',
    [PHASE_VICTOIRE_CYAN]: 'victoire cyan',
    [PHASE_VICTOIRE_MAGENTA]: 'victoire magenta',
    [PHASE_EGALITE]: 'égalité',
  };
  let bannerShown = false;
  const showBanner = (snap: Float32Array): void => {
    const phase = snap[H_PHASE]!;
    const v0 = snap[H_VALUE0]!;
    const v1 = snap[H_VALUE1]!;
    const s0 = snap[H_START_VALUE0]!;
    const s1 = snap[H_START_VALUE1]!;
    bannerTitle.textContent =
      phase === PHASE_VICTOIRE_CYAN ? 'Victoire cyan' : phase === PHASE_VICTOIRE_MAGENTA ? 'Victoire magenta' : 'Égalité';
    bannerTitle.className = `bandeau-titre ${phase === PHASE_VICTOIRE_CYAN ? 'cyan' : phase === PHASE_VICTOIRE_MAGENTA ? 'magenta' : ''}`;
    const pct = (v: number, s: number): string => (s > 0 ? `${fr((100 * v) / s)} %` : '–');
    bannerDetail.replaceChildren();
    const line = (cls: string, text: string): void => {
      const d = document.createElement('div');
      d.className = cls;
      d.textContent = text;
      bannerDetail.append(d);
    };
    line('', `Durée : ${fr(snap[H_BATTLE_TIME]!, 1)} s`);
    line('cyan', `Cyan : ${fr(snap[H_TEAM0]!)} survivants · valeur restante ${fr(v0)} / ${fr(s0)} or (${pct(v0, s0)})`);
    line('magenta', `Magenta : ${fr(snap[H_TEAM1]!)} survivants · valeur restante ${fr(v1)} / ${fr(s1)} or (${pct(v1, s1)})`);
    banner.hidden = false;
    bannerShown = true;
  };

  worker.onmessage = (e: MessageEvent<ArrayBuffer>): void => {
    const buf = e.data;
    const snap = new Float32Array(buf);
    if (snap[H_GENERATION] === generation) {
      renderer.upload(snap);
      const phase = snap[H_PHASE]!;
      state.phase = phase;
      state.battleTime = snap[H_BATTLE_TIME]!;
      state.deaths = snap[H_DEATHS]!;
      state.projectiles = snap[H_PROJ_COUNT]!;
      state.maxProjectiles = Math.max(state.maxProjectiles, state.projectiles);
      bench?.onCombat(snap[H_DEATHS]!, snap[H_PROJ_COUNT]!);
      hud.setBattle(
        performance.now(),
        snap[H_BATTLE_TIME]!,
        PHASE_TEXT[phase] ?? '',
        snap[H_VALUE0]!,
        snap[H_START_VALUE0]!,
        snap[H_VALUE1]!,
        snap[H_START_VALUE1]!,
        snap[H_PROJ_COUNT]!,
        phase !== PHASE_EN_COURS,
      );
      if (phase !== PHASE_EN_COURS && !bannerShown && !bench) showBanner(snap);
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
    bannerShown = false;
    banner.hidden = true;
    renderer.effects.clear();
    state.units = setupUnitCount(setup);
    state.maxProjectiles = 0;
    const o = setup.armies;
    hud.setOrders(`${ORDER_NAMES[o[0].order === 1 ? 'tenir' : 'marche']} · ${ORDER_NAMES[o[1].order === 1 ? 'tenir' : 'marche']}`);
    send({ type: 'init', setup });
  };
  const duelRoot = document.getElementById('duel')!;
  const duel = new DuelPanel(duelRoot, {
    launch: (armies, s) => {
      duelArmies = armies;
      seed = s;
      setup = makeSetup();
      history.replaceState(null, '', formatDuelQuery(armies, s) + (camera.mode === '3d' ? '&camera=3d' : ''));
      restart();
    },
    demo: (s) => {
      duelArmies = null;
      seed = s;
      setup = makeSetup();
      history.replaceState(null, '', `?graine=${s}${camera.mode === '3d' ? '&camera=3d' : ''}`);
      restart();
    },
  });
  duel.setSeed(seed);
  if (duelArmies) duel.setArmies(duelArmies);
  else duel.selectPreset(DUEL_PRESETS[0]!.id);
  // Panneau ouvert d'office (sauf banc d'essai) : c'est l'outil de test de cette étape.
  if (!bench && !params.has('cache')) duel.toggle(true);
  if (duelError) showError(`Adresse de duel invalide : ${duelError}`);
  document.getElementById('btn-duel')?.addEventListener('click', () => duel.toggle());
  document.getElementById('bandeau-rejouer')?.addEventListener('click', () => restart());
  document.getElementById('bandeau-fermer')?.addEventListener('click', () => (banner.hidden = true));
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
    toggleDuel: () => duel.toggle(),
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

  restart();

  let lastFrame = performance.now();
  let benchLabelAt = 0;
  const loop = (now: number): void => {
    const dtMs = now - lastFrame;
    lastFrame = now;
    renderer.resize(canvas, camera);
    input.update(Math.min(0.1, dtMs / 1000));
    const alpha = paused ? 1 : Math.min(1, (performance.now() - lastSnapshotAt) / tickMs);
    renderer.effects.update(paused ? 0 : Math.min(0.1, dtMs / 1000));
    state.particles = renderer.effects.particleCount;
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
        benchState.textContent = `${label}… ${Math.max(0, bench.remainingS(now)).toFixed(1)} s · ${state.units.toLocaleString('fr-FR')} unités`;
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

start();
