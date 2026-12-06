// Écrans Options et Succès, annonce d'un succès (étape 8).
import { PARTICULES, QUALITES, type Options } from '../data/options.ts';
import { SUCCES, SUCCES_SEUILS, type AchievementId } from '../data/succes.ts';
import { saveOptions, type OptionsStore } from '../progress/options.ts';
import { type Achievements, type ProgressFacts, progressOf } from '../progress/succes.ts';
import type { SoundEngine } from './audio.ts';

function $(id: string): HTMLElement {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Élément manquant : #${id}`);
  return e;
}

const fr = (v: number): string => v.toLocaleString('fr-FR');

export interface OptionsCallbacks {
  /** Options changées : à appliquer (qualité, particules, sons). */
  changed(o: Options): void;
  /** Progression actuelle (pour les compteurs de l'écran des succès). */
  progress(): ProgressFacts;
}

export class OptionsScreen {
  options: Options;
  private readonly store: OptionsStore | null;
  private readonly sound: SoundEngine;
  private readonly achievements: Achievements;
  private readonly cb: OptionsCallbacks;
  private toastTimer = 0;
  private readonly queue: AchievementId[] = [];
  /** Remplacements par l'adresse (non enregistrés) : l'écran montre la valeur en vigueur. */
  private readonly persist: (o: Options, touched: readonly (keyof Options)[]) => Options;

  constructor(options: Options, store: OptionsStore | null, sound: SoundEngine, achievements: Achievements, cb: OptionsCallbacks, persist: (o: Options, touched: readonly (keyof Options)[]) => Options) {
    this.options = options;
    this.store = store;
    this.sound = sound;
    this.achievements = achievements;
    this.cb = cb;
    this.persist = persist;
    this.build();
  }

  get open(): boolean {
    return !$('options').hidden || !$('succes').hidden;
  }

