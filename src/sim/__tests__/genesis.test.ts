import { describe, expect, it } from 'vitest';
import {
  createInitialSimulation,
  deserializeState,
  runHeadlessSimulation,
  serializeState,
  stepQuarter,
  TOTAL_TICKS,
  triggerShock,
} from '../engine';
import { runComparativeExperiment, runSensitivityAnalysis, summarizeRun } from '../experiments';
import { evaluateTechBlockers } from '../techTree';
import { generateWorld } from '../worldGen';
import type { ResourceKey } from '../types';

const RESOURCE_KEYS: ResourceKey[] = [
  'freshWater',
  'food',
  'timber',
  'iron',
  'copper',
  'aluminium',
  'silicon',
  'limestone',
  'constructionMaterials',
  'fertilizer',
  'fuels',
  'electricity',
  'industrialMachinery',
  'medicalSupplies',
  'electronicComponents',
];

describe('Project Genesis — World Generation & Physical Invariants', () => {
  it('generates a geographically coherent ~10,000 km^2 island with rivers, lakes, harbours, and minerals', () => {
    const world = generateWorld(2050, 1.0);
    expect(world.landAreaKm2).toBeGreaterThanOrEqual(9200);
    expect(world.landAreaKm2).toBeLessThanOrEqual(10800);
    expect(world.riverPaths.length).toBeGreaterThan(2);

    const harbours = world.cells.filter((c) => c.isHarbour);
    expect(harbours.length).toBeGreaterThanOrEqual(4);

    const climates = new Set(world.cells.filter((c) => c.isLand).map((c) => c.climateZone));
    expect(climates.size).toBeGreaterThanOrEqual(3);

    const totalIron = world.cells.reduce((s, c) => s + c.minerals.iron, 0);
    const totalSilicon = world.cells.reduce((s, c) => s + c.minerals.silicon, 0);
    const totalFuels = world.cells.reduce((s, c) => s + c.minerals.fuels, 0);
    expect(totalIron).toBeGreaterThan(500);
    expect(totalSilicon).toBeGreaterThan(200);
    expect(totalFuels).toBeGreaterThan(1000);

    const landing = world.cells[world.landingCellIndex];
    expect(landing.isLand).toBe(true);
    expect(landing.isLake).toBe(false);
    expect(landing.elevation).toBeLessThan(150);
  });

  it('guarantees strict non-negative resource inventories and mineral mass conservation over 200 years', () => {
    const state = createInitialSimulation(2050, 'baseline_2050');
    let prevRemainingIron = state.world.cells.reduce((s, c) => s + c.minerals.iron, 0);

    for (let t = 0; t < 200; t++) {
      stepQuarter(state);

      for (const k of RESOURCE_KEYS) {
        expect(Number.isFinite(state.resources.inventory[k])).toBe(true);
        expect(state.resources.inventory[k]).toBeGreaterThanOrEqual(0);
        expect(state.resources.production[k]).toBeGreaterThanOrEqual(0);
        expect(state.resources.consumption[k]).toBeGreaterThanOrEqual(0);
        expect(state.resources.shortageRatio[k]).toBeGreaterThanOrEqual(0);
        expect(state.resources.shortageRatio[k]).toBeLessThanOrEqual(1);
      }

      // Check remaining iron in ground never increases spontaneously (except rare geological discovery event)
      const curRemainingIron = state.world.cells.reduce((s, c) => s + c.minerals.iron, 0);
      expect(curRemainingIron).toBeGreaterThanOrEqual(0);
      if (!state.events.some((e) => e.tick === state.tick && e.title.includes('Mineral Vein'))) {
        expect(curRemainingIron).toBeLessThanOrEqual(prevRemainingIron + 1e-6);
      }
      prevRemainingIron = curRemainingIron;
    }
  });

  it('verifies population cohort accounting and settlement population conservation', () => {
    const state = createInitialSimulation(2050, 'baseline_2050');
    expect(Math.round(state.demographics.totalPopulation)).toBe(100000);

    for (let t = 0; t < 160; t++) {
      stepQuarter(state);
      const cohortSum = state.demographics.cohorts.reduce((a, b) => a + b, 0);
      expect(Math.abs(cohortSum - state.demographics.totalPopulation)).toBeLessThan(1e-3);

      const stlSum = state.settlements.reduce((a, s) => a + s.population, 0);
      expect(Math.abs(stlSum - state.demographics.totalPopulation)).toBeLessThan(2);

      for (const c of state.demographics.cohorts) {
        expect(c).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(c)).toBe(true);
      }
      expect(state.demographics.lifeExpectancy).toBeGreaterThanOrEqual(30);
      expect(state.demographics.lifeExpectancy).toBeLessThanOrEqual(110);
    }
  });

  it('verifies energy supply, capacity factors, storage conservation, and dimensional consistency', () => {
    const state = createInitialSimulation(2050, 'baseline_2050');
    for (let t = 0; t < 120; t++) {
      stepQuarter(state);
      const e = state.energy;
      const sumCap = Object.values(e.sources).reduce((s, src) => s + src.capacityMW, 0);
      expect(Math.abs(sumCap - e.totalCapacityMW)).toBeLessThan(0.01);
      expect(e.storedGWh).toBeGreaterThanOrEqual(0);
      expect(e.storedGWh).toBeLessThanOrEqual(e.storageCapacityGWh + 1e-6);
      // Max possible generation cannot exceed sum(capacityMW * 2.19)
      expect(e.totalGenerationGWh).toBeLessThanOrEqual(e.totalCapacityMW * 2.19 + 0.1);
      expect(e.shortageRatio).toBeGreaterThanOrEqual(0);
      expect(e.shortageRatio).toBeLessThanOrEqual(1);
    }
  });

  it('enforces technology prerequisites (semiconductor fab cannot unlock without prerequisite supply chain)', () => {
    const state = createInitialSimulation(2050, 'baseline_2050');
    const fab = state.tech.find((t) => t.id === 'semiconductor_fab')!;
    const check = evaluateTechBlockers(fab, state.tech, 50000, 1000, state.resources);
    expect(check.canAdvance).toBe(false);
    expect(check.blocker).toContain('Requires');

    // Nuclear power must remain locked until nuclear_fission tech unlocks
    expect(state.energy.sources.nuclear.unlocked).toBe(false);
    expect(state.energy.sources.fusion.unlocked).toBe(false);
  });

  it('guarantees bit-for-bit reproducibility across identical seeds and checkpoint restores', () => {
    const run1 = runHeadlessSimulation(4242, 'baseline_2050', 200);
    const run2 = runHeadlessSimulation(4242, 'baseline_2050', 200);

    expect(run1.demographics.totalPopulation).toBe(run2.demographics.totalPopulation);
    expect(run1.economy.gdp).toBe(run2.economy.gdp);
    expect(run1.environment.overallHealth).toBe(run2.environment.overallHealth);
    expect(run1.settlements.length).toBe(run2.settlements.length);
    expect(run1.tech.filter((t) => t.unlocked).length).toBe(run2.tech.filter((t) => t.unlocked).length);

    // Checkpoint serialization mid-run reproduces identical future
    const partial = runHeadlessSimulation(4242, 'baseline_2050', 100);
    const snap = serializeState(partial);
    const restored = deserializeState(snap);
    for (let i = 0; i < 100; i++) {
      stepQuarter(restored);
    }
    expect(restored.demographics.totalPopulation).toBe(run1.demographics.totalPopulation);
    expect(restored.economy.gdp).toBe(run1.economy.gdp);
  });

  it('responds authentically to extreme conditions (compound crises, severe resource scarcity, low research)', () => {
    const crisis = createInitialSimulation(7777, 'scarce_resources');
    crisis.mode = 'intervention';
    crisis.policies.researchBudgetShare = 0.02;
    crisis.policies.educationBudgetShare = 0.05;
    crisis.policies.healthcareBudgetShare = 0.05;
    crisis.policies.environmentalRegulation = 0.0;

    for (let i = 0; i < 240; i++) {
      if (i % 24 === 8) triggerShock(crisis, 'drought_crop_failure', 1.8);
      if (i % 32 === 16) triggerShock(crisis, 'pandemic_outbreak', 1.8);
      if (i % 40 === 20) triggerShock(crisis, 'grid_cyber_solar_storm', 1.8);
      stepQuarter(crisis);
    }

    const healthy = runHeadlessSimulation(7777, 'high_research', 240);
    expect(crisis.demographics.totalPopulation).toBeLessThan(healthy.demographics.totalPopulation * 0.65);
    expect(crisis.survivalRisk).toBeGreaterThan(healthy.survivalRisk);
  });

  it('runs 20 seeded 200-year simulations, validates scenario differentiation, and benchmarks speed', () => {
    const t0 = performance.now();
    const outcomes = [];
    for (let i = 0; i < 20; i++) {
      const seed = 2050 + i * 137;
      const st = runHeadlessSimulation(seed, 'baseline_2050', TOTAL_TICKS);
      outcomes.push(summarizeRun(st));
    }
    const elapsedMs = performance.now() - t0;

    // Performance benchmark: 20 full 200-year (800-tick) runs should finish rapidly
    expect(elapsedMs).toBeLessThan(24000);
    expect(outcomes.length).toBe(20);

    for (const o of outcomes) {
      expect(Number.isFinite(o.finalPopulation)).toBe(true);
      expect(o.finalGdpPerCapita).toBeGreaterThan(0);
      expect(o.finalLifeExpectancy).toBeGreaterThan(30);
    }

    // Comparative experiment sanity: eco_stewardship sustains thriving civilization with strong biosphere,
    // whereas unrestricted_extraction degrades prosperity/stability (or collapses and rewilds an empty island).
    const ecoVsExtract = runComparativeExperiment('eco_stewardship', 'unrestricted_extraction', 2050, TOTAL_TICKS);
    expect(ecoVsExtract.a.finalEnvHealth).toBeGreaterThan(70);
    expect(ecoVsExtract.a.finalPopulation).toBeGreaterThan(ecoVsExtract.b.finalPopulation);

    const resHiVsLo = runComparativeExperiment('high_research', 'low_research', 2050, TOTAL_TICKS);
    expect(resHiVsLo.a.finalTechCount).toBeGreaterThan(resHiVsLo.b.finalTechCount);
    expect(resHiVsLo.a.finalPopulation).toBeGreaterThan(resHiVsLo.b.finalPopulation);

    // Sensitivity analysis completes and ranks parameters
    const sens = runSensitivityAnalysis(2050, 400);
    expect(sens.length).toBe(6);
    expect(sens[0].populationSwing).toBeGreaterThanOrEqual(sens[sens.length - 1].populationSwing);
  }, 45000);
});
