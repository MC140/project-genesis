# PROJECT GENESIS — A Living Civilization (2050–2250)

An interactive, coupled-systems civilization simulator built from scratch in TypeScript, React, HTML5 Canvas, and Web Workers.

In 2050, 100,000 humans are relocated to an uninhabited 10,000 km² Earth-like island with contemporary scientific archives, limited industrial machinery, finite fuels, and aging computing hardware—then permanently isolated from the outside world. Watch civilization organically emerge, industrialize, innovate, stagnate, regress, or collapse over 200 simulated years (2050–2250).

## Key Features

- **Procedurally Generated 10,000 km² Living World**: Tectonic mountain spines, exact Priority-Flood D8 rivers & lakes, orographic climate zones, natural harbours, floodplains, dynamic forest cover & farmland expansion, and geologically placed mineral deposits.
- **Hillshaded Interactive Cartographic Map**: Smooth zoom/pan, 9 geographic data overlays (`Living World`, `Population`, `Economy`, `Agriculture`, `Minerals`, `Pollution`, `Energy`, `Elevation`, `Climate & Flood`), animated trade routes upgrading from dirt roads → paved highways → electric rail, selectable facilities, and a procedural **Detailed City View**.
- **Coupled Scientific Engine (Web Worker)**:
  - **15 Physically Conserved Resources** with non-negative inventories, finite mineral depletion, Leontief input-output bottlenecks, circular recycling, and the 2050 Spare Parts / Silicon Cliff.
  - **10-Sector Input-Output Economy**: GDP, inflation, unemployment (with AI displacement breakdown), Gini inequality, sovereign debt, business churn, and recessions.
  - **Cohort Demographics & 60 Representative Agents**: 18 five-year age cohorts, exact ASFR fertility, Gompertz-Makeham mortality, education pipeline, and bounded-rationality psychology.
  - **24-Node Technology Dependency Tree & AI Observatory**: Real STEM, energy, machinery, and material prerequisites plus technological regression; physical compute TFLOPS and electricity footprint.
  - **Governance & Emergent Events**: 5 governance regimes, elections, corruption, protests, revolutions, and a deterministic **Civilization Historian** chronicle.
- **Observer & Intervention Modes**: Watch autonomously or intervene across 11 policy levers and 6 hypothetical shocks.
- **Checkpoints, Branching Futures & Scenario Laboratory**: Rewind and fork alternate timelines, run side-by-side 200-year comparative experiments, execute 12-run Tornado Sensitivity Analysis, and export CSV/JSON datasets.

## Running Locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`).

## Running Automated Tests & Production Build

```bash
npm test
npm run build
```

See [docs/SCIENTIFIC_MODEL.md](docs/SCIENTIFIC_MODEL.md) for governing equations, physical units, 20-seed calibration results, performance benchmarks, and adversarial scientific review.
