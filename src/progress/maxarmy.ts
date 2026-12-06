// Bataille d'un niveau avec l'armée maximale (toutes les compétences, capacités pleines), en
// formation automatique : banc d'essai d'un niveau (?bench=n48) et contrôle des unités bloquées.
import type { CampaignLevel } from '../data/campaign.ts';
import { levelLayout } from '../data/campaign.ts';
import type { OrderId } from '../data/combat.ts';
import { SKILLS } from '../data/skills.ts';
import { enemyFormation, placedWaves } from '../prep/battle.ts';
import type { BattleSetup } from '../sim/setup.ts';
import { type AutoVariant, autoFormation } from './autoformation.ts';
import { campaignSetup } from './battle.ts';
import { perksOf } from './perks.ts';

export function maxArmySetup(level: CampaignLevel, variant: AutoVariant = 'rangs', order: OrderId = 'marche'): BattleSetup {
  const perks = perksOf(SKILLS.map((s) => s.id));
  const zone = levelLayout(level).zoneJoueur;
  return campaignSetup(autoFormation([...perks.capacite], variant, perks.roi, zone), enemyFormation(level), level, order, perks, [], placedWaves(level));
}
