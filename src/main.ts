import './ui/style.css';
import { DUEL_PRESETS, FIELD, SIM, type DuelArmy } from './data/battle.ts';
import { SCENE_COLORS, TEAM_ENEMY } from './data/colors.ts';
import { ORDER_NAMES } from './data/combat.ts';
import { PREP } from './data/prep.ts';
import { CAMPAIGN, levelLayout } from './data/campaign.ts';
import { GAME_MODES, type GameMode, MODES } from './data/modes.ts';
import { BENCH } from './data/settings.ts';
import { maxArmySetup } from './progress/maxarmy.ts';
import { KIND_COUNT, UNITS } from './data/units.ts';
import { prepSetup } from './prep/battle.ts';
import { solutionFormation } from './modes/battle.ts';
import { campaignSetup } from './progress/battle.ts';
import { type BattleOutcome, type Reward, armyGold, reserveCounts } from './progress/economy.ts';
import { packFormations } from './prep/snapshot.ts';
import { CAMERA_MODES, Camera, type CameraMode } from './render/camera.ts';
import { Renderer } from './render/renderer.ts';
import {
  H_BATTLE_TIME,
  H_COUNT,
  H_DEATHS,
  H_DROPPED,
  H_GENERATION,
  H_KIND_COUNTS,
  H_LOSSES,
  H_MAX_X,
  H_MAX_Y,
  H_MIN_X,
  H_MIN_Y,
  H_PHASE,
  H_PROJ_COUNT,
  H_RESERVE_LEFT,
  H_RESERVE_TIME,
  H_WAVES_LEFT,
  H_NEXT_WAVE,
  H_WAVE_UNITS,
  H_SIM_MS,
  H_SIM_TIME,
  H_START_VALUE0,
  H_START_VALUE1,
  H_STEPS,
  H_TEAM0,
  H_TEAM1,
  H_TICK,
  H_VALUE0,
  H_VALUE1,
  HEADER_FLOATS,
  INSTANCE_FLOATS,
  type ToWorker,
} from './sim/protocol.ts';
import { formatDuelQuery, parseDuelQuery } from './sim/duelspec.ts';
import { type BattleSetup, demoSetup, duelSetup, setupUnitCount } from './sim/setup.ts';
import { wallCells } from './sim/walls.ts';
import { PHASE_EGALITE, PHASE_EN_COURS, PHASE_VICTOIRE_JOUEUR, PHASE_VICTOIRE_ENNEMI } from './sim/world.ts';
import { CampaignScreen, starIcons } from './ui/campaign.ts';
import { CommandPanel } from './ui/command.ts';
import { ModesScreen } from './ui/modes.ts';
import { SandboxScreen } from './ui/sandbox.ts';
import { toFileObject } from './sandbox/level.ts';
import { BenchRunner, formatBenchResult, parseBenchLevel, parseBenchParam, type BenchResult } from './ui/bench.ts';
import { DuelPanel } from './ui/duel.ts';
import { Hud } from './ui/hud.ts';
import { CameraInput, type ToolHandler } from './ui/input.ts';
import { PrepScreen } from './ui/prep.ts';
import { SECOUSSES, type Options } from './data/options.ts';
import { loadOptions, particlesDef, qualityDef, urlOverrides } from './progress/options.ts';
import { Achievements, type BattleFacts, type ProgressFacts } from './progress/succes.ts';
import { pixelScale, setRenderQuality } from './render/scale.ts';
import { SoundEngine } from './ui/audio.ts';
import { OptionsScreen } from './ui/options.ts';
import { applyUiColors } from './ui/theme.ts';

// Couleurs d'équipe et d'interface du CSS tirées de src/data/colors.ts, avant tout affichage.
applyUiColors();

/** Écran courant : préparation, combat issu de la préparation, duel de test, banc d'essai. */
export type AppMode = 'preparation' | 'combat' | 'duel' | 'banc';

declare global {
  interface Window {
    /** Résultat du banc d'essai (lu par les scripts de mesure automatisés). */
    __RIP2_BENCH__?: BenchResult;
    /** État exposé pour les vérifications automatisées (Playwright). */
    __RIP2__?: {
      ready: boolean;
      mode: AppMode;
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
      paused: boolean;
      speed: number;
      /** Préparation : unités placées par forme, Roi, effectif ennemi, outil, bataille d'essai. */
      placed: number[];
      king: boolean;
      /** Position (monde) du Roi magenta en préparation. */
      kingAt: [number, number] | null;
      enemy: number;
      tool: string;
      battle: string;
      /** Texte du dernier résultat affiché. */
      result: string;
      /** Campagne : or, améliorations acquises, niveau choisi (null = bataille d'essai), étoiles. */
      gold: number;
      skills: number;
      level: string | null;
      stars: number;
      army: number[];
      /** Blocs de mur affichés, et intégrité moyenne (0-1). */
      walls: number;
      wallIntegrity: number;
      /** Réserve du joueur restant à déployer (unités). */
      reserveLeft: number;
      /** Vagues ennemies encore à venir. */
      wavesLeft: number;
      /** Unités magenta vivantes sur le champ (dernier instantané). */
      magenta: number;
      /** Or gagné par la dernière bataille de campagne (null si aucune). */
      lastGold: number | null;
      lastNotes: string;
      /** Mode de jeu (menu principal), puzzle ou défi en cours (Tactique, Rassemblement), menu ouvert. */
      jeu: GameMode;
      scenario: string | null;
      menu: boolean;
      /** Commandement : points de Bataille (dernier instantané), commandes envoyées, cible choisie. */
      bataille: number;
      commands: number;
      target: number;
      /** Puzzles et défis réussis (progrès des modes, clé à part). */
      solved: { tactique: number; rassemblement: number };
      /** Bac à sable : éditeur ouvert, outil, terrain, unités cyan, niveaux enregistrés, formes débloquées, nom. */
      bacasable: { editor: boolean; tool: string; terrain: number; enemy: number; levels: number; unlocked: string[]; name: string };
      /** Étape 8 : options en vigueur, son (état du contexte, sons joués), succès obtenus, secousse, chutes de Roi. */
      options: Options;
      audio: { etat: string; joues: Record<string, number> };
      succes: string[];
      shake: number;
      kingFalls: number;
      /** Taille du canevas (pixels de rendu) : suit l'option « Qualité ». */
      canvas: [number, number];
    };
    /** Aides aux tests : conversion monde -> pixels CSS de la page, import d'une sauvegarde. */
    __RIP2_TEST__?: {
      worldToCss(x: number, y: number): [number, number] | null;
      importSave(text: string): boolean;
      /**
       * Ordres par groupe de la formation peinte (numéro, ordre, attente, ancien trajet, flèche
       * [poignée, pointe], chemin suivi en combat, nombre d'unités), ordre de l'armée.
       */
      orders(): {
        army: string;
        groups: { g: number; ordre: string; attente: number; trajet: number[]; fleche: number[] | null; chemin: number[]; n: number }[];
      };
      /** Aperçu affiché sous le pointeur : unités qui seront posées (kind, c, r…), refusées, gommées. */
      preview(): { ok: number[]; bad: number[]; gomme: number[] };
      /** Cellules (kind, c, r…) de toutes les unités peintes. */
      cells(): number[];
      /** Centre (monde) d'un groupe et sa flèche [départ, poignée, pointe], pour viser au doigt. */
      groupCenter(g: number): [number, number] | null;
      /** Tactique, Rassemblement : pose la solution vérifiée du puzzle ou du défi (avec les unités possédées). */
      loadSolution(): boolean;
      /** Bac à sable : niveau en cours (objet du fichier exporté), import d'un texte de fichier. */
      sandboxLevel(): Record<string, unknown> | null;
      sandboxImport(text: string): boolean;
    };
  }
}

const fr = (v: number, d = 0): string => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

