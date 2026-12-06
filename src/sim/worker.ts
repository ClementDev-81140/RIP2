/// <reference lib="webworker" />
// Worker de simulation : boucle à pas fixe (30 Hz) indépendante du rendu.
import { SIM } from '../data/battle.ts';
import { FixedClock } from './clock.ts';
import { SimEngine } from './engine.ts';
import { SNAPSHOT_POOL, snapshotFloats, type ToWorker } from './protocol.ts';
import { type BattleSetup, setupCapacity, setupExtraProjectiles } from './setup.ts';

const ctx = self as unknown as DedicatedWorkerGlobalScope;

let engine: SimEngine | null = null;
const clock = new FixedClock(SIM.tickHz, SIM.maxStepsPerUpdate);
let generation = 0;
let paused = false;
let speed = 1;
let lastTime = 0;
let initTime = 0;
let timer: ReturnType<typeof setTimeout> | 0 = 0;

// Réserve d'instantanés : allouée à l'initialisation, recyclée ensuite.
const pool: (ArrayBuffer | null)[] = new Array<ArrayBuffer | null>(SNAPSHOT_POOL).fill(null);
let snapshotBytes = 0;
const transfer: Transferable[] = [new ArrayBuffer(0)];

// Mesure du temps de simulation entre deux instantanés.
let simMsSum = 0;
let stepsSinceSnapshot = 0;

function takeBuffer(): ArrayBuffer | null {
  for (let i = 0; i < pool.length; i++) {
    const b = pool[i];
    if (b) {
      pool[i] = null;
      return b;
    }
  }
  return null;
}

function giveBuffer(b: ArrayBuffer): void {
  if (b.byteLength !== snapshotBytes) return; // ancienne génération : ignoré
  for (let i = 0; i < pool.length; i++) {
    if (pool[i] === null) {
      pool[i] = b;
      return;
    }
  }
}

function sendSnapshot(): void {
  if (!engine) return;
  const buf = takeBuffer();
  if (!buf) return; // le rendu n'a pas encore rendu ses tampons : on réessaiera au tick suivant
  const simMs = stepsSinceSnapshot > 0 ? simMsSum / stepsSinceSnapshot : 0;
  const simTimeS = (performance.now() - initTime) / 1000;
  engine.pack(new Float32Array(buf), simMs, stepsSinceSnapshot, clock.droppedSteps, generation, simTimeS);
  simMsSum = 0;
  stepsSinceSnapshot = 0;
  transfer[0] = buf;
  ctx.postMessage(buf, transfer);
}

function loop(): void {
  timer = 0;
  const now = performance.now();
  const elapsed = now - lastTime;
  lastTime = now;
  if (engine && !paused) {
    const steps = clock.advance(elapsed * speed);
    if (steps > 0) {
      const t0 = performance.now();
      for (let s = 0; s < steps; s++) engine.step();
      simMsSum += performance.now() - t0;
      stepsSinceSnapshot += steps;
      sendSnapshot();
    } else if (stepsSinceSnapshot > 0) {
      sendSnapshot(); // un instantané en attente faute de tampon libre
    }
  }
  timer = setTimeout(loop, paused ? 50 : clock.msUntilNextStep() / speed);
}

function init(setup: BattleSetup): void {
  generation++;
  const units = setupCapacity(setup);
  const extra = setupExtraProjectiles(setup);
  engine = new SimEngine(units, extra);
  engine.reset(setup);
  snapshotBytes = snapshotFloats(units, engine.walls.list.length, extra) * 4;
  for (let i = 0; i < pool.length; i++) pool[i] = new ArrayBuffer(snapshotBytes);
  clock.reset();
  initTime = performance.now();
  simMsSum = 0;
  stepsSinceSnapshot = 0;
  // Premier instantané immédiat (positions de départ).
  sendSnapshot();
  lastTime = performance.now();
  if (!timer) timer = setTimeout(loop, clock.stepMs);
}

ctx.onmessage = (e: MessageEvent<ArrayBuffer | ToWorker>): void => {
  const data = e.data;
  if (data instanceof ArrayBuffer) {
    giveBuffer(data);
    return;
  }
  switch (data.type) {
    case 'init':
      init(data.setup);
      break;
    case 'deploy':
      if (engine && engine.deployReserve(0, data.x, data.y) > 0) sendSnapshot();
      break;
    case 'commande':
      engine?.command(data.commande);
      break;
    case 'pause':
      paused = data.paused;
      lastTime = performance.now();
      break;
    case 'speed':
      speed = Math.max(0.25, Math.min(SIM.maxSpeed, data.speed));
      // Le rattrapage autorisé suit la vitesse (x4 = jusqu'à 4 fois plus de ticks d'un coup).
      clock.maxSteps = Math.ceil(SIM.maxStepsPerUpdate * speed);
      lastTime = performance.now();
      break;
  }
};
