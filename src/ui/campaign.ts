// Interface de la campagne : sauvegarde, liste des niveaux (et batailles d'essai), arbre des
// améliorations, achats depuis les cases de forme de la barre du bas (recrutement et déblocage),
// export / import de la sauvegarde.
// La logique (achats, gains, validation) est dans src/progress/ ; ce module ne fait qu'afficher.
import { CAMPAIGN, type CampaignLevel, hasCity, levelById } from '../data/campaign.ts';
import { ORDER_NAMES } from '../data/combat.ts';
import { PRACTICE_BATTLES, PREP, RESERVE_ESSAI, type PracticeBattle } from '../data/prep.ts';
import { BRANCH_NAMES, ROOT_SKILL, SKILLS, SKILL_COUNT, type SkillBranch, type SkillDef, skillById, skillChildren } from '../data/skills.ts';
import { MODES_STOCKAGE } from '../data/modes.ts';
import { UNITS } from '../data/units.ts';
import { enemyFormation, enemySummary, ownedArray } from '../prep/battle.ts';
import { footprint } from '../prep/formation.ts';

const footprintCells = (k: number): number => footprint(k) ** 2;
import {
  type BattleOutcome,
  RAISON_PLACE,
  type Reward,
  applyBattle,
  armyCells,
  enforcePlaceLimit,
  buySkill,
  levelGoldShares,
  maxRecruit,
  perksOfSave,
  placesDisponibles,
  recruit,
  recruitLimit,
  skillState,
} from '../progress/economy.ts';
import type { Perks } from '../progress/perks.ts';
import {
  type KeyValueStore,
  type SaveState,
  exportSave,
  isUnlocked,
  levelRecord,
  loadSave,
  newSave,
  parseSave,
  stars,
  writeSave,
} from '../progress/save.ts';
import { PANELS, type PrepScreen, type ShopTile, type TileShop } from './prep.ts';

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

function browserKeyValue(): KeyValueStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Étoiles d'un niveau, en texte (vérifications automatisées, lecteurs d'écran). */
export function starText(n: number): string {
  return `${n} / 3 étoiles`;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const STAR_POINTS = Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  const r = i % 2 === 0 ? 1 : 0.45;
  return `${(r * Math.cos(a)).toFixed(3)},${(r * Math.sin(a)).toFixed(3)}`;
}).join(' ');

/** Trois étoiles dessinées (SVG : ne dépend d'aucune police), `n` pleines. */
export function starIcons(n: number): HTMLSpanElement {
  const span = make('span', `etoiles${n === 3 ? ' maitrise' : ''}`);
  span.setAttribute('role', 'img');
  span.setAttribute('aria-label', starText(n));
  for (let i = 0; i < 3; i++) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '-1.1 -1.1 2.2 2.2');
    svg.classList.add('etoile');
    if (i < n) svg.classList.add('pleine');
    const poly = document.createElementNS(SVG_NS, 'polygon');
    poly.setAttribute('points', STAR_POINTS);
    svg.append(poly);
    span.append(svg);
  }
  return span;
}

const BRANCH_ORDER: readonly SkillBranch[] = ['economie', 'cercle', 'carre', 'triangle', 'losange'];

/** Nœud de l'arbre qui débloque chaque forme (null pour le Cercle, disponible d'emblée). */
export function unlockSkill(kind: number): SkillDef | null {
  const id = UNITS[kind]!.id;
  return SKILLS.find((s) => s.effets.some((e) => e.type === 'debloque' && e.forme === id)) ?? null;
}

export interface CampaignCallbacks {
  message(text: string): void;
  /** La bataille sélectionnée a changé (murs, cadrage…). */
  battleChanged(): void;
  /** La sauvegarde a changé (achat, recrutement, import, bataille…). */
  saveChanged(): void;
}

/**
 * État de la campagne affiché à l'écran : sauvegarde courante et contexte de la préparation
 * (niveau de campagne, ou bataille d'essai avec la réserve d'essai et sans or).
 */