function $(id: string): HTMLElement {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Élément manquant : #${id}`);
  return e;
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
  // Banc d'essai : ?bench=N (bataille de démonstration) ou ?bench=n48 (niveau, armée maximale).
  const benchLevelId = parseBenchLevel(location.search);
  const benchLevel = benchLevelId !== null ? (CAMPAIGN.find((l) => l.id === benchLevelId) ?? null) : null;
  const benchLevelSetup = benchLevel ? maxArmySetup(benchLevel) : null;
  const benchUnits = benchLevelSetup ? setupUnitCount(benchLevelSetup) : parseBenchParam(location.search);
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
  let demo = params.has('demo');
  let mode: AppMode = benchUnits !== null ? 'banc' : duelArmies || demo ? 'duel' : 'preparation';

  // Options (étape 8) : lues avant le rendu (la qualité fixe la résolution du canevas).
  const storage = ((): Storage | null => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  const storedOptions = loadOptions(storage);
  // Lu une fois : l'adresse est réécrite ensuite (préparation), sans ces paramètres.
  const urlOptions = urlOverrides(storedOptions, location.search);
  let options = urlOptions;
  /** Champs imposés par l'adresse (?qualite=…) : jamais enregistrés tant que le joueur n'y touche pas. */
  const overridden = new Set((Object.keys(options) as (keyof Options)[]).filter((k) => options[k] !== storedOptions[k]));
  const applyQuality = (o: Options): void => {
    const q = qualityDef(o.qualite);
    setRenderQuality(q.densiteMax, q.echelle);
  };
  applyQuality(options);

  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const overlay = document.getElementById('calque') as HTMLCanvasElement;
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

  renderer.effects.particleMult = particlesDef(options.particules).mult;
  const sound = new SoundEngine(options);
  const achievements = new Achievements(storage);

  const camera = new Camera();
  const camParam = params.get('camera');
  if (camParam === '3d' || camParam === 'survol') camera.mode = camParam;
  const hud = new Hud();
  hud.setGpu(renderer.gpuName);

  // Message bref (toast).
  const msgEl = $('message');
  let msgTimer = 0;
  const message = (text: string): void => {
    msgEl.textContent = text;
    msgEl.hidden = false;
    clearTimeout(msgTimer);
    msgTimer = window.setTimeout(() => (msgEl.hidden = true), 2600);
  };

  let prep: PrepScreen;
  let campaign: CampaignScreen | null = null;
  let modes: ModesScreen | null = null;
  let sandbox: SandboxScreen | null = null;
  /** Mode de jeu choisi au menu principal. */
  const jeuParam = params.get('mode');
  let jeu: GameMode = GAME_MODES.includes(jeuParam as GameMode) ? (jeuParam as GameMode) : 'campagne';
  /** Réserve (compétence Réserves) de la bataille de campagne en cours. */
  let reserveAtStart: number[] = [];
  let staticSnap: Float32Array | undefined;
  const renforts = $('btn-renforts') as HTMLButtonElement;
  /** Mode « déployer les renforts » : le prochain appui sur le champ pose la réserve. */
  let deploying = false;
  const showPrepArmies = (): void => {
    staticSnap = packFormations(prep.player, prep.enemy, staticSnap);
    renderer.upload(staticSnap);
    state.placed = Array.from(prep.player.placed);
    state.king = prep.player.king >= 0;
    state.kingAt = state.king ? [prep.player.centerX(prep.player.king), prep.player.centerY(prep.player.king)] : null;
    state.enemy = prep.enemy.count;
    state.battle = prep.battle.id;
  };

  const state: NonNullable<Window['__RIP2__']> = {
    ready: false,
    mode,
    frames: 0,
    snapshots: 0,
    units: 0,
    camera: camera.mode,
    phase: PHASE_EN_COURS,
    battleTime: 0,
    deaths: 0,
    projectiles: 0,
    particles: 0,
    maxProjectiles: 0,
    paused: false,
    speed: 1,
    placed: [],
    king: false,
    kingAt: null,
    enemy: 0,
    tool: 'pinceau',
    battle: '',
    result: '',
    gold: 0,
    skills: 0,
    level: null,
    stars: 0,
    army: [],
    walls: 0,
    wallIntegrity: 1,
    reserveLeft: 0,
    wavesLeft: 0,
    magenta: 0,
    lastGold: null,
    lastNotes: '',
    jeu: 'campagne',
    scenario: null,
    menu: false,
    bataille: 0,
    commands: 0,
    target: -1,
    solved: { tactique: 0, rassemblement: 0 },
    bacasable: { editor: false, tool: '', terrain: 0, enemy: 0, levels: 0, unlocked: [], name: '' },
    options,
    // Lecture directe (état du contexte, compteurs de sons joués) : toujours à jour.
    audio: {
      get etat(): string {
        return sound.state;
      },
      joues: sound.played as Record<string, number>,
    },
    succes: Object.keys(achievements.state.obtenus),
    shake: 0,
    kingFalls: 0,
    canvas: [0, 0],
  };
  window.__RIP2__ = state;
  /** Secousse en cours (pixels), achat pendant le clic en cours (étape 8). */
  let shake = 0;
  let purchased = false;

  /** Murs du niveau choisi (villes), PV pleins ; aucun en bataille d'essai. */
  const syncWalls = (): void => {
    const l = sandbox?.isActive ? sandbox.level : (modes?.scenario ?? campaign?.level);
    const c = prep.layout.champ;
    const cells = l?.terrain ? wallCells(l.terrain, c.minX, c.minY, c.maxX, c.maxY) : [];
    renderer.setWalls(cells, TEAM_ENEMY);
    state.walls = cells.length;
    state.wallIntegrity = 1;
  };
  /** Unités de la réserve magenta déjà déployées (comptées dans l'effectif de départ). */
  const syncSandboxState = (): void => {
    if (!sandbox) return;
    state.bacasable = {
      editor: sandbox.editorOpen,
      tool: sandbox.tool,
      terrain: sandbox.level.terrain.length,
      enemy: prep.enemy.count,
      levels: sandbox.levels.list().length,
      unlocked: UNITS.filter((_, k) => sandbox!.unlocked[k]).map((u) => u.id),
      name: sandbox.level.nom,
    };
  };
  const reserveDeployed = (s: BattleSetup, snap: Float32Array): number => {
    let total = 0;
    for (const c of s.armies[0].reserve ?? []) total += c;
    return total > 0 ? Math.max(0, total - (snap[H_RESERVE_LEFT]! | 0)) : 0;
  };
  const syncCampaignState = (): void => {
    state.jeu = jeu;
    state.scenario = modes?.scenario?.id ?? null;
    if (modes) state.solved = { tactique: modes.solvedCount('tactique'), rassemblement: modes.solvedCount('rassemblement') };
    if (sandbox) syncSandboxState();
    if (!campaign) return;
    const m = campaign.summary();
    if (mode === 'preparation' && m.gold < state.gold && (m.army.reduce((a, b) => a + b, 0) > state.army.reduce((a, b) => a + b, 0) || m.skills > state.skills)) {
      purchased = true;
      sound.play('achat');
      // Améliorations achetées : succès « arbre complet ».
      if (m.skills > state.skills) window.setTimeout(() => noteAchievements(achievements.record(null, progressFacts())), 0);
    }
    state.gold = m.gold;
    state.skills = m.skills;
    state.level = m.level;
    state.stars = m.stars;
    state.army = m.army;
  };

  // ------------------------------------------------------------------ étape 8 : options, sons, succès
  const progressFacts = (): ProgressFacts => {
    const m = campaign?.summary();
    return {
      ...(m ? { etoiles: m.stars, ameliorations: m.skills } : {}),
      ...(modes ? { tactiqueResolus: modes.solvedCount('tactique'), rassemblementResolus: modes.solvedCount('rassemblement') } : {}),
    };
  };
  const applyOptions = (o: Options): void => {
    options = o;
    state.options = o;
    sound.setOptions(o);
    renderer.effects.particleMult = particlesDef(o.particules).mult;
    if (!o.secousses) shake = 0;
    const before = pixelScale();
    applyQuality(o);
    if (pixelScale() !== before) renderer.resize(canvas, camera);
    prep.drawOverlay(true);
  };
  const optionsScreen = new OptionsScreen(options, storage, sound, achievements, { changed: applyOptions, progress: progressFacts }, (o, touched) => {
    // Un champ imposé par l'adresse n'est enregistré que si le joueur l'a réglé dans l'écran.
    for (const k of touched) overridden.delete(k);
    const out = { ...o };
    for (const k of overridden) (out as Record<string, unknown>)[k] = storedOptions[k];
    return out;
  });
  function noteAchievements(ids: readonly string[]): void {
    state.succes = Object.keys(achievements.state.obtenus);
    optionsScreen.announce(ids as Parameters<OptionsScreen['announce']>[0]);
  }
  // Clics de l'interface : un son discret par bouton ; un achat (or de campagne dépensé) a son propre son.
  document.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest?.('button');
    if (b && !b.disabled && !purchased) sound.play('clic');
    purchased = false;
  });

  const worker = new Worker(new URL('./sim/worker.ts', import.meta.url), { type: 'module' });
  const send = (m: ToWorker): void => worker.postMessage(m);
  let generation = 0; // restart() passe à 1, comme le premier init du worker
  let reframe = true;
  let lastSnapshotAt = performance.now();
  let paused = false;
  let speed = 1;
  const bounds = new Float32Array(4);
  const bench =
    benchUnits === null ? null : benchLevelSetup ? new BenchRunner(benchUnits, BENCH.niveauPrechauffageS, BENCH.niveauMesureS) : new BenchRunner(benchUnits);
  let setup: BattleSetup | null = null;

  // Centre de l'action pour la caméra SURVOL (calculé sur les instantanés reçus).
  const action = { x: 0, y: 0, extent: 100 };
  const measureAction = (snap: Float32Array): void => {
    const n = snap[H_COUNT]! | 0;
    if (n === 0) return;
    const sx = [0, 0];
    const sy = [0, 0];
    const cnt = [0, 0];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      const o = HEADER_FLOATS + i * INSTANCE_FLOATS;
      const x = snap[o + 2]!;
      const y = snap[o + 3]!;
      const t = snap[o + 5]! % 2 >= 0.5 ? 1 : 0;
      sx[t]! += x;
      sy[t]! += y;
      cnt[t]!++;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    // Entre les deux armées s'il en reste deux (là où les fronts se rencontrent), sinon sur les survivants.
    if (cnt[0]! > 0 && cnt[1]! > 0) {
      action.x = (sx[0]! / cnt[0]! + sx[1]! / cnt[1]!) / 2;
      action.y = (sy[0]! / cnt[0]! + sy[1]! / cnt[1]!) / 2;
    } else {
      const t = cnt[0]! > 0 ? 0 : 1;
      action.x = sx[t]! / cnt[t]!;
      action.y = sy[t]! / cnt[t]!;
    }
    action.extent = Math.max(20, maxX - minX, maxY - minY);
  };

  // ------------------------------------------------------------------ bandeau (duel) et résultat (combat)
  const banner = $('bandeau');
  const bannerTitle = $('bandeau-titre');
  const bannerDetail = $('bandeau-detail');
  const PHASE_TEXT: Record<number, string> = {
    [PHASE_EN_COURS]: 'en cours',
    [PHASE_VICTOIRE_JOUEUR]: 'victoire magenta',
    [PHASE_VICTOIRE_ENNEMI]: 'victoire cyan',
    [PHASE_EGALITE]: 'égalité',
  };
  let endShown = false;
  const showBanner = (snap: Float32Array): void => {
    const phase = snap[H_PHASE]!;
    const v0 = snap[H_VALUE0]!;
    const v1 = snap[H_VALUE1]!;
    const s0 = snap[H_START_VALUE0]!;
    const s1 = snap[H_START_VALUE1]!;
    bannerTitle.textContent =
      phase === PHASE_VICTOIRE_JOUEUR ? 'Victoire magenta' : phase === PHASE_VICTOIRE_ENNEMI ? 'Victoire cyan' : 'Égalité';
    bannerTitle.className = `bandeau-titre ${phase === PHASE_VICTOIRE_JOUEUR ? 'joueur' : phase === PHASE_VICTOIRE_ENNEMI ? 'ennemi' : ''}`;
    const pct = (v: number, s: number): string => (s > 0 ? `${fr((100 * v) / s)} %` : '–');
    bannerDetail.replaceChildren();
    const line = (cls: string, text: string): void => {
      const d = document.createElement('div');
      d.className = cls;
      d.textContent = text;
      bannerDetail.append(d);
    };
    line('', `Durée : ${fr(snap[H_BATTLE_TIME]!, 1)} s`);
    line('joueur', `Magenta : ${fr(snap[H_TEAM0]!)} survivants · valeur restante ${fr(v0)} / ${fr(s0)} or (${pct(v0, s0)})`);
    line('ennemi', `Cyan : ${fr(snap[H_TEAM1]!)} survivants · valeur restante ${fr(v1)} / ${fr(s1)} or (${pct(v1, s1)})`);
    banner.hidden = false;
  };

  const resultEl = $('resultat');
  const showResult = (r: {
    phase: number;
    time: number;
    alive0: number;
    alive1: number;
    start0: number;
    start1: number;
    v0: number;
    v1: number;
    s0: number;
    s1: number;
    kingAlive: boolean | null;
  }, reward: Reward | null = null, modeRecord: { first: boolean; best: number | null } | null = null): void => {
    const title = $('resultat-titre');
    const won = r.phase === PHASE_VICTOIRE_JOUEUR;
    const lost = r.phase === PHASE_VICTOIRE_ENNEMI;
    title.textContent = won ? 'VICTOIRE' : lost ? 'DÉFAITE' : 'ÉGALITÉ';
    title.className = `resultat-titre ${won ? 'joueur' : lost ? 'ennemi' : ''}`;
    const sc = modes?.scenario ?? null;
    const sbx = sandbox?.isActive ? sandbox.level : null;
    const lvl = sc || sbx ? null : (campaign?.level ?? null);
    const name = sbx
      ? `Bac à sable · ${sbx.nom}`
      : sc
      ? `${MODES[jeu].nom} ${sc.numero} · ${sc.nom}`
      : lvl
        ? `${jeu === 'commandement' ? 'Commandement · ' : ''}Niveau ${lvl.numero} · ${lvl.nom}`
        : `${prep.battle.nom} (essai)`;
    $('resultat-sous').textContent = `${name} · ${fr(r.time, 1)} s · ordre ${ORDER_NAMES[prep.order]}`;
    const stats = $('resultat-stats');
    stats.replaceChildren();
    const row = (k: string, v: string, cls = ''): void => {
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      if (cls) dd.className = cls;
      stats.append(dt, dd);
    };
    row('Ennemis vaincus', `${fr(r.start1 - r.alive1)} / ${fr(r.start1)} · ${fr(r.s1 - r.v1)} / ${fr(r.s1)} or`, 'ennemi');
    row('Pertes', `${fr(r.start0 - r.alive0)} / ${fr(r.start0)} · ${fr(r.s0 - r.v0)} / ${fr(r.s0)} or`, 'joueur');
    row('Survivants', `${fr(r.alive0)} magenta · ${fr(r.alive1)} cyan`);
    if (r.kingAlive !== null) row('Roi', r.kingAlive ? 'en vie' : 'tombé');
    if (reward && campaign) {
      const notes = [reward.notes.decisive ? 'DÉCISIVE' : '', reward.notes.heroique ? 'HÉROÏQUE' : '', reward.notes.maitrise ? 'MAÎTRISÉ' : '']
        .filter(Boolean)
        .join(' · ');
      row('Notes', notes || (won ? 'aucune' : '–'), notes ? 'joueur' : '');
      const parts = [`${fr(reward.part * 100, reward.part < 0.1 ? 1 : 0)} % de ${fr(reward.valeurTuee)} or tués`];
      if (reward.prime > 0) parts.push(`prime ${fr(reward.prime)} or`);
      let detail = parts.join(' + ');
      if (reward.multNotes > 1) detail += ` × ${fr(reward.multNotes, 1)} (notes)`;
      if (reward.multCompetences > 1) detail += ` × ${fr(reward.multCompetences, 2)} (améliorations)`;
      if (reward.primes > 0) detail += ` + ${fr(reward.primes)} (primes)`;
      row('Or gagné', `+${fr(reward.total)} or`, 'or-texte');
      row('Calcul', detail);
      const rec = campaign.save.niveaux[lvl!.id];
      const nStars = (rec?.victoires ?? 0) > 0 ? 1 + (rec?.decisive ? 1 : 0) + (rec?.heroique ? 1 : 0) : 0;
      row('Étoiles', reward.niveauMaitrise ? ' niveau MAÎTRISÉ' : '');
      stats.lastElementChild?.prepend(starIcons(nStars));
      row('Or disponible', `${fr(campaign.save.or)} or`);
      state.lastGold = reward.total;
      state.lastNotes = notes;
    } else if (sc && modeRecord) {
      row(jeu === 'tactique' ? 'Puzzle' : 'Défi', won ? (modeRecord.first ? 'réussi pour la première fois ✓' : 'réussi ✓') : 'à retenter', won ? 'joueur' : '');
      if (modeRecord.best !== null) row('Record', `${fr(modeRecord.best, 1)} s`);
      row('Campagne', 'sauvegarde non modifiée');
    } else if (sbx) {
      row('Bac à sable', 'ni or, ni étoiles, ni progression');
      row('Campagne', 'sauvegarde non modifiée');
    } else if (jeu === 'commandement' && lvl) {
      row('Commandes', `${fr(command.sent)} ordres et pouvoirs`);
      row('Or', 'Commandement : ni or ni étoiles');
    } else {
      row('Or', lvl ? '–' : 'bataille d\u2019essai : aucun or');
    }
    row('Retour', 'les soldats tombés reviennent à la préparation');
    const nextSc = won && sc ? modes!.next() : null;
    const next = won && !sc && !sbx ? campaign?.nextLevel() : null;
    $('res-suivant').hidden = !next && !nextSc;
    if (next) $('res-suivant').textContent = `Niveau ${next.numero} : ${next.nom}`;
    if (nextSc) $('res-suivant').textContent = `${MODES[jeu].nom} ${nextSc.numero} : ${nextSc.nom}`;
    state.result = `${title.textContent} · ${$('resultat-sous').textContent}`;
    resultEl.hidden = false;
    ($(next || nextSc ? 'res-suivant' : 'res-recommencer') as HTMLButtonElement).focus();
  };

  // ------------------------------------------------------------------ messages du worker
  let prevTeam0 = 0;
  let prevTeam1 = 0;
  let counterAt = 0;
  worker.onmessage = (e: MessageEvent<ArrayBuffer>): void => {
    const buf = e.data;
    const snap = new Float32Array(buf);
    if (snap[H_GENERATION] === generation && mode !== 'preparation') {
      renderer.upload(snap);
      if (mode !== 'banc') sound.onSnapshot(snap);
      if (options.secousses && mode !== 'banc') shake = Math.min(SECOUSSES.max, shake + renderer.effects.shakeImpulse);
      renderer.effects.shakeImpulse = 0;
      state.kingFalls = renderer.effects.kingFalls;
      const phase = snap[H_PHASE]!;
      state.phase = phase;
      state.battleTime = snap[H_BATTLE_TIME]!;
      state.deaths = snap[H_DEATHS]!;
      state.projectiles = snap[H_PROJ_COUNT]!;
      state.maxProjectiles = Math.max(state.maxProjectiles, state.projectiles);
      bench?.onCombat(snap[H_DEATHS]!, snap[H_PROJ_COUNT]!);
      if (command.active) {
        command.onSnapshot(snap, performance.now());
        state.bataille = command.bataille;
        state.commands = command.sent;
        state.target = command.target;
      }
      if (camera.mode === 'survol') measureAction(snap);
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
      // Compteur du haut en combat.
      const now = performance.now();
      if (setup && (now - counterAt > 200 || phase !== PHASE_EN_COURS)) {
        counterAt = now;
        const start0 = setup.armies[0].counts.reduce((x, y) => x + y, 0) + reserveDeployed(setup, snap);
        const start1 = setup.armies[1].counts.reduce((x, y) => x + y, 0) + (snap[H_WAVE_UNITS]! | 0);
        const a0 = snap[H_TEAM0]!;
        const a1 = snap[H_TEAM1]!;
        if (a0 !== prevTeam0 || a1 !== prevTeam1 || phase !== PHASE_EN_COURS) {
          prevTeam0 = a0;
          prevTeam1 = a1;
          $('cpt-joueur').textContent = `Magenta : ${fr(a0)} / ${fr(start0)}`;
          $('cpt-ennemi').textContent = `Cyan : ${fr(a1)} / ${fr(start1)}`;
          $('cpt-valeur-joueur').textContent = `${fr(snap[H_VALUE0]!)} or`;
          const tot = a0 + a1;
          $('cpt-barre-joueur').style.width = `${tot > 0 ? (100 * a0) / tot : 50}%`;
          $('cpt-barre-ennemi').style.width = `${tot > 0 ? (100 * a1) / tot : 50}%`;
        }
        const title = mode === 'combat' ? prep.battle.nom : 'Duel de test';
        // Vagues à venir et objectif « tenir » : le chronomètre utile est affiché.
        const waves = snap[H_WAVES_LEFT]! | 0;
        const next = snap[H_NEXT_WAVE]!;
        const waveTxt = phase === PHASE_EN_COURS && waves > 0 && next >= 0 ? ` · vague dans ${Math.ceil(next)} s${waves > 1 ? ` (${waves} à venir)` : ''}` : '';
        const hold = phase === PHASE_EN_COURS && setup.survive ? ` · tenir encore ${Math.ceil(Math.max(0, setup.maxTime - snap[H_BATTLE_TIME]!))} s` : '';
        $('cpt-titre').textContent = `${title} · ${PHASE_TEXT[phase]} · ${fr(snap[H_BATTLE_TIME]!, 1)} s${hold}${waveTxt}`;
        state.wavesLeft = waves;
      }
      if (mode === 'combat') {
        const left = snap[H_RESERVE_LEFT]! | 0;
        const t = snap[H_RESERVE_TIME]!;
        state.reserveLeft = left;
        const show = left > 0 && t > 0;
        renforts.hidden = !show;
        if (show) renforts.textContent = `Renforts (${fr(left)}) · ${Math.ceil(t)} s`;
        else if (deploying) setDeploying(false);
      }
      state.wallIntegrity = renderer.walls.integrity;
      if (phase !== PHASE_EN_COURS && !endShown && !bench) {
        endShown = true;
        // Fin de bataille (étape 8) : salve de l'armée gagnante, son du résultat (du point de vue magenta).
        if (phase === PHASE_VICTOIRE_JOUEUR || phase === PHASE_VICTOIRE_ENNEMI) renderer.effects.victory(snap, phase === PHASE_VICTOIRE_JOUEUR ? 0 : 1);
        sound.play(phase === PHASE_VICTOIRE_JOUEUR ? 'victoire' : phase === PHASE_VICTOIRE_ENNEMI ? 'defaite' : 'egalite');
        if (mode === 'duel') showBanner(snap);
        else if (mode === 'combat') {
          // Roi du joueur encore en vie ? (drapeau Roi sur un Cercle magenta, en tête des instances)
          let kingAlive: boolean | null = null;
          if (setup?.armies[0].king) {
            kingAlive = false;
            const circles = snap[H_KIND_COUNTS]! | 0;
            for (let i = 0; i < circles; i++) {
              const f = snap[HEADER_FLOATS + i * INSTANCE_FLOATS + 5]!;
              if (f >= 1.5 && f % 2 < 0.5) kingAlive = true;
            }
          }
          const s = setup!;
          const start0 = s.armies[0].counts.reduce((a, b) => a + b, 0) + reserveDeployed(s, snap);
          const start1 = s.armies[1].counts.reduce((a, b) => a + b, 0) + (snap[H_WAVE_UNITS]! | 0);
          const r = {
            phase,
            time: snap[H_BATTLE_TIME]!,
            alive0: snap[H_TEAM0]!,
            alive1: snap[H_TEAM1]!,
            start0,
            start1,
            v0: snap[H_VALUE0]!,
            v1: snap[H_VALUE1]!,
            s0: snap[H_START_VALUE0]!,
            s1: snap[H_START_VALUE1]!,
            kingAlive,
          };
          // Campagne : or, notes et fiche du niveau, enregistrés tout de suite (même si l'on quitte avant le résultat).
          let reward: Reward | null = null;
          // Tactique, Rassemblement : seul le progrès des modes est noté (jamais la sauvegarde de campagne).
          const modeRecord = modes?.scenario ? modes.recordResult(phase === PHASE_VICTOIRE_JOUEUR, r.time) : null;
          if (modeRecord) syncCampaignState();
          if (campaign?.level && !modes?.scenario && jeu === 'campagne') {
            const pertes: number[] = [];
            for (let k = 0; k < KIND_COUNT; k++) pertes.push(snap[H_LOSSES + TEAM_ENEMY * KIND_COUNT + k]!);
            const reserveUsed = reserveAtStart.some((n) => n > 0) && snap[H_RESERVE_LEFT]! === 0;
            const o: BattleOutcome = {
              victoire: phase === PHASE_VICTOIRE_JOUEUR,
              temps: r.time,
              valeurDepart: r.s0 + (reserveUsed ? armyGold(reserveAtStart) : 0),
              valeurFin: r.v0,
              valeurEnnemie: r.s1,
              pertesEnnemies: pertes,
            };
            reward = campaign.recordBattle(o);
            syncCampaignState();
          }
          // Succès (clé à part, jamais la sauvegarde de campagne). Bataille d'essai : seuls les compteurs avancent.
          const lvlNow = sandbox?.isActive || modes?.scenario ? null : (campaign?.level ?? null);
          const facts: BattleFacts = {
            jeu,
            victoire: phase === PHASE_VICTOIRE_JOUEUR,
            ennemisVaincus: Math.max(0, r.start1 - r.alive1),
            departJoueur: r.start0,
            pertes: Math.max(0, r.start0 - r.alive0),
            unites: r.start0 + r.start1,
            roiVivant: kingAlive,
            ...(lvlNow && jeu === 'campagne' ? { niveau: lvlNow.numero } : {}),
            ...(reward ? { decisive: reward.notes.decisive, heroique: reward.notes.heroique, maitrise: reward.niveauMaitrise } : {}),
            survivre: !!s.survive,
            commandes: command.sent,
          };
          noteAchievements(achievements.record(facts, progressFacts()));
          const gen = generation;
          window.setTimeout(() => {
            if (gen === generation && mode === 'combat') showResult(r, reward, modeRecord);
          }, PREP.delaiResultat);
        }
      }
      lastSnapshotAt = performance.now();
      state.snapshots++;
      hud.setCounts(snap[H_COUNT]!, snap[H_TEAM0]!, snap[H_TEAM1]!);
      state.magenta = snap[H_TEAM0]!;
      const steps = snap[H_STEPS]!;
      hud.onSnapshot(snap[H_SIM_MS]!, steps, snap[H_TICK]!, snap[H_SIM_TIME]!);
      bench?.onSnapshot(snap[H_SIM_MS]!, steps, snap[H_DROPPED]!, snap[H_TICK]!, snap[H_SIM_TIME]!);
      if (reframe) {
        bounds[0] = snap[H_MIN_X]!;
        bounds[1] = snap[H_MIN_Y]!;
        bounds[2] = snap[H_MAX_X]!;
        bounds[3] = snap[H_MAX_Y]!;
        renderer.setBounds(bounds[0], bounds[1], bounds[2], bounds[3]);
        renderer.resize(canvas, camera);
        const m = camera.mode;
        camera.frame(bounds[0], bounds[1], bounds[2], bounds[3]);
        camera.mode = m;
        reframe = false;
        state.ready = true;
      }
    }
    // Rend le tampon au worker pour qu'il le réutilise (aucune allocation côté simulation).
    worker.postMessage(buf, [buf]);
  };
  worker.onerror = (e): void => {
    showError(`Erreur de la simulation : ${e.message}`);
  };

  // ------------------------------------------------------------------ commandes
  const setCamera = (m: CameraMode): void => {
    camera.setMode(m);
    state.camera = m;
    for (const id of CAMERA_MODES) {
      const b = document.getElementById(`btn-${id}`);
      b?.classList.toggle('actif', id === m);
      b?.setAttribute('aria-pressed', String(id === m));
    }
    if (m === 'survol' && mode === 'preparation') {
      const c = prep.layout.champ;
      action.x = (c.minX + c.maxX) / 2;
      action.y = (c.minY + c.maxY) / 2;
      action.extent = (c.maxX - c.minX) * 0.8;
    }
  };
  /** Marges (pixels du canevas) occupées par l'interface, pour cadrer dans la partie libre. */
  const uiInsets = (): [number, number, number, number] => {
    const s = canvas.width / Math.max(1, canvas.clientWidth);
    const H = canvas.clientHeight;
    const rect = (id: string): DOMRect | null => {
      const el = document.getElementById(id);
      if (!el || el.hidden) return null;
      const r = el.getBoundingClientRect(); // offsetParent vaut null pour un élément fixe : on teste la taille
      return r.width > 0 && r.height > 0 ? r : null;
    };
    // Haut : compteur (combat) ou barre du haut ; bas : bandeau de préparation + caméras, ou contrôles de combat.
    const top = rect('compteur') ?? rect('haut');
    const bottom = rect('bas');
    const pad = 8;
    // Éditeur du Bac à sable : à gauche sur grand écran, en haut sur petit écran.
    const ed = rect('editeur');
    const wide = ed !== null && ed.width < canvas.clientWidth * 0.6;
    const left = ed && wide ? ed.right : 0;
    const topY = Math.max(top?.bottom ?? 0, ed && !wide ? ed.bottom : 0);
    return [(left + pad) * s, (topY + pad) * s, pad * s, ((bottom ? H - bottom.top : 0) + pad) * s];
  };
  let framedAt = -Infinity;
  const frameField = (): void => {
    camera.update();
    camera.frameInside(bounds[0]!, bounds[1]!, bounds[2]!, bounds[3]!, uiInsets());
    framedAt = performance.now();
  };
  /** Recadre au changement d'écran (les panneaux changent), sauf si le joueur a bougé la vue lui-même. */
  const reframeIfUntouched = (): void => {
    if (camera.mode !== 'survol' && camera.lastUserMs < framedAt) {
      const m = camera.mode;
      frameField();
      camera.mode = m;
    }
  };
  const setPaused = (p: boolean): void => {
    paused = p;
    state.paused = p;
    send({ type: 'pause', paused: p });
    const b = $('btn-pause');
    b.textContent = p ? 'Reprendre' : 'Pause';
    b.classList.toggle('actif', p);
  };
  const setSpeed = (s: number): void => {
    speed = s;
    state.speed = s;
    send({ type: 'speed', speed: s });
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-vitesse]')) {
      const on = Number(b.dataset.vitesse) === s;
      b.classList.toggle('actif', on);
      b.setAttribute('aria-pressed', String(on));
    }
    if (paused) setPaused(false);
  };

  const setMode = (m: AppMode): void => {
    mode = m;
    state.mode = m;
    document.body.dataset.mode = m;
    const editing = m === 'preparation' && !!sandbox?.editorOpen;
    prep.enabled = m === 'preparation' && !editing;
    if (m !== 'combat') command.stop();
    input.tool = editing ? sandbox : m === 'preparation' ? prep : m === 'combat' && command.active ? command.tool : null;
    resultEl.hidden = true;
    banner.hidden = true;
    if (m !== 'duel') duel.toggle(false);
    $('hud').hidden = !(infos || m === 'banc' || (m === 'duel' && !params.has('cache')));
    if (m === 'preparation' || m === 'combat') {
      renderer.setZones(prep.layout.zoneJoueur, prep.layout.zoneEnnemie, m === 'preparation' ? 1 : SCENE_COLORS.zoneCombat);
    } else {
      renderer.setZones(null, null);
      renderer.setWalls([]);
      state.walls = 0;
    }
    if (m !== 'combat') {
      renforts.hidden = true;
      if (deploying) setDeploying(false);
    }
    prep.drawOverlay(true);
  };

  /** (Re)lance la bataille `setup` dans le worker. */
  const launch = (s: BattleSetup, frameIt: boolean): void => {
    setup = s;
    generation++;
    reframe = frameIt;
    endShown = false;
    banner.hidden = true;
    resultEl.hidden = true;
    renderer.effects.clear();
    renderer.effects.shakeImpulse = 0;
    shake = 0;
    sound.reset();
    if (mode !== 'banc') sound.play('combat');
    state.units = setupUnitCount(s);
    state.maxProjectiles = 0;
    state.phase = PHASE_EN_COURS;
    state.result = '';
    prevTeam0 = -1;
    prevTeam1 = -1;
    const o = s.armies;
    const ng = o[0].groups?.length ?? 0;
    const mine = `${ORDER_NAMES[o[0].order === 1 ? 'tenir' : 'marche']}${ng > 0 ? ` · ${ng} groupe${ng > 1 ? 's' : ''}` : ''}`;
    hud.setOrders(`${mine} · ${ORDER_NAMES[o[1].order === 1 ? 'tenir' : 'marche']}`);
    $('ctrl-ordre').textContent = mine;
    command.start(s);
    if (mode === 'combat') input.tool = command.active ? command.tool : null;
    state.bataille = command.bataille;
    state.commands = 0;
    send({ type: 'init', setup: s });
    send({ type: 'speed', speed });
    setPaused(false);
  };

  const enterPreparation = (): void => {
    if (mode === 'banc') return;
    if (mode !== 'preparation') send({ type: 'pause', paused: true });
    paused = false;
    state.paused = false;
    setup = null;
    // Pas de generation++ ici : elle suit le compteur d'init du worker. En préparation, les instantanés sont ignorés.
    renderer.effects.clear();
    const c = prep.layout.champ;
    bounds.set([c.minX, c.minY, c.maxX, c.maxY]);
    renderer.setBounds(c.minX, c.minY, c.maxX, c.maxY);
    setMode('preparation');
    syncWalls();
    syncCampaignState();
    showPrepArmies();
    prep.refresh();
    reframeIfUntouched();
    state.phase = PHASE_EN_COURS;
    state.units = prep.player.count + prep.enemy.count;
    // Adresse de la préparation : « ?essai » si une bataille d'essai est choisie (rechargement), caméra.
    const q = [
      jeu === 'campagne' && campaign && !campaign.level ? 'essai' : `mode=${jeu}`,
      modes?.scenario ? `defi=${modes.scenario.id}` : '',
      camera.mode !== '2d' ? `camera=${camera.mode}` : '',
    ]
      .filter(Boolean)
      .join('&');
    history.replaceState(null, '', location.pathname + (q ? `?${q}` : ''));
  };

  const fight = (): void => {
    const lvl = campaign?.level ?? null;
    let s: BattleSetup;
    const scenarioSetup = modes?.scenario ? modes.setup() : null;
    if (sandbox?.isActive) {
      // Bac à sable : le niveau édité, armées peintes, atouts ; aucune progression.
      const why = sandbox.blocker();
      if (why) {
        message(why);
        return;
      }
      reserveAtStart = [];
      s = sandbox.setup()!;
    } else if (scenarioSetup) {
      reserveAtStart = [];
      s = scenarioSetup;
    } else if (jeu === 'commandement' && lvl && campaign) {
      // Commandement : armée et améliorations de la campagne, sans réserve ; ordres et pouvoirs en direct.
      reserveAtStart = [];
      s = { ...campaignSetup(prep.player, prep.enemy, lvl, prep.order, campaign.perks, []), commandement: true };
    } else if (lvl && campaign) {
      const perks = campaign.perks;
      reserveAtStart = reserveCounts(campaign.save.armee, prep.player.placed, perks.reserves);
      s = campaignSetup(prep.player, prep.enemy, lvl, prep.order, perks, reserveAtStart);
    } else {
      reserveAtStart = [];
      s = prepSetup(prep.player, prep.enemy, prep.order, prep.battle.ordre);
    }
    // Hors Bac à sable : les formes de la bataille y sont « rencontrées » (débloquées dans l'éditeur).
    if (!sandbox?.isActive && sandbox) {
      const fresh = sandbox.noteBattle(s);
      if (fresh.length > 0) window.setTimeout(() => message(`Bac à sable : ${fresh.join(', ')} débloqué${fresh.length > 1 ? 's' : ''}`), 300);
    }
    state.lastGold = null;
    state.lastNotes = '';
    setMode('combat');
    setDeploying(false);
    reframeIfUntouched();
    launch(s, false);
  };

  const makeDuelSetup = (): BattleSetup =>
    duelArmies && !demo ? duelSetup(duelArmies[0], duelArmies[1], seed) : demoSetup(SIM.defaultUnits, seed);

  const duelRoot = $('duel');
  const duel = new DuelPanel(duelRoot, {
    launch: (armies, s) => {
      duelArmies = armies;
      demo = false;
      seed = s;
      history.replaceState(null, '', formatDuelQuery(armies, s) + (camera.mode !== '2d' ? `&camera=${camera.mode}` : ''));
      setMode('duel');
      duel.toggle(true);
      launch(makeDuelSetup(), true);
    },
    demo: (s) => {
      demo = true;
      seed = s;
      history.replaceState(null, '', `?demo&graine=${s}${camera.mode !== '2d' ? `&camera=${camera.mode}` : ''}`);
      setMode('duel');
      duel.toggle(true);
      launch(makeDuelSetup(), true);
    },
  });
  duel.setSeed(seed);
  if (duelArmies) duel.setArmies(duelArmies);
  else duel.selectPreset(DUEL_PRESETS[0]!.id);
  if (duelError) showError(`Adresse de duel invalide : ${duelError}`);

  let infos = params.has('infos');
  const toggleInfos = (): void => {
    infos = !infos;
    $('hud').hidden = !infos && mode !== 'banc';
    $('btn-infos').classList.toggle('actif', infos);
  };

  const restartKey = (): void => {
    if (mode === 'combat') enterPreparation();
    else if (mode === 'duel' && setup) launch(setup, true);
  };

  const input = new CameraInput(canvas, camera, {
    toggleCamera: () => setCamera(CAMERA_MODES[(CAMERA_MODES.indexOf(camera.mode) + 1) % CAMERA_MODES.length]!),
    frame: frameField,
    restart: restartKey,
    togglePause: () => {
      if (mode === 'combat' || mode === 'duel') setPaused(!paused);
    },
    toggleDuel: () => {
      if (mode === 'banc') return;
      duel.toggle();
    },
    onKey: (e) => {
      if (optionsScreen.onKey(e)) return true;
      if (optionsScreen.open) return false;
      if (e.code === 'KeyI' && !e.ctrlKey && !e.metaKey) {
        toggleInfos();
        return true;
      }
      if (mode === 'preparation' && !menuEl.hidden) {
        if (e.code === 'Escape') {
          showMenu(false);
          return true;
        }
        return false;
      }
      if (mode === 'preparation' && sandbox?.onKey(e)) return true;
      if (mode === 'preparation') return prep.onKey(e);
      if (mode === 'combat' && command.onKey(e)) return true;
      if ((mode === 'combat' || mode === 'duel') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const sp = { Digit1: 1, Digit2: 2, Digit3: 4 }[e.code];
        if (sp) {
          setSpeed(sp);
          return true;
        }
        if (e.code === 'Escape' && !resultEl.hidden) {
          resultEl.hidden = true;
          return true;
        }
      }
      return false;
    },
  });

  const groundPt = new Float64Array(2);
  const deployTool: ToolHandler = {
    active: () => deploying,
    down: (x, y) => {
      if (!camera.screenToGround(x, y, groundPt)) return;
      send({ type: 'deploy', x: groundPt[0]!, y: groundPt[1]! });
      setDeploying(false);
      message('Renforts déployés');
    },
    move: () => {},
    up: () => {},
    cancel: () => {},
    hover: () => {},
    leave: () => {},
  };
  function setDeploying(on: boolean): void {
    deploying = on;
    renforts.classList.toggle('actif', on);
    renforts.setAttribute('aria-pressed', String(on));
    if (mode === 'combat') input.tool = on ? deployTool : command.active ? command.tool : null;
    if (on) message('Cliquez sur le champ, dans votre zone, pour déployer les renforts');
  }

  const command = new CommandPanel(camera, overlay, {
    send: (c) => send({ type: 'commande', commande: c }),
    message,
  });

  prep = new PrepScreen(camera, overlay, {
    changed: () => {
      showPrepArmies();
      state.units = prep.player.count + prep.enemy.count;
      sandbox?.changed();
    },
    fight,
    message,
  });
  const battleChanged = (): void => {
        // Champ et zones du niveau choisi (les grands niveaux ont un champ plus vaste) : recadrage s'il change.
        if (mode === 'preparation') {
          const c = prep.layout.champ;
          const changed = bounds[0] !== c.minX || bounds[1] !== c.minY || bounds[2] !== c.maxX || bounds[3] !== c.maxY;
          bounds.set([c.minX, c.minY, c.maxX, c.maxY]);
          renderer.setBounds(c.minX, c.minY, c.maxX, c.maxY);
          renderer.setZones(prep.layout.zoneJoueur, prep.layout.zoneEnnemie, 1);
          if (changed && camera.mode !== 'survol') {
            const m = camera.mode;
            frameField();
            camera.mode = m;
          }
        }
        syncWalls();
        syncCampaignState();
        if (mode === 'preparation') showPrepArmies();
  };
  campaign = new CampaignScreen(prep, { message, battleChanged, saveChanged: syncCampaignState }, params.has('essai'));
  modes = new ModesScreen(prep, {
    message,
    battleChanged,
    bought: () => {
      purchased = true;
      sound.play('achat');
    },
  });
  sandbox = new SandboxScreen(prep, camera, overlay, {
    // Enregistrer, charger, importer, supprimer : chacun s'annonce par un message ; état de test resynchronisé.
    message: (text) => {
      message(text);
      syncSandboxState();
    },
    battleChanged,
    armiesChanged: () => {
      showPrepArmies();
      state.units = prep.player.count + prep.enemy.count;
      syncSandboxState();
    },
    editing: (on) => {
      if (mode === 'preparation') {
        prep.enabled = !on;
        input.tool = on ? sandbox : prep;
        prep.refresh();
        prep.drawOverlay(true);
        reframeIfUntouched();
      }
      syncSandboxState();
    },
    saved: () => {
      if (achievements.grant('architecte')) noteAchievements(['architecte']);
    },
  });
  // Progression déjà acquise (étoiles, puzzles) au chargement : succès rattrapés.
  noteAchievements(achievements.record(null, progressFacts()));

  // ------------------------------------------------------------------ menu principal (cahier §8)
  const menuEl = $('menu-principal');
  const showMenu = (show: boolean): void => {
    menuEl.hidden = !show;
    state.menu = show;
    if (show) renderMenu();
  };
  /** Change de mode de jeu : la campagne ou l'écran des modes prend la main sur la préparation. */
  const setJeu = (m: GameMode, scenarioId?: string): void => {
    jeu = m;
    document.body.dataset.jeu = m;
    prep.showPanel('niveaux', false);
    prep.showPanel('ameliorations', false);
    prep.showPanel('sauvegarde', false);
    if (m !== 'bacasable') sandbox!.exit();
    if (m === 'tactique' || m === 'rassemblement') {
      campaign!.leave();
      modes!.enter(m, scenarioId);
    } else if (m === 'bacasable') {
      campaign!.leave();
      modes!.leave();
      // Armée de campagne possédée (lecture seule) : ses formes comptent comme rencontrées.
      sandbox!.enter(campaign!.summary().army);
    } else {
      modes!.leave();
      $('btn-rendre').hidden = true;
      campaign!.enter(m === 'commandement');
    }
    syncCampaignState();
    if (mode === 'preparation') enterPreparation();
  };
  const renderMenu = (): void => {
    const root = $('menu-modes');
    root.replaceChildren();
    const sum = campaign!.summary();
    const etat: Record<GameMode, string> = {
      campagne: sum.level ? `Niveau en cours : ${sum.level.replace(/^n/, '')} · ${fr(sum.gold)} or` : `${fr(sum.gold)} or`,
      tactique: `${modes!.solvedCount('tactique')} / 15 puzzles réussis`,
      commandement: `${CAMPAIGN.filter((l) => campaign!.isOpen(l.id)).length} niveaux débloqués en Campagne`,
      rassemblement: `${modes!.solvedCount('rassemblement')} / 15 défis réussis`,
      bacasable: `${sandbox!.levels.list().length} niveaux enregistrés · ${sandbox!.unlocked.filter(Boolean).length} / ${KIND_COUNT} formes débloquées`,
    };
    for (const m of GAME_MODES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `menu-mode${m === jeu ? ' actif' : ''}`;
      b.dataset.jeu = m;
      const name = document.createElement('span');
      name.className = 'menu-mode-nom';
      name.textContent = MODES[m].nom.toUpperCase();
      const resume = document.createElement('span');
      resume.className = 'menu-mode-resume';
      resume.textContent = MODES[m].resume;
      const st = document.createElement('span');
      st.className = 'menu-mode-etat';
      st.textContent = etat[m];
      b.append(name, resume, st);
      b.addEventListener('click', () => {
        showMenu(false);
        if (m !== jeu) setJeu(m);
      });
      root.append(b);
    }
  };
  $('btn-menu-principal').addEventListener('click', () => showMenu(true));
  document.body.dataset.jeu = jeu;
  if (jeu !== 'campagne') setJeu(jeu, params.get('defi') ?? undefined);
  syncWalls();
  syncCampaignState();

  // Boutons communs.
  for (const m of CAMERA_MODES) document.getElementById(`btn-${m}`)?.addEventListener('click', () => setCamera(m));
  // Hauteur des contrôles du combat : sur écran étroit, les caméras se placent au-dessus (CSS --controle-h).
  const controle = $('controle');
  const basEl = $('bas');
  const measureBottom = (): void => {
    const root = document.documentElement.style;
    const c = controle.getBoundingClientRect();
    root.setProperty('--controle-h', `${c.height}px`);
    const b = basEl.getBoundingClientRect(); // après --controle-h (le bas peut remonter au-dessus des contrôles)
    // Hauteur occupée en bas (bandeau ou contrôles) : les messages s'affichent au-dessus.
    const top = Math.min(b.height > 0 ? b.top : innerHeight, c.height > 0 ? c.top : innerHeight);
    root.setProperty('--bas-h', `${Math.max(0, innerHeight - top)}px`);
  };
  const bottomObserver = new ResizeObserver(measureBottom);
  bottomObserver.observe(controle);
  bottomObserver.observe(basEl);
  addEventListener('resize', measureBottom);
  // Petit écran : menu déroulant des boutons secondaires (fermé après chaque choix).
  const plus = $('btn-plus');
  const setPlus = (open: boolean): void => {
    $('secondaires').classList.toggle('ouvert', open);
    plus.setAttribute('aria-expanded', String(open));
    plus.classList.toggle('actif', open);
  };
  plus.addEventListener('click', () => setPlus(!$('secondaires').classList.contains('ouvert')));
  for (const b of $('secondaires').querySelectorAll('button')) b.addEventListener('click', () => setPlus(false));
  $('btn-cadrer').addEventListener('click', frameField);
  $('btn-infos').addEventListener('click', toggleInfos);
  $('btn-duel').addEventListener('click', () => duel.toggle());
  $('btn-pause').addEventListener('click', () => setPaused(!paused));
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-vitesse]')) {
    b.addEventListener('click', () => setSpeed(Number(b.dataset.vitesse)));
  }
  $('btn-recommencer').addEventListener('click', restartKey);
  $('btn-preparation').addEventListener('click', enterPreparation);
  $('res-recommencer').addEventListener('click', enterPreparation);
  $('res-suivant').addEventListener('click', () => {
    const nextSc = modes?.scenario ? modes.next() : null;
    if (nextSc) {
      modes!.select(nextSc.id);
      enterPreparation();
      return;
    }
    const next = campaign?.nextLevel();
    if (!next || !campaign) return;
    campaign.selectLevel(next.id);
    enterPreparation();
  });
  renforts.addEventListener('click', () => setDeploying(!deploying));
  $('res-rejouer').addEventListener('click', () => {
    if (setup) launch(setup, false);
  });
  $('res-voir').addEventListener('click', () => (resultEl.hidden = true));
  $('bandeau-rejouer').addEventListener('click', () => {
    if (setup) launch(setup, true);
  });
  $('bandeau-fermer').addEventListener('click', () => (banner.hidden = true));
  setCamera(camera.mode);
  setSpeed(1);
  $('btn-infos').classList.toggle('actif', infos);

  // Banc d'essai.
  const benchPanel = $('bench');
  const benchState = $('bench-etat');
  const benchOut = $('bench-resultat');

  if (mode === 'banc') {
    benchPanel.hidden = false;
    setMode('banc');
    if (benchLevel && benchLevelSetup) {
      const c = levelLayout(benchLevel).champ;
      const cells = benchLevel.terrain ? wallCells(benchLevel.terrain, c.minX, c.minY, c.maxX, c.maxY) : [];
      renderer.setWalls(cells, TEAM_ENEMY);
      state.walls = cells.length;
      launch(benchLevelSetup, true);
    } else {
      launch(demoSetup(benchUnits!, seed, FIELD.ecartBanc), true);
    }
  } else if (mode === 'duel') {
    setMode('duel');
    if (!params.has('cache')) duel.toggle(true);
    launch(makeDuelSetup(), true);
  } else {
    renderer.resize(canvas, camera);
    camera.update();
    enterPreparation();
    const m = camera.mode;
    frameField();
    camera.mode = m;
    state.ready = true;
    // Menu principal à l'ouverture, sauf si l'adresse choisit déjà l'écran (?mode=…, ?essai).
    if (!params.has('mode') && !params.has('essai')) showMenu(true);
  }

  window.__RIP2_TEST__ = {
    orders: () => ({
      army: prep.order,
      groups: prep.player.activeGroups().map((g) => {
        const d = prep.player.groups[g]!;
        return {
          g,
          ordre: d.ordre,
          attente: d.attente,
          trajet: [...d.trajet],
          fleche: d.fleche ? [...d.fleche] : null,
          chemin: prep.player.pathOf(g),
          n: prep.player.groupSize(g),
        };
      }),
    }),
    preview: () => {
      const p = prep.previewPlan();
      return { ok: p ? [...p.ok] : [], bad: p ? [...p.bad] : [], gomme: prep.erasePreview() };
    },
    cells: () => {
      const f = prep.player;
      const out: number[] = [];
      for (let id = 0; id < f.count; id++) out.push(f.kinds[id]!, f.col[id]!, f.row[id]!);
      return out;
    },
    groupCenter: (g) => {
      const ids = prep.player.groupIds(g);
      if (ids.length === 0) return null;
      let x = 0;
      let y = 0;
      for (const id of ids) {
        x += prep.player.centerX(id);
        y += prep.player.centerY(id);
      }
      return [x / ids.length, y / ids.length];
    },
    loadSolution: () => {
      const sc = modes?.scenario;
      if (!sc) return false;
      prep.loadFormation(solutionFormation(sc, sc.solution).toPattern(), 'Solution');
      prep.setOrder(sc.solution.ordre);
      return true;
    },
    sandboxLevel: () => (sandbox?.isActive ? toFileObject(sandbox.capture()) : null),
    sandboxImport: (text) => {
      const ok = sandbox?.isActive ? sandbox.importText(text, 'test') : false;
      syncCampaignState();
      return ok;
    },
    importSave: (text) => {
      const ok = campaign?.importText(text) ?? false;
      syncCampaignState();
      return ok;
    },
    worldToCss: (x, y) => {
      camera.update();
      const m = camera.viewProj;
      const cx = m[0]! * x + m[4]! * y + m[12]!;
      const cy = m[1]! * x + m[5]! * y + m[13]!;
      const w = m[3]! * x + m[7]! * y + m[15]!;
      if (w <= 1e-6) return null;
      const r = canvas.getBoundingClientRect();
      return [r.left + ((cx / w) * 0.5 + 0.5) * r.width, r.top + (1 - ((cy / w) * 0.5 + 0.5)) * r.height];
    },
  };

  let lastFrame = performance.now();
  let benchLabelAt = 0;
  const loop = (now: number): void => {
    const dtMs = now - lastFrame;
    lastFrame = now;
    renderer.resize(canvas, camera);
    if (overlay.width !== canvas.width || overlay.height !== canvas.height) {
      overlay.width = canvas.width;
      overlay.height = canvas.height;
    }
    const dt = Math.min(0.1, dtMs / 1000);
    input.update(dt);
    camera.updateSurvol(dt, now, action.x, action.y, action.extent);
    const tickMs = 1000 / SIM.tickHz / speed;
    const live = mode !== 'preparation';
    const alpha = !live || paused ? 1 : Math.min(1, (performance.now() - lastSnapshotAt) / tickMs);
    // Après la fin (salve de victoire), les effets reprennent le temps réel.
    renderer.effects.update(!live || paused ? 0 : state.phase !== PHASE_EN_COURS ? dt : dt * speed);
    state.particles = renderer.effects.particleCount;
    // Secousse (option) : petite oscillation amortie de la visée, en pixels CSS.
    if (shake > 0.05 && live && !paused) {
      const w = camera.worldPerPixel() * pixelScale() * shake;
      const ph = (now / 1000) * SECOUSSES.frequence * 2 * Math.PI;
      camera.shakeX = Math.sin(ph) * w;
      camera.shakeY = Math.cos(ph * 1.37 + 1) * w * 0.8;
      shake *= Math.exp(-SECOUSSES.amortissement * dt);
    } else {
      if (!live) shake = 0;
      camera.shakeX = 0;
      camera.shakeY = 0;
    }
    state.shake = shake;
    renderer.render(camera, alpha);
    if (mode === 'preparation') {
      prep.drawOverlay(true);
      sandbox?.drawOverlay();
    } else if (mode === 'combat') {
      prep.drawBattleOrders(state.battleTime);
      command.draw(state.battleTime);
    }
    state.frames++;
    state.tool = prep.tool;
    if (state.canvas[0] !== canvas.width || state.canvas[1] !== canvas.height) state.canvas = [canvas.width, canvas.height];
    hud.onFrame(now, paused);

    if (bench && state.ready && bench.phase !== 'termine') {
      if (bench.onFrame(now, dtMs)) {
        const r = bench.finish(now, {
          camera: camera.mode,
          resolution: `${camera.width}x${camera.height}`,
          gpu: renderer.gpuName,
        });
        if (benchLevelId !== null) r.niveau = benchLevelId;
        window.__RIP2_BENCH__ = r;
        console.info('[RIP2 banc d’essai]', JSON.stringify(r));
        benchState.textContent = 'Mesure terminée.';
        benchOut.textContent = formatBenchResult(r);
      } else if (now - benchLabelAt > 250) {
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
