// Panneau « Duel de test » : deux compositions (préréglage ou personnalisée), ordres, Roi, graine.
import { DUEL_PRESETS, type DuelArmy } from '../data/battle.ts';
import { ORDER_IDS, ORDER_NAMES, type OrderId } from '../data/combat.ts';
import { TEAM_NAMES } from '../data/colors.ts';
import { UNITS, type ShapeId } from '../data/units.ts';

const fr = (v: number): string => v.toLocaleString('fr-FR');

export interface DuelCallbacks {
  launch(armies: readonly [DuelArmy, DuelArmy], seed: number): void;
  demo(seed: number): void;
}

interface Side {
  readonly inputs: Map<ShapeId, HTMLInputElement>;
  readonly order: HTMLSelectElement;
  readonly king: HTMLInputElement;
  readonly value: HTMLElement;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export class DuelPanel {
  private readonly root: HTMLElement;
  private readonly preset: HTMLSelectElement;
  private readonly seed: HTMLInputElement;
  private readonly sides: [Side, Side];
  private readonly cb: DuelCallbacks;

  constructor(root: HTMLElement, cb: DuelCallbacks) {
    this.root = root;
    this.cb = cb;
    root.replaceChildren();
    const head = make('div', 'titre-ligne');
    head.append(make('div', 'titre', 'Duel de test'));
    const close = make('button', 'fermer', '×');
    close.type = 'button';
    close.title = 'Fermer';
    close.setAttribute('aria-label', 'Fermer le panneau');
    close.addEventListener('click', () => this.toggle(false));
    head.append(close);
    root.append(head);

    // Préréglages.
    const pl = make('label', 'champ');
    pl.append(make('span', 'cle', 'Préréglage'));
    this.preset = make('select');
    this.preset.append(new Option('Composition personnalisée', ''));
    for (const p of DUEL_PRESETS) this.preset.append(new Option(p.nom, p.id));
    this.preset.addEventListener('change', () => {
      const p = DUEL_PRESETS.find((d) => d.id === this.preset.value);
      if (p) this.setArmies(p.armees);
    });
    pl.append(this.preset);
    root.append(pl);

    // Grille des deux armées.
    const grid = make('div', 'duel-grille');
    grid.append(make('span'));
    const teamCls = ['joueur', 'ennemi'] as const;
    for (let t = 0; t < 2; t++) grid.append(make('span', `entete ${teamCls[t]}`, TEAM_NAMES[t]));
    const inputs: [Map<ShapeId, HTMLInputElement>, Map<ShapeId, HTMLInputElement>] = [new Map(), new Map()];
    for (const u of UNITS) {
      grid.append(make('span', 'forme', `${u.nom} (${fr(u.or)} or)`));
      for (let t = 0; t < 2; t++) {
        const inp = make('input');
        inp.type = 'number';
        inp.min = '0';
        inp.max = '20000';
        inp.step = '1';
        inp.value = '0';
        inp.inputMode = 'numeric';
        inp.setAttribute('aria-label', `${u.nom} ${TEAM_NAMES[t]}`);
        inp.addEventListener('input', () => {
          this.preset.value = '';
          this.refreshValues();
        });
        inputs[t]!.set(u.id, inp);
        grid.append(inp);
      }
    }
    grid.append(make('span', 'forme', 'Ordre'));
    const orders: HTMLSelectElement[] = [];
    for (let t = 0; t < 2; t++) {
      const s = make('select');
      for (const o of ORDER_IDS) s.append(new Option(ORDER_NAMES[o], o));
      s.setAttribute('aria-label', `Ordre ${TEAM_NAMES[t]}`);
      s.addEventListener('change', () => (this.preset.value = ''));
      orders.push(s);
      grid.append(s);
    }
    grid.append(make('span', 'forme', 'Roi (un Cercle)'));
    const kings: HTMLInputElement[] = [];
    for (let t = 0; t < 2; t++) {
      const c = make('input');
      c.type = 'checkbox';
      c.setAttribute('aria-label', `Roi ${TEAM_NAMES[t]}`);
      c.addEventListener('change', () => (this.preset.value = ''));
      kings.push(c);
      const wrap = make('span', 'case');
      wrap.append(c);
      grid.append(wrap);
    }
    grid.append(make('span', 'forme', 'Valeur'));
    const values: HTMLElement[] = [];
    for (let t = 0; t < 2; t++) {
      const v = make('span', `valeur ${teamCls[t]}`, '0 or');
      values.push(v);
      grid.append(v);
    }
    root.append(grid);
    this.sides = [0, 1].map((t) => ({
      inputs: inputs[t]!,
      order: orders[t]!,
      king: kings[t]!,
      value: values[t]!,
    })) as [Side, Side];

    // Graine et boutons.
    const sl = make('label', 'champ');
    sl.append(make('span', 'cle', 'Graine'));
    this.seed = make('input');
    this.seed.type = 'number';
    this.seed.step = '1';
    this.seed.setAttribute('aria-label', 'Graine');
    sl.append(this.seed);
    root.append(sl);

    const actions = make('div', 'actions');
    const go = make('button', 'principal', 'Lancer le duel');
    go.type = 'button';
    go.id = 'btn-lancer';
    go.addEventListener('click', () => this.launch());
    const demo = make('button', '', 'Grande bataille');
    demo.type = 'button';
    demo.title = 'Bataille de démonstration (toutes les formes)';
    demo.addEventListener('click', () => this.cb.demo(this.seedValue()));
    actions.append(go, demo);
    root.append(actions);
    root.append(
      make('div', 'petit', 'Même graine et mêmes armées : même bataille. Le lien de la page reprend le duel lancé.'),
    );
  }

  private seedValue(): number {
    const v = Math.floor(Number(this.seed.value));
    return Number.isFinite(v) ? v : 1;
  }

  setSeed(seed: number): void {
    this.seed.value = String(seed);
  }

  setArmies(armies: readonly [DuelArmy, DuelArmy], presetId?: string): void {
    for (let t = 0; t < 2; t++) {
      const side = this.sides[t]!;
      const a = armies[t]!;
      for (const [id, inp] of side.inputs) inp.value = String(a.units[id] ?? 0);
      side.order.value = a.ordre;
      side.king.checked = a.roi;
    }
    if (presetId !== undefined) this.preset.value = presetId;
    this.refreshValues();
  }

  selectPreset(id: string): void {
    const p = DUEL_PRESETS.find((d) => d.id === id);
    if (p) this.setArmies(p.armees, p.id);
  }

  private read(t: number): DuelArmy {
    const side = this.sides[t]!;
    const units: Partial<Record<ShapeId, number>> = {};
    for (const [id, inp] of side.inputs) {
      const n = Math.max(0, Math.min(20000, Math.floor(Number(inp.value) || 0)));
      if (n > 0) units[id] = n;
    }
    return { units, ordre: side.order.value as OrderId, roi: side.king.checked };
  }

  private refreshValues(): void {
    for (let t = 0; t < 2; t++) {
      const a = this.read(t);
      let v = 0;
      let n = 0;
      for (const u of UNITS) {
        v += (a.units[u.id] ?? 0) * u.or;
        n += a.units[u.id] ?? 0;
      }
      this.sides[t]!.value.textContent = `${fr(v)} or · ${fr(n)} u.`;
    }
  }

  private launch(): void {
    const armies: [DuelArmy, DuelArmy] = [this.read(0), this.read(1)];
    const empty = armies.findIndex((a) => Object.keys(a.units).length === 0);
    if (empty >= 0) {
      this.sides[empty]!.value.textContent = 'armée vide';
      return;
    }
    this.cb.launch(armies, this.seedValue());
  }

  toggle(open?: boolean): void {
    const show = open ?? this.root.hidden !== false;
    this.root.hidden = !show;
    document.getElementById('btn-duel')?.classList.toggle('actif', show);
  }
}