export class CampaignScreen implements TileShop {
  save: SaveState;
  /** Niveau de campagne en préparation ; null = bataille d'essai. */
  level: CampaignLevel | null = null;
  /** Dernière récompense (affichée dans le résultat). */
  lastReward: Reward | null = null;
  /**
   * Faux pendant les modes Tactique et Rassemblement : la campagne ne touche plus à la préparation
   * (contexte, en-tête, liste des niveaux) jusqu'au retour en Campagne ou en Commandement.
   */
  active = true;
  /** Mode Commandement : mêmes niveaux et même armée, mais ni achat, ni or, ni étoiles. */
  commandMode = false;
  /** Règles des étoiles (texte d'origine de la liste des niveaux). */
  private readonly defaultRules = $('niveaux-regles').textContent ?? '';
  /** Dernière bataille d'essai choisie (retour en Campagne). */
  private lastPractice: string = PRACTICE_BATTLES[0]!.id;
  private readonly store: KeyValueStore | null;
  private readonly prep: PrepScreen;
  private readonly cb: CampaignCallbacks;
  private selectedSkill: string = ROOT_SKILL;

  constructor(prep: PrepScreen, cb: CampaignCallbacks, startInPractice: boolean) {
    this.prep = prep;
    this.cb = cb;
    this.store = browserKeyValue();
    const fit = this.fitPlaces(loadSave(this.store));
    this.save = fit.save;
    if (fit.note) {
      writeSave(this.store, this.save);
      // Annoncé une fois l'interface prête (le message s'affiche au-dessus de la barre).
      window.setTimeout(() => cb.message(fit.note), 0);
    }
    $('btn-ameliorations').addEventListener('click', () => {
      this.renderSkills();
      prep.showPanel('ameliorations');
    });
    $('btn-sauvegarde').addEventListener('click', () => {
      this.renderMenu();
      prep.showPanel('sauvegarde');
    });
    $('btn-niveaux').addEventListener('click', () => {
      if (this.active) this.renderLevels();
    });
    $('save-exporter').addEventListener('click', () => this.exportFile());
    $('save-importer').addEventListener('click', () => ($('save-fichier') as HTMLInputElement).click());
    $('save-fichier').addEventListener('change', (e) => void this.importFile(e.target as HTMLInputElement));
    $('save-nouvelle').addEventListener('click', () => this.resetSave());
    $('arbre-acheter').addEventListener('click', () => this.buySelected());
    if (startInPractice) this.selectPractice(PRACTICE_BATTLES[0]!.id, false);
    else this.selectLevel(this.startLevel().id, false);
    this.renderLevels();
  }

  get perks(): Perks {
    return perksOfSave(this.save);
  }

  /** Niveau ouvert au chargement : le dernier choisi s'il est jouable, sinon le premier. */
  private startLevel(): CampaignLevel {
    const cur = levelById(this.save.niveauCourant);
    return cur && isUnlocked(this.save, cur.id) ? cur : CAMPAIGN[0]!;
  }

  /** Remplace la sauvegarde (achat, gain, import) et met tout l'affichage à jour. */
  /** Armée possédée au-dessus de la place disponible (ancienne sauvegarde) : excédent retiré et remboursé. */
  private fitPlaces(s: SaveState): { save: SaveState; note: string } {
    const r = enforcePlaceLimit(s);
    if (r.rembourse === 0) return { save: s, note: '' };
    const nom = (k: number, n: number): string => (n < 2 ? UNITS[k]!.nom : UNITS[k]!.nom === 'Cerf-volant' ? 'Cerfs-volants' : `${UNITS[k]!.nom}s`);
    const parts = r.retires.flatMap((n, k) => (n > 0 ? [`${fr(n)} ${nom(k, n)}`] : []));
    const total = r.retires.reduce((a, b) => a + b, 0);
    return { save: r.save, note: `Plus de place sur le champ : ${parts.join(', ')} ${total > 1 ? 'retirés' : 'retiré'}, ${fr(r.rembourse)} or remboursés` };
  }

