// Échelle de rendu : pixels du canevas par pixel CSS. Dépend de la densité de l'écran et de
// l'option « Qualité » (étape 8). Tout ce qui convertit des tailles d'écran (calques, tolérances
// des gestes) passe par ici pour rester juste quand la qualité change la résolution.
let densiteMax = 2;
let echelle = 1;

export function setRenderQuality(maxDensity: number, scale: number): void {
  densiteMax = maxDensity;
  echelle = scale;
}

/** Pixels du canevas par pixel CSS. */
export function pixelScale(): number {
  const dpr = (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1;
  return Math.min(dpr, densiteMax) * echelle;
}
