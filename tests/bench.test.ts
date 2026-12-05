import { describe, expect, it } from 'vitest';
import { SIM } from '../src/data/battle.ts';
import { BENCH } from '../src/data/settings.ts';
import { BenchRunner, parseBenchParam } from '../src/ui/bench.ts';

describe('?bench=N', () => {
  it('lit et borne le nombre d’unités', () => {
    expect(parseBenchParam('?bench=30000')).toBe(30000);
    expect(parseBenchParam('?bench=5000&camera=3d')).toBe(5000);
    expect(parseBenchParam('')).toBeNull();
    expect(parseBenchParam('?bench=abc')).toBeNull();
    expect(parseBenchParam('?bench=0')).toBeNull();
    expect(parseBenchParam('?bench=99999999')).toBe(SIM.maxUnits);
  });
});

describe('BenchRunner', () => {
  it('mesure le rythme des ticks avec l’horloge du worker, même si les messages arrivent en rafale', () => {
    const b = new BenchRunner(1000);
    let now = 0;
    b.onFrame(now, 0);
    now += BENCH.warmupS * 1000;
    b.onFrame(now, 16);
    expect(b.phase).toBe('mesure');
    // Thread principal bloqué : un arriéré de 200 ticks anciens arrive d'un coup au début de la mesure…
    b.onSnapshot(2, 200, 0, 300, 10);
    // …puis le worker continue à 30 Hz réels.
    let tick = 300;
    let t = 10;
    while (b.phase === 'mesure') {
      now += 1000 / 30;
      tick += 1;
      t += 1 / 30;
      b.onSnapshot(2, 1, 0, tick, t);
      b.onFrame(now, 1000 / 30);
    }
    const r = b.finish(now, { camera: '2d', resolution: '1280x720', gpu: 'test' });
    expect(r.ticksParSeconde).toBeCloseTo(30, 0);
    expect(r.imagesParSeconde).toBeCloseTo(30, 0);
    expect(r.simulationMsParTick).toBeCloseTo(2, 5);
  });
});