  private commit(s: SaveState): void {
    this.save = s;
    writeSave(this.store, s);
    if (this.active) {
      if (this.level) this.applyContext();
      this.refreshHeader();
      if (!$('niveaux').hidden) this.renderLevels();
    }
    if (!$('sauvegarde').hidden) this.renderMenu();
    if (!$('ameliorations').hidden) this.renderSkills();
    this.cb.saveChanged();
  }

  private applyContext(): void {
    // Achats depuis la barre du bas : seulement en campagne (pas en bataille d'essai ni en duel).
    this.prep.shop = this.level && !this.commandMode ? this : null;
    this.prep.reserveName = this.commandMode ? 'armée de campagne' : 'réserve d\u2019essai';
    if (this.level && this.commandMode) {
      // Commandement : l'armée de campagne telle quelle, avec un brouillon à part.
      this.prep.setContext(this.save.armee, MODES_STOCKAGE.cleBrouillonCommandement, this.perks.roi, 'Le Roi s\u2019obtient en Campagne (amélioration « Général »)');
    } else if (this.level) {
      const general = skillById('c_general');
      this.prep.setContext(
        this.save.armee,
        PREP.cleBrouillonCampagne,
        this.perks.roi,
        `Le Roi s\u2019obtient avec l\u2019amélioration « ${general?.nom ?? 'Général'} »`,
      );
    } else {
      this.prep.setContext(ownedArray(RESERVE_ESSAI), PREP.cleBrouillon, true);
    }
  }

  selectLevel(id: string, announce = true): void {
    const l = levelById(id);
    if (!l) return;
    if (!isUnlocked(this.save, id)) {
      this.cb.message('Gagnez le niveau précédent pour débloquer celui-ci');
      return;
    }
    this.level = l;
    if (this.save.niveauCourant !== id && !this.commandMode) {
      this.save = { ...this.save, niveauCourant: id };
      writeSave(this.store, this.save);
    }
    this.applyContext();
    this.prep.setEnemyBattle(l, announce ? `${this.commandMode ? 'Commandement · ' : ''}Niveau ${l.numero} : ${l.nom}` : undefined);
    this.refreshHeader();
    this.cb.battleChanged();
  }

  selectPractice(id: string, announce = true): void {
    const b = PRACTICE_BATTLES.find((p) => p.id === id);
    if (!b) return;
    this.level = null;
    this.lastPractice = id;
    this.applyContext();
    this.prep.setEnemyBattle(b, announce ? `Bataille d'essai : ${b.nom} (sans or)` : undefined);
    this.refreshHeader();
    this.cb.battleChanged();
  }

  /** Retour en Campagne (`commandMode` faux) ou passage en Commandement : la campagne reprend la main. */
  enter(commandMode: boolean): void {
    this.active = true;
    this.commandMode = commandMode;
    if (this.level || commandMode) this.selectLevel(this.level?.id ?? this.startLevel().id, false);
    else this.selectPractice(this.lastPractice, false);
  }

  /** Modes Tactique et Rassemblement : la campagne se met en retrait (sa sauvegarde n'est plus touchée). */
  leave(): void {
    this.active = false;
    this.commandMode = false;
  }

  /** Après une bataille de campagne : or, notes, fiche du niveau, sauvegarde. Rien hors Campagne. */
  recordBattle(o: BattleOutcome): Reward | null {
    if (!this.level || !this.active || this.commandMode) return null;
    const { save, reward } = applyBattle(this.save, this.level, o);
    this.lastReward = reward;
    this.commit(save);
    return reward;
  }

  /** Niveau suivant (s'il existe et est débloqué). */
  /** Le niveau est-il débloqué ? */
  isOpen(id: string): boolean {
    return isUnlocked(this.save, id);
  }

