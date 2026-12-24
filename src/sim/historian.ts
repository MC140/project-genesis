import type {
  ChronicleEntry,
  MetricBreakdown,
  MetricDriver,
  SimulationState,
} from './types';

function fmtPop(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  return Math.round(n).toLocaleString();
}

function fmtMoney(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}T`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}B`;
  return `$${n.toFixed(0)}M`;
}

/**
 * Deterministic Civilization Historian.
 * Generates grounded chronicle narratives strictly from actual simulation deltas,
 * recorded events, leaders, tech milestones, and settlement trajectories.
 */
export function generateChronicleEntry(
  state: SimulationState,
  prevSnapshot: {
    year: number;
    population: number;
    gdpPerCapita: number;
    techCount: number;
    envHealth: number;
    governance: string;
    leaderName: string;
  }
): ChronicleEntry {
  const curPop = state.demographics.totalPopulation;
  const popDeltaPct = ((curPop - prevSnapshot.population) / Math.max(1, prevSnapshot.population)) * 100;
  const gdpDeltaPct = ((state.economy.gdpPerCapita - prevSnapshot.gdpPerCapita) / Math.max(1, prevSnapshot.gdpPerCapita)) * 100;
  const curTechCount = state.tech.filter((t) => t.unlocked).length;
  const recentEvents = state.events.filter((e) => e.year > prevSnapshot.year && e.year <= state.year);
  const criticalEvents = recentEvents.filter((e) => e.severity === 'critical');
  const positiveEvents = recentEvents.filter((e) => e.severity === 'positive');
  const unlockedRecently = state.tech.filter(
    (t) => t.unlocked && t.unlockedYear !== null && t.unlockedYear > prevSnapshot.year && t.unlockedYear <= state.year
  );
  const regressedTechs = state.tech.filter((t) => t.regressed);

  const largestCity = [...state.settlements].sort((a, b) => b.population - a.population)[0];
  const abandonedCount = state.settlements.filter((s) => s.tier === 'abandoned').length;

  // Determine grounded headline
  let headline: string;
  if (state.status === 'extinct') {
    headline = `Silence Across the Island (${state.year})`;
  } else if (state.status === 'collapsed') {
    headline = `Systemic Breakdown in the ${Math.floor(state.year / 10) * 10}s`;
  } else if (criticalEvents.length >= 2) {
    headline = `Years of Crisis: ${criticalEvents[0].title}`;
  } else if (unlockedRecently.some((t) => t.tier >= 5)) {
    headline = `Frontier Breakthrough: ${unlockedRecently.find((t) => t.tier >= 5)!.name}`;
  } else if (unlockedRecently.some((t) => t.id === 'semiconductor_fab')) {
    headline = 'Domestic Silicon Sovereignty Achieved';
  } else if (popDeltaPct > 18 && gdpDeltaPct > 8) {
    headline = `Expansion and Prosperity Under ${state.politics.leader.name}`;
  } else if (popDeltaPct < -6) {
    headline = `Demographic Contraction (${popDeltaPct.toFixed(1)}%)`;
  } else if (state.politics.governance !== prevSnapshot.governance) {
    headline = `Constitutional Shift to ${state.politics.governance.replace(/_/g, ' ')}`;
  } else if (positiveEvents.length > 0) {
    headline = positiveEvents[0].title;
  } else if (state.year <= 2060) {
    headline = 'Establishing the First Foothold';
  } else {
    headline = `Consolidation in the ${state.era.replace(/_/g, ' ')} Era`;
  }

  const sentences: string[] = [];

  // Demographics & Urbanism
  const popVerb = popDeltaPct > 3 ? `expanded by ${popDeltaPct.toFixed(1)}%` : popDeltaPct < -3 ? `contracted by ${Math.abs(popDeltaPct).toFixed(1)}%` : 'remained broadly stable';
  sentences.push(
    `Between ${prevSnapshot.year} and ${state.year}, the island population ${popVerb} to ${fmtPop(curPop)} across ${state.settlements.filter((s) => s.tier !== 'abandoned').length} active settlements, led by ${largestCity ? `${largestCity.name} (${fmtPop(largestCity.population)})` : 'the initial enclave'}.`
  );

  // Economy & Living Standards
  sentences.push(
    `Real GDP per capita reached $${Math.round(state.economy.gdpPerCapita).toLocaleString()} (${gdpDeltaPct >= 0 ? '+' : ''}${gdpDeltaPct.toFixed(1)}% over the period), with unemployment at ${(state.economy.unemploymentRate * 100).toFixed(1)}%, inflation at ${(state.economy.inflationRate * 100).toFixed(1)}%, and life expectancy standing at ${state.demographics.lifeExpectancy.toFixed(1)} years.`
  );

  // Science, Industry & AI
  if (unlockedRecently.length > 0) {
    const names = unlockedRecently.slice(0, 3).map((t) => t.name).join(', ');
    sentences.push(`Domestic scientists and engineers mastered ${names}, bringing total operational technologies to ${curTechCount} of ${state.tech.length}.`);
  } else if (regressedTechs.length > 0) {
    sentences.push(`Severe industrial and STEM erosion caused technological regression in ${regressedTechs.slice(0, 2).map((t) => t.name).join(' and ')}.`);
  } else if (state.resources.importedEquipmentHealth < 0.45 && curTechCount < 8) {
    sentences.push(`Aging 2050 imported machinery (now at ${Math.round(state.resources.importedEquipmentHealth * 100)}% integrity) strained domestic production before full industrial self-reliance was secured.`);
  }

  if (state.ai.adoptionOverall > 0.25) {
    sentences.push(
      `AI systems reached ${Math.round(state.ai.adoptionOverall * 100)}% societal adoption (${state.ai.computeCapacityTFlops.toFixed(0)} TFLOPS, consuming ${state.ai.energyDemandGWh.toFixed(0)} GWh/qtr), boosting productivity by ${Math.round((state.ai.productivityBoost - 1) * 100)}% while displacing ${(state.ai.labourDisplacementRate * 100).toFixed(1)}% of routine roles annually.`
    );
  }

  // Politics & Society
  if (state.politics.leader.name !== prevSnapshot.leaderName || state.politics.governance !== prevSnapshot.governance) {
    sentences.push(
      `Leadership transitioned to ${state.politics.leader.name} (${state.politics.leader.faction}) under a ${state.politics.governance.replace(/_/g, ' ')} system, with public trust at ${Math.round(state.politics.publicTrust * 100)}% and political stability at ${Math.round(state.politics.politicalStability * 100)}%.`
    );
  } else if (state.politics.protestIntensity > 0.45 || state.politics.polarization > 0.65) {
    sentences.push(
      `Civic unrest escalated under ${state.politics.leader.name} as polarization (${Math.round(state.politics.polarization * 100)}%) and inequality (Gini ${state.economy.giniCoefficient.toFixed(2)}) eroded trust in institutions.`
    );
  }

  // Ecology & Risks
  if (state.environment.overallHealth < 0.52 || state.environment.airPollutionIndex > 45) {
    sentences.push(
      `Ecological strain intensified: island forest cover fell to ${Math.round(state.environment.forestCoverFraction * 100)}%, air pollution climbed to AQI excess ${Math.round(state.environment.airPollutionIndex)}, and environmental health dropped to ${Math.round(state.environment.overallHealth * 100)}%.`
    );
  } else if (state.environment.overallHealth > prevSnapshot.envHealth + 0.04) {
    sentences.push(
      `Conservation measures and clean infrastructure lifted environmental health to ${Math.round(state.environment.overallHealth * 100)}%, with forest cover at ${Math.round(state.environment.forestCoverFraction * 100)}%.`
    );
  }

  if (abandonedCount > 0) {
    sentences.push(`${abandonedCount} former settlement${abandonedCount > 1 ? 's have' : ' has'} been abandoned following local economic or ecological decline.`);
  }

  if (criticalEvents.length > 0) {
    sentences.push(`Notable crisis: ${criticalEvents[0].title} — ${criticalEvents[0].cause}`);
  }

  return {
    id: `chron_${state.year}_${state.tick}`,
    yearRange: `${prevSnapshot.year}–${state.year}`,
    year: state.year,
    headline,
    era: state.era,
    narrative: sentences.join(' '),
    keyStats: {
      population: Math.round(curPop),
      gdpPerCapita: Math.round(state.economy.gdpPerCapita),
      lifeExpectancy: Number(state.demographics.lifeExpectancy.toFixed(1)),
      envHealth: Number((state.environment.overallHealth * 100).toFixed(1)),
      techCount: curTechCount,
    },
  };
}

