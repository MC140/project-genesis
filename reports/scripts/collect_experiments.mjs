import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { runHeadlessSimulation, TOTAL_TICKS } from '/home/antigravity/project-genesis/src/sim/engine.ts';
import { runSensitivityAnalysis } from '/home/antigravity/project-genesis/src/sim/experiments.ts';
import { SCENARIO_PRESETS } from '/home/antigravity/project-genesis/src/sim/scenarios.ts';

function extractRunRecord(state, elapsedMs) {
  const peakPop = state.history.reduce((m, h) => Math.max(m, h.population), state.demographics.totalPopulation);
  const peakPoint = state.history.find((h) => h.population === peakPop) ?? state.history[state.history.length - 1];
  const unlockedTechs = state.tech.filter((t) => t.unlocked);
  const regressedTechs = state.tech.filter((t) => t.regressed);
  const techYear = (id) => {
    const t = state.tech.find((x) => x.id === id);
    return t && t.unlocked ? t.unlockedYear : null;
  };
  const criticalEvents = state.events.filter((e) => e.severity === 'critical');
  const warningEvents = state.events.filter((e) => e.severity === 'warning');
  const positiveEvents = state.events.filter((e) => e.severity === 'positive');
  const activeSettlements = state.settlements.filter((s) => s.tier !== 'abandoned');
  const abandonedSettlements = state.settlements.filter((s) => s.tier === 'abandoned');
  const largestCity = [...state.settlements].sort((a, b) => b.population - a.population)[0];

  // Sample trajectory every 5 years (41 points: 2050..2250)
  const traj = state.history
    .filter((h, idx) => h.year % 5 === 0 || idx === state.history.length - 1)
    .map((h) => ({
      y: h.year,
      pop: Math.round(h.population),
      gdpC: Math.round(h.gdpPerCapita),
      gdp: Number(h.gdp.toFixed(1)),
      unemp: Number((h.unemployment * 100).toFixed(1)),
      inf: Number((h.inflation * 100).toFixed(1)),
      le: Number(h.lifeExpectancy.toFixed(1)),
      tech: h.techUnlocked,
      ai: Number((h.aiAdoption * 100).toFixed(1)),
      env: Number((h.envHealth * 100).toFixed(1)),
      forest: Number((h.forestCover * 100).toFixed(1)),
      risk: Number(h.survivalRisk.toFixed(1)),
      stab: Number((h.stability * 100).toFixed(1)),
      eGen: Number(h.energyGenerationGWh.toFixed(0)),
      eDem: Number(h.energyDemandGWh.toFixed(0)),
      gini: Number(h.gini.toFixed(3)),
    }));

  return {
    seed: state.seed,
    scenarioId: state.scenarioId,
    scenarioName: state.scenarioName,
    elapsedMs: Number(elapsedMs.toFixed(1)),
    landAreaKm2: state.world.landAreaKm2,
    riverCount: state.world.riverPaths.length,
    initialMinerals: state.initialMineralTotals,
    finalDepletion: state.resources.depletionPercent,
    finalYear: state.year,
    status: state.status,
    statusReason: state.statusReason,
    era: state.era,
    finalPopulation: Math.round(state.demographics.totalPopulation),
    peakPopulation: Math.round(peakPop),
    peakYear: peakPoint ? peakPoint.year : state.year,
    finalGdp: Number(state.economy.gdp.toFixed(1)),
    finalGdpPerCapita: Math.round(state.economy.gdpPerCapita),
    finalUnemployment: Number((state.economy.unemploymentRate * 100).toFixed(1)),
    finalInflation: Number((state.economy.inflationRate * 100).toFixed(1)),
    finalGini: Number(state.economy.giniCoefficient.toFixed(3)),
    finalDebtToGdp: Number((state.economy.debtToGdp * 100).toFixed(1)),
    finalLifeExpectancy: Number(state.demographics.lifeExpectancy.toFixed(1)),
    finalTfr: Number(state.demographics.totalFertilityRate.toFixed(2)),
    finalHappiness: Number((state.demographics.happiness * 100).toFixed(1)),
    finalStability: Number((state.politics.politicalStability * 100).toFixed(1)),
    finalGovernance: state.politics.governance,
    revolutionsCount: state.politics.revolutionsCount,
    reformsPassed: state.politics.reformsPassed,
    finalTechCount: unlockedTechs.length,
    regressedTechCount: regressedTechs.length,
    finalAiAdoption: Number((state.ai.adoptionOverall * 100).toFixed(1)),
    finalComputeTFlops: Number(state.ai.computeCapacityTFlops.toFixed(1)),
    finalEnvHealth: Number((state.environment.overallHealth * 100).toFixed(1)),
    finalForestCover: Number((state.environment.forestCoverFraction * 100).toFixed(1)),
    finalWarmingC: Number(state.environment.localWarmingC.toFixed(2)),
    finalSurvivalRisk: Number(state.survivalRisk.toFixed(1)),
    activeSettlements: activeSettlements.length,
    abandonedSettlements: abandonedSettlements.length,
    largestCity: largestCity ? { name: largestCity.name, pop: Math.round(largestCity.population), tier: largestCity.tier } : null,
    milestones: {
      metallurgy: techYear('metallurgy'),
      mechanical_engineering: techYear('mechanical_engineering'),
      domestic_computing: techYear('domestic_computing'),
      semiconductor_fab: techYear('semiconductor_fab'),
      nuclear_fission: techYear('nuclear_fission'),
      applied_ai: techYear('applied_ai'),
      biotechnology: techYear('biotechnology'),
      fusion_energy: techYear('fusion_energy'),
      arcology_urbanism: techYear('arcology_urbanism'),
    },
    eventCounts: {
      total: state.events.length,
      critical: criticalEvents.length,
      warning: warningEvents.length,
      positive: positiveEvents.length,
    },
    criticalEventTitles: [...new Set(criticalEvents.map((e) => `${e.year}: ${e.title}`))].slice(0, 8),
    positiveEventTitles: [...new Set(positiveEvents.map((e) => `${e.year}: ${e.title}`))].slice(0, 6),
    chronicleHeadlines: state.chronicle.map((c) => ({ year: c.year, headline: c.headline, era: c.era })),
    trajectory: traj,
  };
}