  nextLevel(): CampaignLevel | null {
    if (!this.level) return null;
    const n = CAMPAIGN[this.level.numero] ?? null;
    return n && isUnlocked(this.save, n.id) ? n : null;
  }

  // ---------------------------------------------------------------- en-tête

  refreshHeader(): void {
    if (!this.active) return;
    if (this.commandMode && this.level) {
      $('or-montant').textContent = 'Sans or';
      $('or').title = 'Commandement : armée de campagne, ni achat, ni or, ni étoiles';
      $('or').classList.add('essai');
      $('etiquette').textContent = `Commandement · Niveau ${this.level.numero} · ${this.level.nom}`;
      $('etiquette').title = `Ennemi en ${ORDER_NAMES[this.level.ordre]}${this.level.roi ? ', avec Roi' : ''}`;
      return;
    }
    const campaign = this.level !== null;
    $('or-montant').textContent = campaign ? `${fr(this.save.or)} or` : 'Essai : sans or';
    $('or').title = campaign
      ? `Or disponible · ${this.save.competences.length} / ${SKILL_COUNT} améliorations acquises`
      : 'Bataille d\u2019essai : réserve d\u2019essai, pas d\u2019achat ni de gain';
    $('or').classList.toggle('essai', !campaign);
    const b = this.prep.battle;
    $('etiquette').textContent = campaign ? `Niveau ${this.level!.numero} · ${this.level!.nom}` : `Essai · ${b.nom}`;
    $('etiquette').title = `Ennemi en ${ORDER_NAMES[b.ordre]}${b.roi ? ', avec Roi' : ''}`;
  }

  // ---------------------------------------------------------------- niveaux

  renderLevels(): void {
    const list = $('niveaux-liste');
    list.replaceChildren();
    $('niveaux-titre').textContent = this.commandMode ? 'Commandement' : 'Niveaux';
    $('niveaux-regles').textContent = this.commandMode
      ? 'Votre armée de campagne sur les niveaux débloqués. En combat : groupes, ordres en temps réel et pouvoirs. Ni or, ni étoiles, ni achat.'
      : this.defaultRules;
    list.append(make('div', 'liste-titre', this.commandMode ? 'Niveaux de la campagne' : 'Campagne'));
    for (const l of CAMPAIGN) {
      const r = levelRecord(this.save, l.id);
      const open = isUnlocked(this.save, l.id);
      const item = make('button', `niveau${open ? '' : ' verrouille'}`);
      item.type = 'button';
      item.dataset.niveau = l.id;
      item.disabled = !open;
      item.classList.toggle('actif', this.level?.id === l.id);
      const f = enemySummary(l);
      const head = make('span', 'niveau-tete');
      const name = make('span', 'niveau-nom', `${l.numero}. ${l.nom}${hasCity(l) ? ' · ville' : ''}`);
      const st = starIcons(stars(r));
      st.title = 'Victoire · DÉCISIVE · HÉROÏQUE (les trois : MAÎTRISÉ)';
      head.append(name, st);
      const info = make('span', 'niveau-valeur');
      const parts = levelGoldShares(l);
      const pct = (v: number): string => fr(v * 100, v < 0.1 ? 1 : 0);
      const gold = r.victoires > 0 ? `rejouer : ${pct(parts.rejoue)} % des ennemis tués` : `prime ${fr(l.prime)} or + ${pct(parts.premiere)} % des ennemis tués`;
      const best = r.meilleurTemps !== null ? ` · record ${fr(r.meilleurTemps, 1)} s` : '';
      info.append(make('span', 'ennemi', `${fr(f.count)} ennemis${f.waveCount > 0 ? ` (dont ${fr(f.waveCount)} en vagues)` : ''} · ${fr(f.value)} or`), document.createTextNode(` · ${gold}${best}`));
      const hero = make('span', `niveau-heroique${r.heroique ? ' obtenu' : ''}`, `HÉROÏQUE : gagner avec une armée de ${fr(l.plafondHeroique)} or au maximum${r.heroique ? ' ✓' : ''}`);
      hero.title = 'Seules les unités placées comptent : laissez des unités en réserve.';
      if (this.commandMode) item.append(head, make('span', 'niveau-valeur ennemi', `${fr(f.count)} ennemis · ${fr(f.value)} or`));
      else item.append(head, info, hero);
      if (open) {
        item.append(make('span', 'niveau-desc', `${l.description} Ordre ennemi : ${ORDER_NAMES[l.ordre]}${l.roi ? ', avec Roi' : ''}${l.ameliorations?.length ? `, aguerri (${l.ameliorations.length} améliorations)` : ''}.${l.objectif === 'survivre' ? ` Objectif : tenir ${fr(l.dureeMax)} s.` : ''}`));
      } else {
        item.append(make('span', 'niveau-desc', 'Verrouillé : gagnez le niveau précédent.'));
      }
      item.addEventListener('click', () => {
        this.selectLevel(l.id);
        this.prep.showPanel('niveaux', false);
      });
      list.append(item);
    }
    if (this.commandMode) return;
    list.append(make('div', 'liste-titre', 'Batailles d\u2019essai · sans or, réserve d\u2019essai'));
    for (const b of PRACTICE_BATTLES) list.append(this.practiceItem(b));
  }

