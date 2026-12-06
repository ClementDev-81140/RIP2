// Écran des modes Tactique et Rassemblement (cahier §8) : liste des puzzles et des défis, contexte de la
// préparation (armée imposée ou achetée), boutique du budget, bataille, progrès propre aux modes.
// Ne lit ni n'écrit jamais la sauvegarde de campagne : le seul stockage touché ici est le progrès des
// modes (MODES_STOCKAGE.cleProgres) ; les brouillons de formation passent par PrepScreen.setContext,
// sous les clés MODES_STOCKAGE.cleBrouillon* (une par puzzle ou défi).
import { ORDER_NAMES } from '../data/combat.ts';
import { MODES, MODES_STOCKAGE } from '../data/modes.ts';
import { DEFIS, type Challenge } from '../data/rassemblement.ts';
import { TACTIQUE, type TacticPuzzle } from '../data/tactique.ts';
import { KIND_COUNT, UNITS } from '../data/units.ts';
import { GRAINE_RASSEMBLEMENT, GRAINE_TACTIQUE, scenarioSetup } from '../modes/battle.ts';
import { type ModesProgress, type ModesStore, loadProgress, recordWin, solved, writeProgress } from '../modes/progress.ts';
import { budgetLeft, buyUnits, cellsOf, maxBuy, shapeAllowed, spent } from '../modes/rassemblement.ts';
import { enemyFormation, ownedArray } from '../prep/battle.ts';
import type { BattleSetup } from '../sim/setup.ts';
import type { PrepScreen, ShopGauge, ShopTile, TileShop } from './prep.ts';

export type ScenarioMode = 'tactique' | 'rassemblement';

export interface ModesCallbacks {
  message(text: string): void;
  /** Le scénario (donc le champ, les zones, l'ennemi) a changé. */
  battleChanged(): void;
  /** Rassemblement : achat réussi (son d'achat). */
  bought?(): void;
}

const fr = (v: number, d = 0): string => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