/**
 * Computes transparent causal driver breakdowns for every major KPI on the Live Intelligence Dashboard.
 * Clicking any metric displays these exact simulation-derived drivers.
 */
export function computeMetricBreakdowns(state: SimulationState): Record<string, MetricBreakdown> {
  const { demographics, economy, energy, resources, environment, politics, ai, settlements } = state;
  const activeSettlements = settlements.filter((s) => s.tier !== 'abandoned');

  const topUnemploymentSettlements = [...activeSettlements]
    .sort((a, b) => b.localUnemployment - a.localUnemployment)
    .slice(0, 4)
    .map((s) => ({ name: s.name, value: `${(s.localUnemployment * 100).toFixed(1)}%` }));

  const sectorList = Object.values(economy.sectors);
  const shrinkingSectors = [...sectorList]
    .sort((a, b) => a.capacityUtilization - b.capacityUtilization)
    .slice(0, 3);

  const autoPolicyLabel =
    state.policies.automationPolicy === 'retraining_ubi'
      ? 'Retraining + UBI'
      : state.policies.automationPolicy === 'regulated_slow'
      ? 'Regulated Slow'
      : 'Unrestricted';

  const unemploymentDrivers: MetricDriver[] = [
    {
      factor: 'AI & Robotics Displacement',
      impact: Number((economy.unemploymentRate * economy.automationUnemploymentShare * 100).toFixed(1)),
      unit: 'pp',
      direction: economy.automationUnemploymentShare > 0.25 ? 'negative' : 'neutral',
      detail: `Automation accounts for ~${Math.round(economy.automationUnemploymentShare * 100)}% of joblessness; policy is ${autoPolicyLabel}.`,
    },
    ...shrinkingSectors.map((sec): MetricDriver => ({
      factor: `${sec.label} Utilization`,
      impact: Math.round((1 - sec.capacityUtilization) * 100),
      unit: '% idle',
      direction: sec.capacityUtilization < 0.78 ? 'negative' : 'positive',
      detail: `Limiting factor: ${sec.limitingFactor}. Employs ${Math.round(sec.employment).toLocaleString()} workers.`,
    })),
    {
      factor: 'Energy & Capital Constraints',
      impact: Math.round(energy.shortageRatio * 100),
      unit: '% grid gap',
      direction: energy.shortageRatio > 0.05 ? 'negative' : 'positive',
      detail: `Grid reliability ${Math.round(energy.gridReliability * 100)}%, imported equipment health ${Math.round(resources.importedEquipmentHealth * 100)}%.`,
    },
  ];

  const popDrivers: MetricDriver[] = [
    {
      factor: 'Total Fertility Rate (TFR)',
      impact: Number(demographics.totalFertilityRate.toFixed(2)),
      unit: 'births/woman',
      direction: demographics.totalFertilityRate >= 2.1 ? 'positive' : 'negative',
      detail: `Birth rate ${demographics.birthRatePer1000.toFixed(1)}/1k vs death rate ${demographics.deathRatePer1000.toFixed(1)}/1k.`,
    },
    {
      factor: 'Housing Availability',
      impact: Math.round(demographics.housingCoverage * 100),
      unit: '% covered',
      direction: demographics.housingCoverage > 0.9 ? 'positive' : 'negative',
      detail: `Housing shortages suppress family formation and trigger out-migration.`,
    },
    {
      factor: 'Food & Water Security',
      impact: Math.round(Math.min(resources.reservesDays.food, resources.reservesDays.freshWater)),
      unit: 'days reserve',
      direction: resources.shortageRatio.food < 0.05 && resources.shortageRatio.freshWater < 0.05 ? 'positive' : 'negative',
      detail: `Food shortage ${Math.round(resources.shortageRatio.food * 100)}%, freshwater shortage ${Math.round(resources.shortageRatio.freshWater * 100)}%.`,
    },
    {
      factor: 'Healthcare & Life Expectancy',
      impact: Number(demographics.lifeExpectancy.toFixed(1)),
      unit: 'yrs',
      direction: demographics.lifeExpectancy >= 78 ? 'positive' : 'negative',
      detail: `Medical supplies shortage ${Math.round(resources.shortageRatio.medicalSupplies * 100)}%, air pollution AQI excess ${Math.round(environment.airPollutionIndex)}.`,
    },
  ];

  const gdpDrivers: MetricDriver[] = [
    {
      factor: 'Total Factor Productivity',
      impact: Number(economy.productivityIndex.toFixed(2)),
      unit: '× 2050 base',
      direction: economy.productivityIndex >= 1.1 ? 'positive' : 'negative',
      detail: `Driven by ${state.tech.filter((t) => t.unlocked).length} unlocked technologies, STEM share ${(demographics.tertiaryStemShare * 100).toFixed(1)}%, and AI boost ×${ai.productivityBoost.toFixed(2)}.`,
    },
    {
      factor: 'Energy Availability',
      impact: Math.round((1 - energy.shortageRatio) * 100),
      unit: '% met',
      direction: energy.shortageRatio < 0.04 ? 'positive' : 'negative',
      detail: `${energy.totalGenerationGWh.toFixed(0)} GWh/qtr produced vs ${energy.totalDemandGWh.toFixed(0)} GWh/qtr demanded.`,
    },
    {
      factor: 'Industrial Capital & Machinery',
      impact: Math.round(resources.inventory.industrialMachinery),
      unit: 'units',
      direction: resources.shortageRatio.industrialMachinery < 0.1 ? 'positive' : 'negative',
      detail: `Capital stock ${fmtMoney(economy.capitalStock)}; private investment ${fmtMoney(economy.privateInvestment)}/yr.`,
    },
    {
      factor: 'Institutional Effectiveness',
      impact: Math.round(politics.institutionalEffectiveness * 100),
      unit: '%',
      direction: politics.institutionalEffectiveness > 0.65 ? 'positive' : 'negative',
      detail: `Corruption drag ${Math.round(politics.corruption * 100)}%, political stability ${Math.round(politics.politicalStability * 100)}%.`,
    },
  ];

  const inflationDrivers: MetricDriver[] = [
    {
      factor: 'Supply-Side Resource Scarcity',
      impact: Number((Math.max(resources.shortageRatio.food, resources.shortageRatio.electricity, resources.shortageRatio.constructionMaterials) * 100).toFixed(1)),
      unit: '% peak deficit',
      direction: resources.shortageRatio.food > 0.08 || energy.shortageRatio > 0.08 ? 'negative' : 'positive',
      detail: 'Shortages in food, energy, or construction materials push consumer prices up sharply.',
    },
    {
      factor: 'Fiscal Deficit & Public Debt',
      impact: Number((economy.debtToGdp * 100).toFixed(1)),
      unit: '% debt/GDP',
      direction: economy.debtToGdp > 0.9 ? 'negative' : 'neutral',
      detail: `Fiscal balance ${fmtMoney(economy.fiscalBalance)}/yr at ${(state.policies.taxRate * 100).toFixed(0)}% tax rate.`,
    },
    {
      factor: 'Currency & Institutional Confidence',
      impact: Math.round(economy.currencyStability * 100),
      unit: '% stability',
      direction: economy.currencyStability > 0.75 ? 'positive' : 'negative',
      detail: `Public trust ${Math.round(politics.publicTrust * 100)}% anchors inflation expectations.`,
    },
  ];

  const lifeExpDrivers: MetricDriver[] = [
    {
      factor: 'Medical Technology & Supplies',
      impact: Math.round((1 - resources.shortageRatio.medicalSupplies) * 100),
      unit: '% supplied',
      direction: resources.shortageRatio.medicalSupplies < 0.1 ? 'positive' : 'negative',
      detail: `Healthcare budget share ${(state.policies.healthcareBudgetShare * 100).toFixed(0)}%; health index ${Math.round(demographics.healthIndex * 100)}%.`,
    },
    {
      factor: 'Nutrition & Clean Water',
      impact: Math.round((1 - Math.max(resources.shortageRatio.food, resources.shortageRatio.freshWater)) * 100),
      unit: '% adequacy',
      direction: resources.shortageRatio.food < 0.05 && resources.shortageRatio.freshWater < 0.05 ? 'positive' : 'negative',
      detail: `Malnutrition and contaminated water are the fastest mortality escalators.`,
    },
    {
      factor: 'Environmental Pollution Penalty',
      impact: Number((-((environment.airPollutionIndex * 0.065 + environment.waterPollutionIndex * 0.045))).toFixed(1)),
      unit: 'yrs',
      direction: environment.airPollutionIndex > 25 ? 'negative' : 'positive',
      detail: `Air pollution index ${environment.airPollutionIndex.toFixed(1)}, water pollution ${environment.waterPollutionIndex.toFixed(1)}.`,
    },
  ];

  const stabilityDrivers: MetricDriver[] = [
    {
      factor: 'Public Trust & Corruption',
      impact: Math.round(politics.publicTrust * 100),
      unit: '% trust',
      direction: politics.publicTrust > 0.55 ? 'positive' : 'negative',
      detail: `Corruption index ${Math.round(politics.corruption * 100)}%; leader integrity ${Math.round(politics.leader.integrity * 100)}%.`,
    },
    {
      factor: 'Inequality & Polarization',
      impact: Math.round(politics.polarization * 100),
      unit: '% polarized',
      direction: politics.polarization > 0.55 ? 'negative' : 'positive',
      detail: `Gini coefficient ${economy.giniCoefficient.toFixed(2)}; behavioural tribalism ${Math.round(demographics.behaviouralIndices.tribalism * 100)}%.`,
    },
    {
      factor: 'Economic Distress & Protests',
      impact: Math.round(politics.protestIntensity * 100),
      unit: '% unrest',
      direction: politics.protestIntensity > 0.35 ? 'negative' : 'positive',
      detail: `Unemployment ${(economy.unemploymentRate * 100).toFixed(1)}%, inflation ${(economy.inflationRate * 100).toFixed(1)}%, AI power concentration ${Math.round(ai.powerConcentration * 100)}%.`,
    },
  ];

  const envDrivers: MetricDriver[] = [
    {
      factor: 'Forest & Biodiversity Integrity',
      impact: Math.round(environment.forestCoverFraction * 100),
      unit: '% forest',
      direction: environment.forestCoverFraction > 0.32 ? 'positive' : 'negative',
      detail: `Biodiversity index ${Math.round(environment.biodiversityIndex * 100)}%; soil fertility ${Math.round(environment.soilFertilityMean * 100)}%.`,
    },
    {
      factor: 'Air & Water Pollution',
      impact: Math.round((environment.airPollutionIndex + environment.waterPollutionIndex) * 0.5),
      unit: 'pol index',
      direction: environment.airPollutionIndex < 25 ? 'positive' : 'negative',
      detail: `Regulation strictness ${Math.round(state.policies.environmentalRegulation * 100)}%; recycling rate ${Math.round(environment.recyclingRate * 100)}%.`,
    },
    {
      factor: 'Carbon & Local Warming',
      impact: Number(environment.localWarmingC.toFixed(2)),
      unit: '°C anomaly',
      direction: environment.localWarmingC > 1.2 ? 'negative' : 'neutral',
      detail: `Annual emissions ${environment.annualCarbonEmissionsMt.toFixed(2)} Mt CO₂/yr; grid intensity ${Math.round(energy.carbonIntensity)} g/kWh.`,
    },
  ];

  const riskDrivers: MetricDriver[] = [
    {
      factor: 'Food & Water Deficit Risk',
      impact: Math.round(Math.max(resources.shortageRatio.food, resources.shortageRatio.freshWater) * 100),
      unit: '% gap',
      direction: Math.max(resources.shortageRatio.food, resources.shortageRatio.freshWater) > 0.08 ? 'negative' : 'positive',
      detail: `Food reserve ${resources.reservesDays.food.toFixed(0)}d, water reserve ${resources.reservesDays.freshWater.toFixed(0)}d.`,
    },
    {
      factor: 'Energy & Spare Parts Cliff Risk',
      impact: Math.round((energy.shortageRatio * 0.6 + (1 - Math.max(resources.importedEquipmentHealth, state.tech.filter((t) => t.unlocked).length / 10)) * 0.4) * 100),
      unit: '% stress',
      direction: energy.shortageRatio > 0.1 ? 'negative' : 'positive',
      detail: `Grid deficit ${Math.round(energy.shortageRatio * 100)}%, infra condition ${Math.round(energy.infrastructureCondition * 100)}%.`,
    },
    {
      factor: 'Ecological Overshoot Risk',
      impact: Math.round((1 - environment.overallHealth) * 100),
      unit: '% degraded',
      direction: environment.overallHealth < 0.5 ? 'negative' : 'positive',
      detail: `Soil fertility ${Math.round(environment.soilFertilityMean * 100)}%, freshwater availability ${Math.round(environment.freshwaterAvailability * 100)}%.`,
    },
    {
      factor: 'Institutional Collapse Risk',
      impact: Math.round(politics.internalConflictRisk * 100),
      unit: '% conflict',
      direction: politics.internalConflictRisk > 0.35 ? 'negative' : 'positive',
      detail: `Political stability ${Math.round(politics.politicalStability * 100)}%, trust ${Math.round(politics.publicTrust * 100)}%.`,
    },
  ];

  const energyDrivers: MetricDriver[] = (
    Object.entries(energy.sources) as [keyof typeof energy.sources, typeof energy.sources.solar][]
  )
    .filter(([, s]) => s.capacityMW > 0.5)
    .map(([k, s]) => ({
      factor: `${k.charAt(0).toUpperCase() + k.slice(1)} Fleet`,
      impact: Math.round(s.generationGWhQuarter),
      unit: 'GWh/qtr',
      direction: s.condition > 0.7 ? 'positive' : 'negative',
      detail: `${Math.round(s.capacityMW)} MW installed, CF ${(s.capacityFactor * 100).toFixed(0)}%, health ${Math.round(s.condition * 100)}%.`,
    }));

  const aiDrivers: MetricDriver[] = [
    {
      factor: 'Compute Infrastructure',
      impact: Math.round(ai.computeCapacityTFlops),
      unit: 'TFLOPS',
      direction: ai.importedComputeShare < 0.5 ? 'positive' : 'negative',
      detail: `${Math.round((1 - ai.importedComputeShare) * 100)}% domestic silicon; consumes ${ai.energyDemandGWh.toFixed(1)} GWh/qtr.`,
    },
    {
      factor: 'Productivity Multiplier',
      impact: Math.round((ai.productivityBoost - 1) * 100),
      unit: '% gain',
      direction: 'positive',
      detail: `Boosts science (${Math.round(ai.adoptionByDomain.science * 100)}%), manufacturing (${Math.round(ai.adoptionByDomain.manufacturing * 100)}%), healthcare (${Math.round(ai.adoptionByDomain.healthcare * 100)}%).`,
    },
    {
      factor: 'Concentration & Dependency Risk',
      impact: Math.round(Math.max(ai.powerConcentration, ai.infrastructureDependencyRisk) * 100),
      unit: '% exposure',
      direction: ai.powerConcentration > 0.55 || ai.infrastructureDependencyRisk > 0.6 ? 'negative' : 'neutral',
      detail: `Access inequality ${Math.round(ai.accessInequality * 100)}%, annual job displacement ${(ai.labourDisplacementRate * 100).toFixed(1)}%.`,
    },
  ];

  return {
    population: {
      metricId: 'population',
      title: 'Total Population & Growth Drivers',
      currentValueFormatted: `${fmtPop(demographics.totalPopulation)} (${demographics.populationGrowthRate >= 0 ? '+' : ''}${(demographics.populationGrowthRate * 100).toFixed(2)}%/yr)`,
      summary: 'Cohort-component demographic projection driven by age-specific fertility, healthcare, nutrition, housing, and pollution.',
      drivers: popDrivers,
      affectedSettlements: [...activeSettlements].sort((a, b) => b.population - a.population).slice(0, 4).map((s) => ({ name: s.name, value: fmtPop(s.population) })),
    },
    gdp: {
      metricId: 'gdp',
      title: 'GDP & Economic Productivity Drivers',
      currentValueFormatted: `${fmtMoney(economy.gdp)} ($${Math.round(economy.gdpPerCapita).toLocaleString()}/cap)`,
      summary: 'Input-output value added across 10 coupled sectors constrained by physical inputs, energy, machinery, and labour.',
      drivers: gdpDrivers,
      affectedSettlements: [...activeSettlements].sort((a, b) => b.industrialOutput - a.industrialOutput).slice(0, 4).map((s) => ({ name: s.name, value: `Idx ${s.industrialOutput.toFixed(0)}` })),
    },
    unemployment: {
      metricId: 'unemployment',
      title: 'Unemployment & Labour Market Breakdown',
      currentValueFormatted: `${(economy.unemploymentRate * 100).toFixed(1)}%`,
      summary: 'Structural, cyclical, and AI-automation unemployment across sectors and regions.',
      drivers: unemploymentDrivers,
      affectedSettlements: topUnemploymentSettlements,
    },
    inflation: {
      metricId: 'inflation',
      title: 'Inflation & Monetary Stability',
      currentValueFormatted: `${(economy.inflationRate * 100).toFixed(1)}%`,
      summary: 'Price level changes driven by physical supply bottlenecks, fiscal deficits, and currency confidence.',
      drivers: inflationDrivers,
    },
    lifeExpectancy: {
      metricId: 'lifeExpectancy',
      title: 'Life Expectancy & Public Health',
      currentValueFormatted: `${demographics.lifeExpectancy.toFixed(1)} yrs`,
      summary: 'Expected lifespan derived from medical supplies, clean water, nutrition, biotech, and environmental toxicity.',
      drivers: lifeExpDrivers,
      affectedSettlements: [...activeSettlements].sort((a, b) => a.localHealth - b.localHealth).slice(0, 4).map((s) => ({ name: s.name, value: `${Math.round(s.localHealth * 100)}% health` })),
    },
    stability: {
      metricId: 'stability',
      title: 'Political Stability & Governance',
      currentValueFormatted: `${Math.round(politics.politicalStability * 100)}%`,
      summary: `Current regime: ${politics.governance.replace(/_/g, ' ')} led by ${politics.leader.name} (${politics.leader.faction}).`,
      drivers: stabilityDrivers,
    },
    energy: {
      metricId: 'energy',
      title: 'Energy Generation & Grid Balance',
      currentValueFormatted: `${energy.totalGenerationGWh.toFixed(0)} / ${energy.totalDemandGWh.toFixed(0)} GWh/qtr`,
      summary: `Total installed capacity ${Math.round(energy.totalCapacityMW)} MW; storage ${energy.storedGWh.toFixed(0)}/${energy.storageCapacityGWh.toFixed(0)} GWh.`,
      drivers: energyDrivers,
    },
    environment: {
      metricId: 'environment',
      title: 'Environmental Health & Biosphere',
      currentValueFormatted: `${Math.round(environment.overallHealth * 100)}%`,
      summary: 'Coupled watershed, soil fertility, forest cover, biodiversity, air/water quality, and local climate dynamics.',
      drivers: envDrivers,
      affectedSettlements: [...activeSettlements].sort((a, b) => b.localPollution - a.localPollution).slice(0, 4).map((s) => ({ name: s.name, value: `AQI +${Math.round(s.localPollution)}` })),
    },
    ai: {
      metricId: 'ai',
      title: 'Artificial Intelligence & Compute',
      currentValueFormatted: `${Math.round(ai.adoptionOverall * 100)}% adoption`,
      summary: 'Physical compute infrastructure constrained by silicon supply chains and electricity consumption.',
      drivers: aiDrivers,
    },
    survivalRisk: {
      metricId: 'survivalRisk',
      title: 'Civilization Survival Risk Index',
      currentValueFormatted: `${state.survivalRisk.toFixed(1)}%`,
      summary: 'Composite systemic failure probability across food/water, energy/industry, ecology, and institutional stability.',
      drivers: riskDrivers,
    },
  };
}