  private practiceItem(b: PracticeBattle): HTMLButtonElement {
    const f = enemyFormation(b);
    const item = make('button', 'niveau essai');
    item.type = 'button';
    item.dataset.niveau = b.id;
    item.classList.toggle('actif', this.level === null && this.prep.battle.id === b.id);
    const head = make('span', 'niveau-tete');
    head.append(make('span', 'niveau-nom', b.nom), make('span', 'niveau-valeur ennemi', `${fr(f.count)} unités · ${fr(f.value())} or`));
    item.append(head, make('span', 'niveau-desc', `${b.description} Ordre ennemi : ${ORDER_NAMES[b.ordre]}${b.roi ? ', avec Roi' : ''}.`));
    item.addEventListener('click', () => {
      this.selectPractice(b.id);
      this.prep.showPanel('niveaux', false);
    });
    return item;
  }

  // ---------------------------------------------------------------- achats (cases de forme) et sauvegarde

  /** État d'achat d'une forme pour sa case dans la barre du bas. */
  shopTile(k: number): ShopTile {
    const u = UNITS[k]!;
    const p = this.perks;
    const owned = this.save.armee[k] ?? 0;
    if (!p.debloque[k]) {
      const sk = unlockSkill(k);
      const st = sk ? skillState(this.save, sk.id) : 'verrouille';
      const pre = sk?.prerequis ? skillById(sk.prerequis) : null;
      const reason =
        st === 'achetable'
          ? `Débloquer : « ${sk!.nom} », ${fr(sk!.cout)} or`
          : st === 'trop-cher'
            ? `Il manque ${fr(sk!.cout - this.save.or)} or pour « ${sk!.nom} »`
            : `« ${sk?.nom ?? '?'} » nécessite d\u2019abord « ${pre?.nom ?? '?'} » (arbre des améliorations)`;
      return { unlocked: false, cap: 0, max: 0, reason, unlockCost: sk?.cout ?? 0, unlockOk: st === 'achetable' };
    }
    const cap = p.capacite[k]!;
    const max = maxRecruit(this.save, k);
    const lim = recruitLimit(this.save, k);
    // Un seul achat possible mais pas 10 : la raison du bouton +10 reprend la limite du moment.
    const lim10 = lim ?? (max < 10 ? (owned + 10 > cap ? 'capacite' : armyCells(this.save.armee) + 10 * footprintCells(k) > placesDisponibles(this.save) ? 'place' : 'or') : null);
    const reasons = {
      capacite: `Capacité atteinte (${fr(cap)} ${u.nom} au plus) : améliorez-la dans l\u2019arbre`,
      place: `${RAISON_PLACE} : l\u2019armée possédée occupe déjà ${fr(armyCells(this.save.armee))} cases sur ${fr(placesDisponibles(this.save))}`,
      or: `Il manque ${fr(Math.max(1, (max < 1 ? 1 : 10) * u.or - this.save.or))} or`,
    } as const;
    const reason = lim10 ? reasons[lim10] : '';
    return { unlocked: true, cap, max, reason, unlockCost: 0, unlockOk: false };
  }