  private build(): void {
    for (const id of ['btn-options', 'menu-options']) $(id).addEventListener('click', () => this.show('options'));
    for (const id of ['btn-succes', 'menu-succes']) $(id).addEventListener('click', () => this.show('succes'));
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-fermer-voile]')) b.addEventListener('click', () => this.hide(b.dataset.fermerVoile!));
    for (const id of ['options', 'succes']) {
      // Toucher le voile autour de la carte ferme la fenêtre.
      $(id).addEventListener('pointerdown', (e) => {
        if (e.target === $(id)) this.hide(id);
      });
      // Échap, même quand un réglage (curseur, case) a le focus.
      $(id).addEventListener('keydown', (e) => {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.hide(id);
        }
      });
    }
    const slider = (id: string, key: 'volume' | 'volumeBataille' | 'volumeInterface'): void => {
      const input = $(id) as HTMLInputElement;
      input.addEventListener('input', () => this.set({ [key]: Number(input.value) } as Partial<Options>));
      input.addEventListener('change', () => this.sound.play(key === 'volumeBataille' ? 'choc' : 'clic'));
    };
    slider('opt-volume', 'volume');
    slider('opt-bataille', 'volumeBataille');
    slider('opt-interface', 'volumeInterface');
    const muet = $('opt-muet') as HTMLInputElement;
    muet.addEventListener('change', () => this.set({ muet: muet.checked }));
    const sec = $('opt-secousses') as HTMLInputElement;
    sec.addEventListener('change', () => this.set({ secousses: sec.checked }));
    $('opt-tester').addEventListener('click', () => {
      this.sound.play('combat');
      window.setTimeout(() => this.sound.play('choc', 0.8), 450);
      window.setTimeout(() => this.sound.play('volee'), 650);
      window.setTimeout(() => this.sound.play('explosion'), 900);
      window.setTimeout(() => this.sound.play('victoire'), 1400);
    });
    const group = (rootId: string, items: readonly { id: string; nom: string; aide?: string }[], key: 'qualite' | 'particules'): void => {
      const root = $(rootId);
      for (const it of items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = it.nom;
        b.dataset.valeur = it.id;
        b.setAttribute('role', 'radio');
        if (it.aide) b.title = it.aide;
        b.addEventListener('click', () => this.set({ [key]: it.id } as Partial<Options>));
        root.append(b);
      }
    };
    group('opt-qualite', QUALITES, 'qualite');
    group('opt-particules', PARTICULES, 'particules');
    this.render();
  }

  show(id: 'options' | 'succes'): void {
    this.hide(id === 'options' ? 'succes' : 'options');
    if (id === 'succes') this.renderAchievements();
    else this.render();
    $(id).hidden = false;
    ($(id).querySelector('.fermer') as HTMLButtonElement | null)?.focus();
  }

  hide(id: string): void {
    $(id).hidden = true;
  }

  /** Échap : ferme la fenêtre ouverte. */
  onKey(e: KeyboardEvent): boolean {
    if (e.code !== 'Escape' || !this.open) return false;
    this.hide('options');
    this.hide('succes');
    return true;
  }

  private set(p: Partial<Options>): void {
    this.options = { ...this.options, ...p };
    saveOptions(this.store, this.persist(this.options, Object.keys(p) as (keyof Options)[]));
    this.cb.changed(this.options);
    this.render();
  }

  render(): void {
    const o = this.options;
    for (const [id, v] of [
      ['opt-volume', o.volume],
      ['opt-bataille', o.volumeBataille],
      ['opt-interface', o.volumeInterface],
    ] as const) {
      const input = $(id) as HTMLInputElement;
      if (document.activeElement !== input) input.value = String(v);
      $(`${id}-val`).textContent = `${v} %`;
    }
    ($('opt-muet') as HTMLInputElement).checked = o.muet;
    ($('opt-secousses') as HTMLInputElement).checked = o.secousses;
    for (const [root, cur] of [
      ['opt-qualite', o.qualite],
      ['opt-particules', o.particules],
    ] as const) {
      for (const b of $(root).querySelectorAll<HTMLButtonElement>('button')) {
        const on = b.dataset.valeur === cur;
        b.classList.toggle('actif', on);
        b.setAttribute('aria-checked', String(on));
      }
    }
    $('opt-qualite-aide').textContent = QUALITES.find((q) => q.id === o.qualite)!.aide;
  }

  renderAchievements(): void {
    const list = $('succes-liste');
    list.replaceChildren();
    const st = this.achievements.state;
    const p = this.cb.progress();
    $('succes-compte').textContent = `${this.achievements.count} / ${SUCCES.length} obtenus · ${fr(st.ennemis)} ennemis vaincus en tout`;
    $('menu-succes-compte').textContent = `${this.achievements.count} / ${SUCCES.length}`;
    for (const s of SUCCES) {
      const date = st.obtenus[s.id];
      const row = document.createElement('div');
      row.className = `succes${date ? ' obtenu' : ''}`;
      row.dataset.succes = s.id;
      const mark = document.createElement('span');
      mark.className = 'succes-marque';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = date ? '★' : '☆';
      const txt = document.createElement('div');
      txt.className = 'succes-texte';
      const nom = document.createElement('span');
      nom.className = 'succes-nom';
      nom.textContent = s.nom;
      const desc = document.createElement('span');
      desc.className = 'succes-desc';
      desc.textContent = s.description;
      txt.append(nom, desc);
      const cur = progressOf(s.id, st, p);
      if (!date && s.objectif && cur !== null) {
        const bar = document.createElement('span');
        bar.className = 'succes-barre';
        const fill = document.createElement('span');
        fill.style.width = `${Math.min(100, (100 * cur) / s.objectif)}%`;
        bar.append(fill);
        const n = document.createElement('span');
        n.className = 'succes-desc';
        n.textContent = `${fr(Math.min(cur, s.objectif))} / ${fr(s.objectif)}`;
        txt.append(bar, n);
      }
      const when = document.createElement('span');
      when.className = 'succes-date';
      when.textContent = date ? new Date(date).toLocaleDateString('fr-FR') : 'à obtenir';
      row.setAttribute('aria-label', `${s.nom} : ${s.description} (${date ? 'obtenu' : 'à obtenir'})`);
      row.append(mark, txt, when);
      list.append(row);
    }
  }

  /** Annonce des succès obtenus (un à la fois, avec un son). */
  announce(ids: readonly AchievementId[]): void {
    if (ids.length === 0) return;
    this.queue.push(...ids);
    $('menu-succes-compte').textContent = `${this.achievements.count} / ${SUCCES.length}`;
    if (this.toastTimer === 0) this.next();
  }

  private next(): void {
    const id = this.queue.shift();
    const el = $('annonce-succes');
    if (!id) {
      el.hidden = true;
      this.toastTimer = 0;
      return;
    }
    const s = SUCCES.find((x) => x.id === id)!;
    el.replaceChildren();
    const t = document.createElement('span');
    t.className = 'annonce-titre';
    t.textContent = `★ Succès : ${s.nom}`;
    const d = document.createElement('span');
    d.className = 'annonce-desc';
    d.textContent = s.description;
    el.append(t, d);
    el.dataset.succes = id;
    el.hidden = false;
    this.sound.play('succes');
    this.toastTimer = window.setTimeout(() => this.next(), SUCCES_SEUILS.annonceMs);
  }
}
