import type { ResourceFlowSummary, TechNode } from './types';

/**
 * 24-node Technology Dependency Tree covering all 17 scientific & industrial domains.
 * Notice: In 2050, colonists arrive with scientific textbooks and limited imported gear,
 * so Tier 1 foundational domestic capabilities start with partial progress (knowledge exists,
 * domestic industrial reproduction does not yet exist!).
 * Advanced technologies (e.g., semiconductor fabs, fusion) require real domestic supply chains,
 * STEM workforce, clean energy, precision machinery, and refined materials.
 */
export function createInitialTechTree(): TechNode[] {
  return [
    // TIER 1: Domestic Survival & Industrial Foundations
    {
      id: 'precision_agriculture',
      name: 'Precision Agriculture & Soil Science',
      domain: 'Agriculture',
      tier: 1,
      prerequisites: [],
      progress: 0.35,
      mastery: 0.35,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 35,
      minStemWorkers: 400,
      minEnergyGWh: 15,
      minMachinery: 30,
      minElectronics: 5,
      requiredMaterials: { freshWater: 5, iron: 5 },
      description: 'Domestic crop breeding, drip irrigation, crop rotation, and soil microbiome management.',
      scientificBasis: 'FAO precision agronomy yields +35–55% calories/hectare while reducing soil nitrogen runoff.',
      blockerReason: null,
    },
    {
      id: 'water_purification',
      name: 'Water Purification & Hydrology',
      domain: 'Water Purification',
      tier: 1,
      prerequisites: [],
      progress: 0.45,
      mastery: 0.45,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 30,
      minStemWorkers: 350,
      minEnergyGWh: 12,
      minMachinery: 25,
      minElectronics: 4,
      requiredMaterials: { limestone: 10, copper: 2 },
      description: 'Municipal filtration, membrane reverse-osmosis desalination, and watershed reservoir management.',
      scientificBasis: 'WHO water engineering standards; cuts waterborne mortality by >60% and buffers drought risk.',
      blockerReason: null,
    },
    {
      id: 'modern_sanitation',
      name: 'Sanitation & Epidemiology',
      domain: 'Sanitation',
      tier: 1,
      prerequisites: [],
      progress: 0.45,
      mastery: 0.45,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 32,
      minStemWorkers: 350,
      minEnergyGWh: 12,
      minMachinery: 25,
      minElectronics: 2,
      requiredMaterials: { constructionMaterials: 20, freshWater: 8 },
      description: 'Closed sewage networks, biological wastewater treatment, and urban epidemiological surveillance.',
      scientificBasis: 'Public health infrastructure prevents urban density mortality spikes above 50,000 residents.',
      blockerReason: null,
    },
    {
      id: 'metallurgy',
      name: 'Domestic Metallurgy & Steelmaking',
      domain: 'Metallurgy',
      tier: 1,
      prerequisites: [],
      progress: 0.3,
      mastery: 0.3,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 42,
      minStemWorkers: 500,
      minEnergyGWh: 25,
      minMachinery: 35,
      minElectronics: 3,
      requiredMaterials: { iron: 25, limestone: 15, fuels: 20 },
      description: 'Blast furnaces, electric arc steelmaking, copper smelting, and Bayer-Hall aluminium refining.',
      scientificBasis: 'Prerequisite for domestic heavy industry; enables local replacement of wearing 2050 steel structures.',
      blockerReason: null,
    },
    {
      id: 'electrical_engineering',
      name: 'Electrical Grid & Power Electronics',
      domain: 'Electrical Engineering',
      tier: 1,
      prerequisites: [],
      progress: 0.32,
      mastery: 0.32,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 45,
      minStemWorkers: 550,
      minEnergyGWh: 22,
      minMachinery: 35,
      minElectronics: 6,
      requiredMaterials: { copper: 12, aluminium: 8, iron: 15 },
      description: 'High-voltage AC/DC transformers, synchronous generators, inverters, and island-wide grid balancing.',
      scientificBasis: 'Enables utility-scale hydroelectric, wind, and solar deployment without relying on imported inverters.',
      blockerReason: null,
    },

    // TIER 2: Core Industrial Reproduction
    {
      id: 'industrial_chemistry',
      name: 'Industrial Chemistry & Haber-Bosch',
      domain: 'Industrial Chemistry',
      tier: 2,
      prerequisites: ['metallurgy', 'water_purification'],
      progress: 0.1,
      mastery: 0.1,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 58,
      minStemWorkers: 900,
      minEnergyGWh: 45,
      minMachinery: 60,
      minElectronics: 0,
      requiredMaterials: { fuels: 35, limestone: 20, freshWater: 15 },
      description: 'Ammonia/fertilizer synthesis, sulfuric acid, industrial polymers, solvents, and ultra-pure reagents.',
      scientificBasis: 'Haber-Bosch nitrogen fixation supports 3–4× agricultural carrying capacity; ultra-pure acids required for fabs.',
      blockerReason: null,
    },
    {
      id: 'mechanical_engineering',
      name: 'Mechanical Engineering & Machine Tools',
      domain: 'Mechanical Engineering',
      tier: 2,
      prerequisites: ['metallurgy', 'electrical_engineering'],
      progress: 0.15,
      mastery: 0.15,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 62,
      minStemWorkers: 1100,
      minEnergyGWh: 55,
      minMachinery: 75,
      minElectronics: 0,
      requiredMaterials: { iron: 40, copper: 12, aluminium: 10 },
      description: 'CNC lathes, precision bearings, turbines, heavy earthmovers, and self-reproducing toolmaking.',
      scientificBasis: 'Closes the "Spare Parts Cliff": allows domestic manufacturing of industrial machinery.',
      blockerReason: null,
    },
    {
      id: 'modern_medicine',
      name: 'Pharmaceuticals & Clinical Medicine',
      domain: 'Medicine',
      tier: 2,
      prerequisites: ['modern_sanitation', 'industrial_chemistry'],
      progress: 0.1,
      mastery: 0.1,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 70,
      minStemWorkers: 1300,
      minEnergyGWh: 45,
      minMachinery: 55,
      minElectronics: 2,
      requiredMaterials: { freshWater: 12, fuels: 15 },
      description: 'Domestic antibiotic fermentation, vaccine synthesis, surgical imaging, and chronic care.',
      scientificBasis: 'Raises baseline life expectancy past 80 years and sharply reduces epidemic mortality.',
      blockerReason: null,
    },
    {
      id: 'telecommunications',
      name: 'Telecommunications & Fiber Networks',
      domain: 'Telecommunications',
      tier: 2,
      prerequisites: ['electrical_engineering'],
      progress: 0.15,
      mastery: 0.15,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 55,
      minStemWorkers: 950,
      minEnergyGWh: 40,
      minMachinery: 50,
      minElectronics: 3,
      requiredMaterials: { silicon: 15, copper: 15, aluminium: 8 },
      description: 'Optical fiber backbones, cellular microwave relays, and island-wide telemetry.',
      scientificBasis: 'Accelerates inter-settlement trade coordination, remote education, and governance efficiency.',
      blockerReason: null,
    },
    {
      id: 'energy_storage',
      name: 'Grid-Scale Energy Storage',
      domain: 'Energy Storage',
      tier: 2,
      prerequisites: ['electrical_engineering', 'industrial_chemistry'],
      progress: 0.05,
      mastery: 0.05,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 72,
      minStemWorkers: 1400,
      minEnergyGWh: 65,
      minMachinery: 80,
      minElectronics: 2,
      requiredMaterials: { aluminium: 22, copper: 20, silicon: 15 },
      description: 'Pumped-hydro storage, sodium-ion/LFP grid batteries, and thermal salt storage.',
      scientificBasis: 'Mitigates solar/wind intermittency, enabling >65% renewable electricity penetration.',
      blockerReason: null,
    },
    {
      id: 'electrified_transit',
      name: 'High-Speed Electrified Transit',
      domain: 'Transportation',
      tier: 2,
      prerequisites: ['mechanical_engineering', 'electrical_engineering'],
      progress: 0.05,
      mastery: 0.05,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 70,
      minStemWorkers: 1300,
      minEnergyGWh: 80,
      minMachinery: 95,
      minElectronics: 2,
      requiredMaterials: { iron: 60, copper: 25, constructionMaterials: 80 },
      description: 'Electrified heavy freight rail, high-speed intercity corridors, and automated port cranes.',
      scientificBasis: 'Cuts internal logistics energy per tonne-km by 60% and expands viable metropolitan commute radius.',
      blockerReason: null,
    },

    // TIER 3: High-Precision Industry, Computing & Nuclear
    {
      id: 'domestic_computing',
      name: 'Domestic Computing & Microelectronics',
      domain: 'Computing',
      tier: 3,
      prerequisites: ['electrical_engineering', 'telecommunications', 'industrial_chemistry'],
      progress: 0.02,
      mastery: 0.02,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 76,
      minStemWorkers: 2000,
      minEnergyGWh: 105,
      minMachinery: 110,
      minElectronics: 1,
      requiredMaterials: { silicon: 35, copper: 25, aluminium: 20 },
      description: 'Mature-node logic/power chips (90–28nm), PCB manufacturing, and domestic server clusters.',
      scientificBasis: 'Prevents total digital collapse once imported 2050 silicon degrades past its 20–30 year MTBF.',
      blockerReason: null,
    },
    {
      id: 'semiconductor_fab',
      name: 'Precision Lithography & Semiconductor Fab',
      domain: 'Semiconductor Manufacturing',
      tier: 3,
      prerequisites: ['domestic_computing', 'mechanical_engineering', 'industrial_chemistry', 'water_purification'],
      progress: 0,
      mastery: 0,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 195,
      minStemWorkers: 6500,
      minEnergyGWh: 260,
      minMachinery: 260,
      minElectronics: 35,
      requiredMaterials: { silicon: 80, copper: 45, freshWater: 40, aluminium: 30 },
      description: 'Sub-10nm DUV/EUV lithography, cleanrooms, ultrapure water loops, and specialty photoresists.',
      scientificBasis: 'Requires complete precision optics, chemical purity, stable grid, and deep STEM specialization.',
      blockerReason: null,
    },
    {
      id: 'nuclear_fission',
      name: 'Modular Nuclear Fission Power',
      domain: 'Advanced Energy Systems',
      tier: 3,
      prerequisites: ['metallurgy', 'mechanical_engineering', 'industrial_chemistry', 'water_purification'],
      progress: 0,
      mastery: 0,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 155,
      minStemWorkers: 4200,
      minEnergyGWh: 160,
      minMachinery: 200,
      minElectronics: 28,
      requiredMaterials: { iron: 75, constructionMaterials: 100, copper: 30 },
      description: 'Gen-IV passive-safety modular reactors, fuel enrichment, and deep geologic waste containment.',
      scientificBasis: 'High-capacity-factor (>88%) low-carbon baseload power essential for energy-dense industry and AI.',
      blockerReason: null,
    },
    {
      id: 'circular_economy',
      name: 'Circular Economy & Urban Mining',
      domain: 'Materials & Ecology',
      tier: 3,
      prerequisites: ['industrial_chemistry', 'metallurgy', 'modern_sanitation'],
      progress: 0,
      mastery: 0,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 115,
      minStemWorkers: 2600,
      minEnergyGWh: 120,
      minMachinery: 140,
      minElectronics: 22,
      requiredMaterials: { aluminium: 20, copper: 15, iron: 30 },
      description: 'Closed-loop hydrometallurgical recovery of metals, e-waste recycling, and nutrient reclamation.',
      scientificBasis: 'Critical on a finite 10,000 km² island to prevent mineral exhaustion over a 200-year horizon.',
      blockerReason: null,
    },
    {
      id: 'industrial_robotics',
      name: 'Industrial Robotics & Automation',
      domain: 'Robotics',
      tier: 3,
      prerequisites: ['mechanical_engineering', 'domestic_computing'],
      progress: 0,
      mastery: 0,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 145,
      minStemWorkers: 3800,
      minEnergyGWh: 180,
      minMachinery: 190,
      minElectronics: 40,
      requiredMaterials: { aluminium: 40, copper: 35, silicon: 25, iron: 50 },
      description: 'Articulated factory manipulators, autonomous mining haulers, and automated agricultural harvesters.',
      scientificBasis: 'Raises industrial labour productivity +35–60% while displacing routine manual occupations.',
      blockerReason: null,
    },

    // TIER 4: Applied AI, Biotech, Advanced Materials
    {
      id: 'applied_ai',
      name: 'Domestic Applied AI Systems',
      domain: 'Artificial Intelligence',
      tier: 4,
      prerequisites: ['semiconductor_fab', 'telecommunications'],
      progress: 0,
      mastery: 0,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 220,
      minStemWorkers: 9500,
      minEnergyGWh: 380,
      minMachinery: 300,
      minElectronics: 75,
      requiredMaterials: { silicon: 95, copper: 55, aluminium: 45 },
      description: 'Large-scale domestic AI training clusters for scientific discovery, grid optimization, and diagnostics.',
      scientificBasis: 'Accelerates R&D throughput and healthcare accuracy, with substantial electricity and chip footprints.',
      blockerReason: null,
    },
    {
      id: 'biotechnology',
      name: 'Biotechnology & Synthetic Genomics',
      domain: 'Biotechnology',
      tier: 4,
      prerequisites: ['modern_medicine', 'precision_agriculture', 'domestic_computing'],
      progress: 0,
      mastery: 0,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 190,
      minStemWorkers: 7500,
      minEnergyGWh: 260,
      minMachinery: 220,
      minElectronics: 50,
      requiredMaterials: { freshWater: 30, fertilizer: 20 },
      description: 'Drought-resilient high-yield crops, precision gene therapies, and biomanufactured pharmaceuticals.',
      scientificBasis: 'Extends healthy lifespan past 90 years and protects food supply against climate volatility.',
      blockerReason: null,
    },
    {
      id: 'advanced_materials',
      name: 'Advanced Materials & Metamaterials',
      domain: 'Advanced Materials',
      tier: 4,
      prerequisites: ['metallurgy', 'industrial_chemistry', 'semiconductor_fab'],
      progress: 0,
      mastery: 0,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 210,
      minStemWorkers: 8500,
      minEnergyGWh: 340,
      minMachinery: 320,
      minElectronics: 60,
      requiredMaterials: { silicon: 70, aluminium: 65, copper: 40 },
      description: 'Carbon-fiber composites, high-temperature superconductors, and ultra-durable structural ceramics.',
      scientificBasis: 'Cuts machinery depreciation rates by 35% and enables high-density vertical architecture and fusion magnets.',
      blockerReason: null,
    },
    {
      id: 'ecosystem_engineering',
      name: 'Ecosystem Restoration & Carbon Capture',
      domain: 'Environmental Science',
      tier: 4,
      prerequisites: ['precision_agriculture', 'circular_economy', 'energy_storage'],
      progress: 0,
      mastery: 0,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 175,
      minStemWorkers: 6000,
      minEnergyGWh: 300,
      minMachinery: 240,
      minElectronics: 45,
      requiredMaterials: { freshWater: 35, limestone: 50 },
      description: 'Direct air capture, accelerated biochar soil restoration, and assisted biodiversity corridors.',
      scientificBasis: 'Reverses industrial ecological overshoot and stabilizes island watershed health at high population density.',
      blockerReason: null,
    },

    // TIER 5: Post-Contemporary Civilization Frontier (Surpassing 2050 Earth)
    {
      id: 'fusion_energy',
      name: 'Commercial Fusion & Advanced Energy',
      domain: 'Advanced Energy Systems',
      tier: 5,
      prerequisites: ['nuclear_fission', 'advanced_materials', 'applied_ai', 'energy_storage'],
      progress: 0,
      mastery: 0,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 360,
      minStemWorkers: 22000,
      minEnergyGWh: 750,
      minMachinery: 650,
      minElectronics: 140,
      requiredMaterials: { copper: 90, aluminium: 80, silicon: 80, iron: 120 },
      description: 'Compact high-field superconducting tokamak/stellarator reactors providing abundant clean baseload energy.',
      scientificBasis: 'Removes thermodynamic ceiling on desalination, vertical farming, recycling, and compute scaling.',
      blockerReason: null,
    },
    {
      id: 'autonomous_ai_science',
      name: 'Autonomous Scientific & Civic AI',
      domain: 'Artificial Intelligence',
      tier: 5,
      prerequisites: ['applied_ai', 'industrial_robotics'],
      progress: 0,
      mastery: 0,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 340,
      minStemWorkers: 20000,
      minEnergyGWh: 700,
      minMachinery: 500,
      minElectronics: 180,
      requiredMaterials: { silicon: 140, copper: 80, aluminium: 60 },
      description: 'Self-improving automated laboratories, autonomous logistics networks, and AI-assisted civic planning.',
      scientificBasis: 'Enormous productivity & discovery potential paired with acute governance and power-concentration risks.',
      blockerReason: null,
    },
    {
      id: 'arcology_urbanism',
      name: 'Arcology & Vertical Biosphere Cities',
      domain: 'Urban Engineering',
      tier: 5,
      prerequisites: ['advanced_materials', 'electrified_transit', 'biotechnology', 'ecosystem_engineering'],
      progress: 0,
      mastery: 0,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 310,
      minStemWorkers: 18000,
      minEnergyGWh: 650,
      minMachinery: 600,
      minElectronics: 120,
      requiredMaterials: { constructionMaterials: 260, aluminium: 90, silicon: 70 },
      description: 'Integrated high-density vertical habitats with closed-loop hydroponics, greywater, and zero sprawl.',
      scientificBasis: 'Allows 10,000,000+ residents on 10,000 km² (1,000 people/km²) while preserving >45% wild forest.',
      blockerReason: null,
    },
    {
      id: 'quantum_photonics',
      name: 'Quantum & Photonic Computing',
      domain: 'Computing',
      tier: 5,
      prerequisites: ['semiconductor_fab', 'advanced_materials', 'applied_ai'],
      progress: 0,
      mastery: 0,
      unlocked: false,
      unlockedYear: null,
      regressed: false,
      researchCost: 350,
      minStemWorkers: 24000,
      minEnergyGWh: 720,
      minMachinery: 550,
      minElectronics: 170,
      requiredMaterials: { silicon: 130, copper: 75, aluminium: 70 },
      description: 'Ultra-low-energy photonic interconnects and fault-tolerant quantum molecular simulation.',
      scientificBasis: 'Cuts AI energy intensity by 55% and accelerates breakthroughs in medicine and materials science.',
      blockerReason: null,
    },
  ];
}