  /** Place sur le champ (barre du bas). */
  places(): { occupees: number; disponibles: number } {
    return { occupees: armyCells(this.save.armee), disponibles: placesDisponibles(this.save) };
  }

  /** Recrute n unités de la forme k (bouton +1, +10 ou Max d'une case). */
  buy(kind: number, n: number): void {
    const r = recruit(this.save, kind, n);
    if (!r.ok) {
      this.cb.message(r.raison);
      return;
    }
    this.commit(r.save);
    this.cb.message(`Recrutement : ${fr(n)} × ${UNITS[kind]!.nom}`);
  }

  /** Achète l'amélioration qui débloque la forme k (mêmes règles que l'arbre). */
  unlock(kind: number): void {
    const sk = unlockSkill(kind);
    if (!sk) return;
    const r = buySkill(this.save, sk.id);
    if (!r.ok) {
      this.cb.message(r.raison);
      return;
    }
    this.commit(r.save);
    this.cb.message(`Amélioration acquise : ${sk.nom} · ${UNITS[kind]!.nom} disponible`);
  }

  /** Menu : résumé de la campagne et sauvegarde. */
  renderMenu(): void {
    const won = CAMPAIGN.filter((l) => levelRecord(this.save, l.id).victoires > 0).length;
    const st = CAMPAIGN.reduce((a, l) => a + stars(levelRecord(this.save, l.id)), 0);
    $('save-resume').textContent =
      `Campagne : ${won} / ${CAMPAIGN.length} niveaux gagnés · ${st} / ${3 * CAMPAIGN.length} étoiles · ` +
      `${this.save.competences.length} / ${SKILL_COUNT} améliorations · ${fr(this.save.or)} or · sauvegarde automatique (version ${this.save.version})`;
  }