const outDir = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/449aacd1-6dc8-4a45-ad7e-db7827b4ca63/scratch';
fs.mkdirSync(outDir, { recursive: true });

// 1. Original 20-Seed Baseline Monte Carlo Ensemble (seeds 2050 + i * 137)
const ensembleStart = performance.now();
const seeds20 = [];
for (let i = 0; i < 20; i++) {
  const seed = 2050 + i * 137;
  const t0 = performance.now();
  const state = runHeadlessSimulation(seed, 'baseline_2050', TOTAL_TICKS);
  const dt = performance.now() - t0;
  seeds20.push(extractRunRecord(state, dt));
}
const ensembleTotalMs = performance.now() - ensembleStart;

// 2. 11-Scenario Comparative Matrix on Seed 2050 (fragile seed) & Seed 2187 (default thriving seed)
const scenarios2050 = [];
const tSc0 = performance.now();
for (const sc of SCENARIO_PRESETS) {
  const t0 = performance.now();
  const st = runHeadlessSimulation(2050, sc.id, TOTAL_TICKS);
  scenarios2050.push(extractRunRecord(st, performance.now() - t0));
}
const scenarios2050Ms = performance.now() - tSc0;

const scenarios2187 = [];
const tSc1 = performance.now();
for (const sc of SCENARIO_PRESETS) {
  const t0 = performance.now();
  const st = runHeadlessSimulation(2187, sc.id, TOTAL_TICKS);
  scenarios2187.push(extractRunRecord(st, performance.now() - t0));
}
const scenarios2187Ms = performance.now() - tSc1;

// 3. Tornado Sensitivity Analysis (12 full 200-year runs on Seed 2187)
const tSens = performance.now();
const sensitivity2187 = runSensitivityAnalysis(2187, TOTAL_TICKS);
const sensitivityMs = performance.now() - tSens;

const payload = {
  generatedAt: new Date().toISOString(),
  engineVersion: 'Project Genesis v1.0 (unmodified src/sim/engine.ts)',
  totalTicksPerRun: TOTAL_TICKS,
  benchmarks: {
    ensemble20TotalMs: Number(ensembleTotalMs.toFixed(1)),
    ensemble20MeanMs: Number((ensembleTotalMs / 20).toFixed(1)),
    ensemble20MinMs: Math.min(...seeds20.map((s) => s.elapsedMs)),
    ensemble20MaxMs: Math.max(...seeds20.map((s) => s.elapsedMs)),
    msPerQuarterTick: Number((ensembleTotalMs / (20 * TOTAL_TICKS)).toFixed(3)),
    scenarios11Seed2050Ms: Number(scenarios2050Ms.toFixed(1)),
    scenarios11Seed2187Ms: Number(scenarios2187Ms.toFixed(1)),
    sensitivity12RunsMs: Number(sensitivityMs.toFixed(1)),
  },
  seeds20,
  scenarios2050,
  scenarios2187,
  sensitivity2187,
};

const outPath = path.join(outDir, 'genesis_experiment_results.json');
fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));
console.log('Saved experiment data to:', outPath);
console.log('Benchmarks:', JSON.stringify(payload.benchmarks));
console.log(
  '20-seed statuses:',
  seeds20.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {})
);
for (const r of seeds20) {
  console.log(
    `Seed ${r.seed}: ${r.status.padEnd(19)} | pop=${(r.finalPopulation / 1e6).toFixed(2)}M (peak ${(r.peakPopulation / 1e6).toFixed(2)}M@${r.peakYear}) | ` +
      `gdpC=$${r.finalGdpPerCapita.toLocaleString().padStart(7)} | tech=${String(r.finalTechCount).padStart(2)}/24 (comp@${r.milestones.domestic_computing ?? 'NEVER'}, fab@${r.milestones.semiconductor_fab ?? 'NEVER'}) | ` +
      `gov=${r.finalGovernance} rev=${r.revolutionsCount} | env=${r.finalEnvHealth}% | ${r.elapsedMs}ms`
  );
}