export function getTech(nodes: TechNode[], id: string): TechNode | undefined {
  return nodes.find((t) => t.id === id);
}

export function techLevel(nodes: TechNode[], id: string): number {
  const n = nodes.find((t) => t.id === id);
  if (!n) return 0;
  return n.unlocked ? n.mastery : n.progress * 0.25;
}

export function isTechUnlocked(nodes: TechNode[], id: string): boolean {
  const n = nodes.find((t) => t.id === id);
  return Boolean(n && n.unlocked && n.mastery >= 0.45);
}

export function evaluateTechBlockers(
  node: TechNode,
  allNodes: TechNode[],
  stemWorkers: number,
  energyGWhQuarter: number,
  resources: ResourceFlowSummary
): { canAdvance: boolean; efficiency: number; blocker: string | null } {
  for (const preId of node.prerequisites) {
    const pre = allNodes.find((t) => t.id === preId);
    if (!pre || !pre.unlocked || pre.mastery < 0.55) {
      return {
        canAdvance: false,
        efficiency: 0,
        blocker: `Requires ${pre ? pre.name : preId}`,
      };
    }
  }

  const blockers: string[] = [];
  let eff = 1.0;

  if (stemWorkers < node.minStemWorkers) {
    const ratio = stemWorkers / Math.max(1, node.minStemWorkers);
    if (ratio < 0.35) {
      return {
        canAdvance: false,
        efficiency: 0,
        blocker: `Needs ${node.minStemWorkers.toLocaleString()} STEM workers (have ${Math.round(stemWorkers).toLocaleString()})`,
      };
    }
    eff *= ratio;
    blockers.push(`Low STEM workforce (${Math.round(ratio * 100)}%)`);
  }

  if (energyGWhQuarter < node.minEnergyGWh) {
    const ratio = energyGWhQuarter / Math.max(1, node.minEnergyGWh);
    if (ratio < 0.35) {
      return {
        canAdvance: false,
        efficiency: 0,
        blocker: `Needs ${node.minEnergyGWh} GWh/qtr energy capacity`,
      };
    }
    eff *= ratio;
    blockers.push(`Energy constrained (${Math.round(ratio * 100)}%)`);
  }

  const effectiveMachinery =
    resources.inventory.industrialMachinery +
    resources.production.industrialMachinery * 2 +
    resources.importedEquipmentHealth * 60;
  if (effectiveMachinery < node.minMachinery * 0.4) {
    return {
      canAdvance: false,
      efficiency: 0,
      blocker: `Needs industrial machinery base (${node.minMachinery} units)`,
    };
  } else if (effectiveMachinery < node.minMachinery) {
    eff *= effectiveMachinery / node.minMachinery;
    blockers.push('Limited industrial machinery');
  }

  const effectiveElec =
    resources.inventory.electronicComponents +
    resources.production.electronicComponents * 2 +
    resources.importedChipsRemaining * 0.5;
  if (node.minElectronics > 0 && effectiveElec < node.minElectronics * 0.3) {
    return {
      canAdvance: false,
      efficiency: 0,
      blocker: `Needs electronic components (${node.minElectronics}k units)`,
    };
  }

  for (const [key, req] of Object.entries(node.requiredMaterials)) {
    const rk = key as keyof typeof resources.inventory;
    const supply =
      (resources.inventory[rk] ?? 0) +
      (resources.production[rk] ?? 0) * 2 +
      (resources.recycled[rk] ?? 0) * 2;
    if (req && supply < req * 0.25) {
      return {
        canAdvance: false,
        efficiency: 0,
        blocker: `Insufficient ${key} supply chain`,
      };
    }
    if (req && supply < req) {
      eff *= 0.5 + 0.5 * (supply / req);
    }
  }

  return {
    canAdvance: true,
    efficiency: Math.max(0.1, Math.min(1.0, eff)),
    blocker: blockers.length > 0 ? blockers.join('; ') : null,
  };
}