  private exportFile(): void {
    const blob = new Blob([exportSave(this.save)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rip2-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.cb.message('Sauvegarde exportée');
  }

  /** Import depuis un texte (fichier choisi ou tests). */
  importText(text: string): boolean {
    const r = parseSave(text);
    if (!r.ok) {
      this.cb.message(`Import impossible : ${r.erreur}`);
      return false;
    }
    const fit = this.fitPlaces(r.save);
    this.save = fit.save;
    writeSave(this.store, this.save);
    if (this.level) this.selectLevel(this.startLevel().id, false);
    this.commit(this.save);
    this.cb.message(`Sauvegarde importée : ${fr(this.save.or)} or, ${this.save.competences.length} améliorations${fit.note ? ` · ${fit.note}` : ''}`);
    return true;
  }

  private async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.importText(await file.text());
  }

  private resetSave(): void {
    if (!window.confirm('Recommencer la campagne ? L\u2019or, l\u2019armée, les améliorations et les étoiles seront perdus (exportez la sauvegarde avant pour la garder).')) return;
    this.save = newSave();
    writeSave(this.store, this.save);
    this.selectLevel(CAMPAIGN[0]!.id, false);
    this.commit(this.save);
    this.cb.message('Nouvelle campagne');
  }

  // ---------------------------------------------------------------- arbre des améliorations

  renderSkills(): void {
    $('arbre-or').textContent = `${fr(this.save.or)} or`;
    $('arbre-compte').textContent = `${this.save.competences.length} / ${SKILL_COUNT} acquises`;
    const root = $('arbre-racine');
    root.replaceChildren(this.node(skillById(ROOT_SKILL)!));
    const cols = $('arbre-branches');
    cols.replaceChildren();
    const firsts = skillChildren(ROOT_SKILL);
    for (const br of BRANCH_ORDER) {
      const col = make('section', 'branche');
      col.dataset.branche = br;
      col.append(make('h3', 'branche-titre', BRANCH_NAMES[br]));
      const ul = make('ul', 'arbre');
      for (const s of firsts.filter((f) => f.branche === br)) ul.append(this.subtree(s));
      col.append(ul);
      cols.append(col);
    }
    this.renderSkillDetail();
  }

  private subtree(s: SkillDef): HTMLLIElement {
    const li = make('li');
    // Lien vers le parent en couleur d’accent quand l'amélioration est acquise (chemin parcouru).
    if (this.save.competences.includes(s.id)) li.classList.add('acquis');
    li.append(this.node(s));
    const kids = skillChildren(s.id);
    if (kids.length > 0) {
      const ul = make('ul');
      for (const k of kids) ul.append(this.subtree(k));
      li.append(ul);
    }
    return li;
  }

  private node(s: SkillDef): HTMLButtonElement {
    const st = skillState(this.save, s.id);
    const b = make('button', `noeud ${st}`);
    b.type = 'button';
    b.dataset.competence = s.id;
    b.classList.toggle('choisi', s.id === this.selectedSkill);
    b.title = `${s.nom} : ${s.effet}`;
    b.append(make('span', 'noeud-nom', s.nom), make('span', 'noeud-cout', st === 'acquis' ? '✓' : `${fr(s.cout)} or`));
    b.addEventListener('click', () => {
      this.selectedSkill = s.id;
      for (const n of document.querySelectorAll<HTMLButtonElement>('.noeud')) n.classList.toggle('choisi', n.dataset.competence === s.id);
      this.renderSkillDetail();
    });
    b.addEventListener('dblclick', () => this.buySelected());
    return b;
  }

  private renderSkillDetail(): void {
    const s = skillById(this.selectedSkill) ?? skillById(ROOT_SKILL)!;
    const st = skillState(this.save, s.id);
    $('arbre-nom').textContent = s.nom;
    $('arbre-effet').textContent = s.effet;
    const pre = s.prerequis ? skillById(s.prerequis) : null;
    const status: Record<typeof st, string> = {
      acquis: 'Acquise',
      achetable: `Coût : ${fr(s.cout)} or`,
      'trop-cher': `Coût : ${fr(s.cout)} or · il manque ${fr(s.cout - this.save.or)} or`,
      verrouille: `Coût : ${fr(s.cout)} or · nécessite « ${pre?.nom ?? '?'} »`,
    };
    $('arbre-etat').textContent = status[st];
    const buy = $('arbre-acheter') as HTMLButtonElement;
    buy.disabled = st !== 'achetable';
    buy.textContent = st === 'acquis' ? 'Acquise' : 'Acheter';
  }

  private buySelected(): void {
    const id = this.selectedSkill;
    const r = buySkill(this.save, id);
    if (!r.ok) {
      this.cb.message(r.raison);
      return;
    }
    this.commit(r.save);
    this.cb.message(`Amélioration acquise : ${skillById(id)!.nom}`);
  }

  /** Vérifications automatisées : état résumé. */
  summary(): { gold: number; skills: number; army: number[]; level: string | null; stars: number } {
    return {
      gold: this.save.or,
      skills: this.save.competences.length,
      army: [...this.save.armee],
      level: this.level?.id ?? null,
      stars: CAMPAIGN.reduce((a, l) => a + stars(levelRecord(this.save, l.id)), 0),
    };
  }

  /** Les fenêtres de la campagne sont-elles ouvertes ? (raccourcis clavier) */
  static anyPanelOpen(): boolean {
    return PANELS.some((id) => !$(id).hidden);
  }
}
