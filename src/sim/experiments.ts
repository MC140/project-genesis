import { runHeadlessSimulation, TOTAL_TICKS } from './engine';
import { SCENARIO_PRESETS } from './scenarios';
import type { HistoryPoint, ScenarioModifiers, SimulationState } from './types';

export interface ExperimentSummary {
  scenarioId: string;
  scenarioName: string;
  seed: number;
  finalYear: number;
  status: SimulationState['status'];
  finalPopulation: number;
  peakPopulation: number;
  finalGdpPerCapita: number;
  finalLifeExpectancy: number;
  finalEnvHealth: number;
  finalStability: number;
  finalTechCount: number;
  finalAiAdoption: number;
  finalSurvivalRisk: number;
  regressedTechCount: number;
  history: HistoryPoint[];
}

export interface SensitivityResult {
  parameter: string;
  label: string;
  lowValue: number;
  highValue: number;
  lowPopulation: number;
  highPopulation: number;
  lowSurvivalRisk: number;
  highSurvivalRisk: number;
  lowGdpPerCapita: number;
  highGdpPerCapita: number;
  populationSwing: number;
  riskSwing: number;
}

export function summarizeRun(state: SimulationState): ExperimentSummary {
  const peakPop = state.history.reduce((m, h) => Math.max(m, h.population), state.demographics.totalPopulation);
  return {
    scenarioId: state.scenarioId,
    scenarioName: state.scenarioName,
    seed: state.seed,
    finalYear: state.year,
    status: state.status,
    finalPopulation: Math.round(state.demographics.totalPopulation),
    peakPopulation: Math.round(peakPop),
    finalGdpPerCapita: Math.round(state.economy.gdpPerCapita),
    finalLifeExpectancy: Number(state.demographics.lifeExpectancy.toFixed(1)),
    finalEnvHealth: Number((state.environment.overallHealth * 100).toFixed(1)),
    finalStability: Number((state.politics.politicalStability * 100).toFixed(1)),
    finalTechCount: state.tech.filter((t) => t.unlocked).length,
    finalAiAdoption: Number((state.ai.adoptionOverall * 100).toFixed(1)),
    finalSurvivalRisk: Number(state.survivalRisk.toFixed(1)),
    regressedTechCount: state.tech.filter((t) => t.regressed).length,
    history: state.history,
  };
}

export function runComparativeExperiment(
  scenarioAId: string,
  scenarioBId: string,
  seed: number,
  ticks = TOTAL_TICKS
): { a: ExperimentSummary; b: ExperimentSummary } {
  const stateA = runHeadlessSimulation(seed, scenarioAId, ticks);
  const stateB = runHeadlessSimulation(seed, scenarioBId, ticks);
  return {
    a: summarizeRun(stateA),
    b: summarizeRun(stateB),
  };
}

/**
 * One-at-a-time tornado sensitivity analysis measuring which assumptions exert
 * the strongest influence on 2250 population, GDP/capita, and survival risk.
 */
export function runSensitivityAnalysis(seed: number, ticks = TOTAL_TICKS): SensitivityResult[] {
  const base = SCENARIO_PRESETS[0];
  const params: { key: keyof ScenarioModifiers; label: string; low: number; high: number }[] = [
    { key: 'resourceRichnessMultiplier', label: 'Mineral & Fuel Endowment', low: 0.5, high: 1.75 },
    { key: 'researchEfficiencyMultiplier', label: 'Scientific Research Efficiency', low: 0.65, high: 1.45 },
    { key: 'equipmentDurabilityMultiplier', label: '2050 Equipment Durability', low: 0.6, high: 1.5 },
    { key: 'envRegenerationMultiplier', label: 'Ecosystem Regeneration Rate', low: 0.6, high: 1.5 },
    { key: 'fertilityResponseMultiplier', label: 'Demographic Fertility Propensity', low: 0.8, high: 1.25 },
    { key: 'initialTrustMultiplier', label: 'Initial Institutional Trust', low: 0.6, high: 1.3 },
  ];

  const results: SensitivityResult[] = [];
  for (const p of params) {
    const lowState = runHeadlessSimulation(seed, base.id, ticks, { [p.key]: p.low } as Partial<ScenarioModifiers>);
    const highState = runHeadlessSimulation(seed, base.id, ticks, { [p.key]: p.high } as Partial<ScenarioModifiers>);
    const lowPop = Math.round(lowState.demographics.totalPopulation);
    const highPop = Math.round(highState.demographics.totalPopulation);
    results.push({
      parameter: p.key,
      label: p.label,
      lowValue: p.low,
      highValue: p.high,
      lowPopulation: lowPop,
      highPopulation: highPop,
      lowSurvivalRisk: Number(lowState.survivalRisk.toFixed(1)),
      highSurvivalRisk: Number(highState.survivalRisk.toFixed(1)),
      lowGdpPerCapita: Math.round(lowState.economy.gdpPerCapita),
      highGdpPerCapita: Math.round(highState.economy.gdpPerCapita),
      populationSwing: Math.abs(highPop - lowPop),
      riskSwing: Number(Math.abs(highState.survivalRisk - lowState.survivalRisk).toFixed(1)),
    });
  }

  results.sort((a, b) => b.populationSwing - a.populationSwing);
  return results;
}