function $(id: string): HTMLElement {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Élément manquant : #${id}`);
  return e;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function safeStore(): ModesStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const empty = (): number[] => new Array<number>(KIND_COUNT).fill(0);

export class ModesScreen implements TileShop {
  private readonly prep: PrepScreen;
  private readonly cb: ModesCallbacks;
  private readonly store: ModesStore | null;
  /** Mode affiché, ou null quand la campagne a la main (Campagne, Commandement). */
  mode: ScenarioMode | null = null;
  puzzle: TacticPuzzle | null = null;
  defi: Challenge | null = null;
  progress: ModesProgress;
  /** Armées achetées en Rassemblement, par défi, en mémoire seulement (rien n'est conservé). */
  private readonly bought = new Map<string, number[]>();

  constructor(prep: PrepScreen, cb: ModesCallbacks, store: ModesStore | null = safeStore()) {
    this.prep = prep;
    this.cb = cb;
    this.store = store;
    this.progress = loadProgress(store);
    $('btn-niveaux').addEventListener('click', () => {
      if (this.mode) this.renderList();
    });
    $('btn-rendre').addEventListener('click', () => this.refund());
  }

  /** Puzzle ou défi en cours. */
  get scenario(): TacticPuzzle | Challenge | null {
    return this.mode === 'tactique' ? this.puzzle : this.mode === 'rassemblement' ? this.defi : null;
  }

  /** Entre dans un mode : dernier puzzle choisi, sinon le premier non résolu. */
  enter(mode: ScenarioMode, id?: string): void {
    this.mode = mode;
    const list: readonly (TacticPuzzle | Challenge)[] = mode === 'tactique' ? TACTIQUE : DEFIS;
    const current = mode === 'tactique' ? this.puzzle : this.defi;
    const pick = list.find((s) => s.id === id) ?? current ?? list.find((s) => !solved(this.progress, s.id)) ?? list[0]!;
    this.select(pick.id, false);
  }

  leave(): void {
    this.mode = null;
    this.prep.shop = null;
  }

  select(id: string, announce = true): void {
    if (this.mode === 'tactique') {
      const p = TACTIQUE.find((x) => x.id === id);
      if (!p) return;
      this.puzzle = p;
      this.prep.shop = null;
      this.prep.reserveName = 'armée imposée';
      this.prep.setContext(ownedArray(p.armee), MODES_STOCKAGE.cleBrouillonTactique + p.id, false, 'Tactique : pas de Roi');
      this.prep.setEnemyBattle(p, announce ? `Tactique ${p.numero} : ${p.nom}` : undefined);
    } else if (this.mode === 'rassemblement') {
      const d = DEFIS.find((x) => x.id === id);
      if (!d) return;
      this.defi = d;
      this.prep.shop = this;
      this.prep.reserveName = 'armée achetée';
      this.prep.setContext(this.owned(), MODES_STOCKAGE.cleBrouillonRassemblement + d.id, d.roiPermis, 'Roi interdit dans ce défi');
      this.prep.setEnemyBattle(d, announce ? `Rassemblement ${d.numero} : ${d.nom}` : undefined);
    }
    this.refreshHeader();
    this.cb.battleChanged();
  }

  // ---------------------------------------------------------------- bataille et résultat

  /** Bataille du scénario en cours (graine fixe : même formation + mêmes ordres = même bataille). */
  setup(): BattleSetup | null {
    const sc = this.scenario;
    if (!sc) return null;
    const seed = (this.mode === 'tactique' ? GRAINE_TACTIQUE : GRAINE_RASSEMBLEMENT) + sc.numero;
    const king = this.mode === 'rassemblement' && this.defi!.roiPermis;
    return scenarioSetup(this.prep.player, this.prep.enemy, sc, this.prep.order, { seed, king });
  }

  /** Fin de bataille : une victoire est notée dans le progrès des modes (clé à part). */
  recordResult(won: boolean, time: number): { first: boolean; best: number | null } | null {
    const sc = this.scenario;
    if (!sc) return null;
    const first = won && !solved(this.progress, sc.id);
    if (won) {
      this.progress = recordWin(this.progress, sc.id, time);
      writeProgress(this.store, this.progress);
    }
    return { first, best: this.progress.fiches[sc.id]?.meilleurTemps ?? null };
  }

  /** Puzzle ou défi suivant, ou null au dernier. */
  next(): TacticPuzzle | Challenge | null {
    const sc = this.scenario;
    if (!sc) return null;
    const list: readonly (TacticPuzzle | Challenge)[] = this.mode === 'tactique' ? TACTIQUE : DEFIS;
    return list[sc.numero] ?? null;
  }

  solvedCount(mode: ScenarioMode): number {
    return (mode === 'tactique' ? TACTIQUE : DEFIS).filter((s) => solved(this.progress, s.id)).length;
  }

  // ---------------------------------------------------------------- en-tête et liste

  refreshHeader(): void {
    const sc = this.scenario;
    if (!sc) return;
    const or = $('or');
    if (this.mode === 'tactique') {
      $('or-montant').textContent = 'Armée imposée';
      or.title = 'Tactique : armée imposée, ni recrutement, ni or, ni Roi';
      or.classList.add('essai');
      $('etiquette').textContent = `Tactique ${sc.numero} · ${sc.nom}`;
    } else {
      const d = this.defi!;
      $('or-montant').textContent = `${fr(budgetLeft(d, this.owned()))} / ${fr(d.budget)} or`;
      or.title = 'Rassemblement : budget du défi restant / budget total (rien n’est conservé)';
      or.classList.remove('essai');
      $('etiquette').textContent = `Rassemblement ${sc.numero} · ${sc.nom}`;
    }
    $('etiquette').title = `Ennemi en ${ORDER_NAMES[sc.ordre]}`;
    $('btn-rendre').hidden = this.mode !== 'rassemblement';
    ($('btn-rendre') as HTMLButtonElement).disabled = this.mode === 'rassemblement' && spent(this.owned()) === 0;
  }

  renderList(): void {
    const mode = this.mode;
    if (!mode) return;
    const list = $('niveaux-liste');
    list.replaceChildren();
    $('niveaux-titre').textContent = MODES[mode].nom;
    $('niveaux-regles').textContent = MODES[mode].regles;
    const all: readonly (TacticPuzzle | Challenge)[] = mode === 'tactique' ? TACTIQUE : DEFIS;
    list.append(make('div', 'liste-titre', `${mode === 'tactique' ? 'Puzzles' : 'Défis'} · ${this.solvedCount(mode)} / ${all.length} réussis`));
    const current = this.scenario?.id;
    for (const sc of all) {
      const item = make('button', 'niveau');
      item.type = 'button';
      item.dataset.niveau = sc.id;
      item.classList.toggle('actif', sc.id === current);
      const rec = this.progress.fiches[sc.id];
      const done = (rec?.victoires ?? 0) > 0;
      const head = make('span', 'niveau-tete');
      head.append(make('span', 'niveau-nom', `${sc.numero}. ${sc.nom}`), make('span', `mode-reussi${done ? ' obtenu' : ''}`, done ? 'Réussi ✓' : 'À faire'));
      const f = enemyFormation(sc);
      const best = rec?.meilleurTemps != null ? ` · record ${fr(rec.meilleurTemps, 1)} s` : '';
      const info = make('span', 'niveau-valeur');
      info.append(make('span', 'magenta', `${fr(f.count)} ennemis · ${fr(f.value())} or`), document.createTextNode(best));
      item.append(head, info);
      if ('armee' in sc) {
        const army = Object.entries(sc.armee)
          .map(([id, n]) => `${fr(n ?? 0)} ${UNITS.find((u) => u.id === id)?.nom ?? id}`)
          .join(', ');
        item.append(make('span', 'niveau-heroique', `Votre armée : ${army}`));
      } else {
        const forms = sc.formes ? sc.formes.map((id) => UNITS.find((u) => u.id === id)?.nom ?? id).join(', ') : 'toutes les formes';
        item.append(make('span', 'niveau-heroique', `Budget : ${fr(sc.budget)} or · ${forms}${sc.roiPermis ? '' : ' · sans Roi'}`));
      }
      const goal = sc.objectif === 'survivre' ? ` Objectif : tenir ${fr(sc.dureeMax)} s.` : '';
      item.append(make('span', 'niveau-desc', `${sc.description} Ordre ennemi : ${ORDER_NAMES[sc.ordre]}.${goal}`));
      if ('indice' in sc) {
        const hint = make('details', 'mode-indice');
        hint.append(make('summary', '', 'Indice'), make('span', '', sc.indice));
        hint.addEventListener('click', (e) => e.stopPropagation());
        item.append(hint);
      }
      item.addEventListener('click', () => {
        this.select(sc.id);
        this.prep.showPanel('niveaux', false);
      });
      list.append(item);
    }
  }

  // ---------------------------------------------------------------- boutique du Rassemblement

  private owned(): number[] {
    const d = this.defi;
    if (!d) return empty();
    let o = this.bought.get(d.id);
    if (!o) {
      o = empty();
      this.bought.set(d.id, o);
    }
    return o;
  }

  private zoneCells(): number {
    return this.prep.player.cols * this.prep.player.rows;
  }

  shopTile(k: number): ShopTile {
    const d = this.defi!;
    const u = UNITS[k]!;
    const owned = this.owned();
    if (!shapeAllowed(d, k)) {
      return { unlocked: false, cap: 0, max: 0, reason: 'forme interdite dans ce défi', unlockCost: 0, unlockOk: false, forbidden: true };
    }
    const max = maxBuy(d, owned, k, this.zoneCells());
    const left = budgetLeft(d, owned);
    const reason = max > 0 ? '' : left < u.or ? `Budget insuffisant : il reste ${fr(left)} or` : 'Plus de place dans la zone de déploiement';
    return { unlocked: true, cap: (owned[k] ?? 0) + max, max, reason, unlockCost: 0, unlockOk: false };
  }

  places(): { occupees: number; disponibles: number } {
    return { occupees: cellsOf(this.owned()), disponibles: this.zoneCells() };
  }

  buy(kind: number, n: number): void {
    const d = this.defi;
    if (!d) return;
    const r = buyUnits(d, this.owned(), kind, n, this.zoneCells());
    if (!r.ok) {
      this.cb.message(r.raison);
      return;
    }
    this.bought.set(d.id, r.owned);
    this.prep.setContext(r.owned, MODES_STOCKAGE.cleBrouillonRassemblement + d.id, d.roiPermis, 'Roi interdit dans ce défi');
    this.refreshHeader();
    this.cb.bought?.();
  }

  unlock(): void {
    this.cb.message('Rassemblement : pas de déblocage, seules les formes du défi sont en vente');
  }

  /** Rend toute l'armée achetée : budget plein, formation vidée. */
  refund(): void {
    const d = this.defi;
    if (this.mode !== 'rassemblement' || !d) return;
    this.bought.set(d.id, empty());
    this.prep.setContext(empty(), MODES_STOCKAGE.cleBrouillonRassemblement + d.id, d.roiPermis, 'Roi interdit dans ce défi');
    this.refreshHeader();
    this.cb.message(`Armée rendue : ${fr(d.budget)} or à dépenser`);
  }

  gauge(): ShopGauge {
    const d = this.defi!;
    const s = spent(this.owned());
    const placed = this.prep.player.value();
    return {
      text: `Dépensé : ${fr(s)} / ${fr(d.budget)} or`,
      title: `Budget du défi : ${fr(d.budget)} or. Dépensé : ${fr(s)} or. Armée placée : ${fr(placed)} or. « Rendre l’armée » rembourse tout.`,
      fill: d.budget > 0 ? s / d.budget : 0,
      full: s >= d.budget,
    };
  }
}
