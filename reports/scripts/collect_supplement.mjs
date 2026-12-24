import fs from 'node:fs';
import { runHeadlessSimulation, TOTAL_TICKS } from '/home/antigravity/project-genesis/src/sim/engine.ts';
import { runSensitivityAnalysis } from '/home/antigravity/project-genesis/src/sim/experiments.ts';
import { SCENARIO_PRESETS } from '/home/antigravity/project-genesis/src/sim/scenarios.ts';

const p = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/449aacd1-6dc8-4a45-ad7e-db7827b4ca63/scratch/genesis_experiment_results.json';
const data = JSON.parse(fs.readFileSync(p, 'utf8'));

const sens2324 = runSensitivityAnalysis(2324, TOTAL_TICKS);
const scenarios2324 = SCENARIO_PRESETS.map((sc) => {
  const st = runHeadlessSimulation(2324, sc.id, TOTAL_TICKS);
  const peakPop = st.history.reduce((m, h) => Math.max(m, h.population), st.demographics.totalPopulation);
  return {
    seed: st.seed,
    scenarioId: st.scenarioId,
    scenarioName: st.scenarioName,
    status: st.status,
    era: st.era,
    finalPopulation: Math.round(st.demographics.totalPopulation),
    peakPopulation: Math.round(peakPop),
    finalGdpPerCapita: Math.round(st.economy.gdpPerCapita),
    finalLifeExpectancy: Number(st.demographics.lifeExpectancy.toFixed(1)),
    finalTechCount: st.tech.filter((t) => t.unlocked).length,
    regressedTechCount: st.tech.filter((t) => t.regressed).length,
    finalAiAdoption: Number((st.ai.adoptionOverall * 100).toFixed(1)),
    finalEnvHealth: Number((st.environment.overallHealth * 100).toFixed(1)),
    finalForestCover: Number((st.environment.forestCoverFraction * 100).toFixed(1)),
    finalWarmingC: Number(st.environment.localWarmingC.toFixed(2)),
    finalUnemployment: Number((st.economy.unemploymentRate * 100).toFixed(1)),
    finalGini: Number(st.economy.giniCoefficient.toFixed(3)),
    finalStability: Number((st.politics.politicalStability * 100).toFixed(1)),
    finalSurvivalRisk: Number(st.survivalRisk.toFixed(1)),
    revolutionsCount: st.politics.revolutionsCount,
    activeSettlements: st.settlements.filter((s) => s.tier !== 'abandoned').length,
    abandonedSettlements: st.settlements.filter((s) => s.tier === 'abandoned').length,
    trajectory: st.history
      .filter((h, idx) => h.year % 5 === 0 || idx === st.history.length - 1)
      .map((h) => ({
        y: h.year,
        pop: Math.round(h.population),
        gdpC: Math.round(h.gdpPerCapita),
        env: Number((h.envHealth * 100).toFixed(1)),
        risk: Number(h.survivalRisk.toFixed(1)),
        tech: h.techUnlocked,
      })),
  };
});

data.scenarios2324 = scenarios2324;
data.sensitivity2324 = sens2324;
fs.writeFileSync(p, JSON.stringify(data, null, 2));

console.log('=== SENSITIVITY SEED 2324 ===');
for (const s of sens2324) {
  console.log(
    s.label.padEnd(32),
    'low:',
    (s.lowPopulation / 1e6).toFixed(2) + 'M',
    'high:',
    (s.highPopulation / 1e6).toFixed(2) + 'M',
    'swing:',
    (s.populationSwing / 1e6).toFixed(2) + 'M',
    'riskSwing:',
    s.riskSwing + '%'
  );
}
console.log('=== COLLAPSED 2050 & 2187 ===');
for (const r of data.seeds20.filter((x) => x.status === 'collapsed')) {
  console.log(r.seed, 'initMin:', r.initialMinerals, 'depl:', r.finalDepletion, 'crit:', r.criticalEventTitles);
}
console.log('=== SURVIVOR 2324 & 3146 INIT MINERALS ===');
for (const r of data.seeds20.filter((x) => x.seed === 2324 || x.seed === 3146)) {
  console.log(r.seed, 'initMin:', r.initialMinerals);
}
