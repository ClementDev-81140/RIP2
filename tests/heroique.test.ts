// RETOURS_PREPARATION §5 : HÉROÏQUE atteignable. Pour chacun des niveaux 1 à 10, une armée qui tient
// sous le plafond HÉROÏQUE du niveau, avec seulement les améliorations que le joueur simulé a à ce
// moment (npm run progression), gagne vraiment et obtient la note. Armées trouvées par
// scripts/plafonds.ts ; plafond = valeur de l'armée × 1,25 environ (marge).
import { describe, expect, it } from 'vitest';
import { CAMPAIGN, levelLayout } from '../src/data/campaign.ts';
import type { OrderId } from '../src/data/combat.ts';
import { KIND_COUNT, kindIndex } from '../src/data/units.ts';
import { enemyFormation, placedWaves } from '../src/prep/battle.ts';
import { type AutoVariant, autoFormation } from '../src/progress/autoformation.ts';
import { campaignSetup, outcomeFromResult } from '../src/progress/battle.ts';
import { armyGold, notesOf } from '../src/progress/economy.ts';
import { perksOf } from '../src/progress/perks.ts';
import { runBattle } from '../src/sim/battle.ts';

interface Heroic {
  readonly id: string;
  readonly plafond: number;
  readonly armee: readonly number[];
  readonly variante: AutoVariant;
  readonly ordre: OrderId;
  readonly competences: readonly string[];
}

const HEROIQUES: readonly Heroic[] = [
  { id: 'n01', plafond: 4, armee: [3, 0, 0, 0, 0, 0, 0, 0], variante: 'rangs', ordre: 'marche', competences: ['circles'] },
  { id: 'n02', plafond: 60, armee: [0, 0, 15, 0, 0, 0, 0, 0], variante: 'rangs', ordre: 'tenir', competences: ['circles', 'squares', 'triangles', 'diamonds'] },
  { id: 'n03', plafond: 100, armee: [0, 0, 26, 0, 0, 0, 0, 0], variante: 'rangs', ordre: 'marche', competences: ['circles', 'squares', 'triangles', 'diamonds', 'ccap1'] },
  { id: 'n04', plafond: 305, armee: [94, 19, 22, 5, 0, 0, 0, 0], variante: 'colonne', ordre: 'tenir', competences: ['circles', 'squares', 'triangles', 'diamonds', 'ccap1', 'scap1'] },
  { id: 'n05', plafond: 700, armee: [202, 44, 52, 13, 0, 0, 0, 0], variante: 'ligne', ordre: 'marche', competences: ['circles', 'squares', 'triangles', 'diamonds', 'ccap1', 'scap1', 'tcap1', 'c_general', 'c_blades', 't_rapid', 's_pikes', 'd_sabres', 'dcap1'] },
  { id: 'n06', plafond: 650, armee: [179, 41, 49, 13, 0, 0, 0, 0], variante: 'rangs', ordre: 'tenir', competences: ['circles', 'squares', 'triangles', 'diamonds', 'ccap1', 'scap1', 'tcap1', 'c_general', 'c_blades', 't_rapid', 's_pikes', 'd_sabres', 'dcap1'] },
  { id: 'n07', plafond: 365, armee: [0, 0, 97, 0, 0, 0, 0, 0], variante: 'ligne', ordre: 'marche', competences: ['circles', 'squares', 'triangles', 'diamonds', 'ccap1', 'scap1', 'tcap1', 'c_general', 'c_blades', 't_rapid', 's_pikes', 'd_sabres', 'dcap1', 'e_chest'] },
  { id: 'n08', plafond: 425, armee: [0, 0, 113, 0, 0, 0, 0, 0], variante: 'ligne', ordre: 'marche', competences: ['circles', 'squares', 'triangles', 'diamonds', 'ccap1', 'scap1', 'tcap1', 'c_general', 'c_blades', 't_rapid', 's_pikes', 'd_sabres', 'dcap1', 'e_chest'] },
  { id: 'n09', plafond: 830, armee: [162, 60, 60, 28, 0, 0, 0, 0], variante: 'rangs', ordre: 'tenir', competences: ['circles', 'squares', 'triangles', 'diamonds', 'ccap1', 'scap1', 'tcap1', 'c_general', 'c_blades', 't_rapid', 's_pikes', 'd_sabres', 'dcap1', 'e_chest'] },
  { id: 'n10', plafond: 1130, armee: [0, 0, 300, 0, 0, 0, 0, 0], variante: 'rangs', ordre: 'marche', competences: ['circles', 'squares', 'triangles', 'diamonds', 'ccap1', 'scap1', 'tcap1', 'c_general', 'c_blades', 't_rapid', 's_pikes', 'd_sabres', 'dcap1', 'e_chest', 'tcap2', 'scap2', 'c_voice'] },
];

function play(h: Heroic, armee: readonly number[] = h.armee) {
  const level = CAMPAIGN.find((l) => l.id === h.id)!;
  const perks = perksOf(h.competences);
  const player = autoFormation(armee, h.variante, perks.roi, levelLayout(level).zoneJoueur);
  return { level, perks, o: outcomeFromResult(runBattle(campaignSetup(player, enemyFormation(level), level, h.ordre, perks, [], placedWaves(level)))) };
}

describe('HÉROÏQUE : plafond en or par niveau', () => {
  it('chaque niveau a un plafond ; les niveaux 1 à 10 sont ceux de la table', () => {
    for (const l of CAMPAIGN) expect(l.plafondHeroique).toBeGreaterThan(0);
    for (const h of HEROIQUES) expect(CAMPAIGN.find((l) => l.id === h.id)!.plafondHeroique).toBe(h.plafond);
  });

  for (const h of HEROIQUES) {
    it(`${h.id} : une armée de ${armyGold(h.armee)} or (plafond ${h.plafond}) gagne et obtient HÉROÏQUE`, () => {
      const { level, perks, o } = play(h);
      // Seulement des formes débloquées, sans dépasser la capacité de ce moment.
      for (let k = 0; k < KIND_COUNT; k++) {
        if (h.armee[k]! > 0) expect(perks.debloque[k]).toBe(true);
        expect(h.armee[k]!).toBeLessThanOrEqual(perks.capacite[k]!);
      }
      expect(o.victoire).toBe(true);
      expect(o.valeurDepart).toBe(armyGold(h.armee));
      // Marge : l'armée vaut au plus 80 % du plafond (on peut perdre quelques unités au placement).
      expect(o.valeurDepart).toBeLessThanOrEqual(Math.ceil(0.8 * level.plafondHeroique));
      expect(notesOf(o, level.plafondHeroique).heroique).toBe(true);
    }, 120_000);
  }

  it('niveau 1 : placer les 5 Cercles dépasse le plafond ; en laisser un de côté (4) gagne HÉROÏQUE', () => {
    const h = HEROIQUES[0]!;
    const all = new Array<number>(KIND_COUNT).fill(0);
    all[kindIndex('cercle')] = 5;
    const lvl = CAMPAIGN[0]!;
    expect(armyGold(all)).toBeGreaterThan(lvl.plafondHeroique);
    const four = [...all];
    four[kindIndex('cercle')] = 4;
    const { o } = play(h, four);
    expect(o.victoire).toBe(true);
    expect(notesOf(o, lvl.plafondHeroique).heroique).toBe(true);
  }, 60_000);
});
