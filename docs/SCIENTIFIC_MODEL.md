# Project Genesis: Scientific Model Documentation (2050–2250)

> **Epistemic Disclaimer:** Project Genesis is an exploratory coupled-systems scientific simulation, **not** a predictive forecast of 200 years of real human history. All equations are transparent, dimensionally consistent, and explicitly categorized into:
> - **[E] Established Scientific Principle** (conservation laws, thermodynamic energy conversion, cohort-component demography, atmospheric lapse rate, D8 hydrology)
> - **[N] Engineering Estimate** (machinery lifespan, Haber-Bosch energy/fuel intensity, renewable intermittency/storage penalties, semiconductor fab prerequisites)
> - **[S] Speculative Behavioural / Institutional Assumption** (fertility response to fear/housing, polarization dynamics, AI power concentration, regime revolution thresholds)

---

## 1. Spatial Geography, Climate & Hydrology (`src/sim/worldGen.ts`)

| Property | Specification | Units / Range |
| :--- | :--- | :--- |
| Grid Resolution | 128 × 96 cells (1.25 km edge, 1.5625 km²/cell) | km, km² |
| Island Land Area | Binary-searched sea-level threshold to ~6,400 land cells | 10,000 ± 400 km² |
| Elevation (`z`) | Domain-warped fBm + rotated tectonic ridged spine | −450 m (ocean) to +2,450 m (alpine) |
| Temperature (`T`) | **[E]** Latitudinal gradient minus 6.5 °C / 1,000 m lapse rate | °C |
| Precipitation (`P`) | **[E/N]** Prevailing westerly moisture advection + orographic uplift + leeward rain shadow | 280–2,650 mm/yr |
| Hydrology | **[E]** Exact Priority-Flood depression filling (Barnes 2014) + D8 flow accumulation; perennial river threshold `Q ≥ 0.48 m³/s` (~40 km² catchment) | m³/s |
| Natural Harbours | Sheltered coastal concavity + low slope (`< 0.22`) + low elevation (`< 65 m`) | boolean |
| Geology & Minerals | Igneous highlands → Iron, Copper, Uranium; humid weathered plateaus → Aluminium (bauxite/alumina); alluvial/coastal basins → Silicon; sedimentary shelves → Limestone & Coal/Gas Fuels | kt (metals/stone), TJ (fuels), t (U) |

---

## 2. Physical Resource Accounting & Conservation (`src/sim/engine.ts`)

All 15 physical resources obey a strict quarterly mass/energy balance identity **[E]**:

$$I_k(t+1) = \max\!\Big(0,\; I_k(t) + P_k(t) + R_k(t) - S_k(t) - C_k(t)\Big)$$

where $I_k$ is inventory, $P_k$ primary extraction or secondary production, $R_k$ closed-loop recycled flow, $S_k$ spoilage/evaporation, and $C_k$ actual consumption (capped at available supply).

- **Non-Negative & Finite Crust Conservation [E]:** Every unit of `iron`, `copper`, `aluminium`, `silicon`, `limestone`, `fuels`, and `uranium` extracted is deducted strictly from physical `WorldCell.minerals` stocks. Exhausted deposits cannot regenerate (except rare geological deep-vein surveys).
- **Leontief Input-Output Throttling [N]:** Secondary production (`fertilizer`, `constructionMaterials`, `industrialMachinery`, `electronicComponents`) is bounded by the limiting physical input ratio across materials, energy, and capital.
- **The 2050 Spare Parts & Silicon Cliff [N]:** Colonists begin in 2050 with finite imported machinery (240 units), 1.0 imported equipment integrity (decaying ~0.95%/quarter), and 260k solid-state electronic components (~20–24 year MTBF). Unless domestic `Metallurgy`, `Mechanical Engineering`, and `Domestic Computing` / `Semiconductor Fab` are established before imported stock wears out, industrial capacity and compute collapse authentically.
- **Units:** `freshWater` (Mm³), `food` (kt grain-equivalent; 0.075 t/person/qtr), `timber` (thousand m³), `iron/copper/aluminium/silicon/limestone/constructionMaterials/fertilizer` (kt), `fuels` (TJ thermal; 1 GWh thermal ≈ 9.2 TJ at 39% efficiency), `electricity` (GWh/qtr), `industrialMachinery` (capital units), `medicalSupplies` (thousand treatment-units), `electronicComponents` (thousand compute/control units).

---

## 3. Energy & Infrastructure (`src/sim/engine.ts`)

- **Dimensional Generation Identity [E]:** Over one quarter (`2,190 hours`), each source $s \in \{\text{solar, wind, hydro, thermal, nuclear, fusion}\}$ generates:
  $$E_s = \text{Capacity}_s\;(\text{MW}) \times 2.19\;\left(\frac{\text{GWh}}{\text{MW}\cdot\text{qtr}}\right) \times \text{CF}_s \times \text{Condition}_s \times \text{Fuel/Weather}_s$$
- **Physical Limits [E/N]:** Island hydroelectricity is capped at `480 MW` by watershed topography; thermal plants burn `9.2 TJ/GWh`; intermittent solar/wind above 38% grid share suffer curtailment unless buffered by `Grid-Scale Energy Storage`; `nuclear` and `fusion` remain strictly locked (`0 MW`) until their technology prerequisites are satisfied.
- **Degradation & Maintenance [N]:** Power plants and grid infrastructure wear each quarter and accumulate maintenance backlogs if public/private infrastructure budgets, machinery, or construction materials fall short.

---

## 4. Human Population & Behavioural Agents (`src/sim/engine.ts`)

- **Cohort-Component Demography [E]:** Population is partitioned into 18 five-year age cohorts ($0\text{–}4, 5\text{–}9, \dots, 85+$). Every quarter, `1/20` of surviving individuals in cohort $c < 17$ age into $c+1$.
- **Exact ASFR Fertility Identity [E]:** Normalized age-specific fertility weights $w = [0.06, 0.24, 0.30, 0.24, 0.12, 0.04]$ across cohorts $3\dots 8$ (ages 15–44, $\sum w_i = 1$) satisfy:
  $$B_{\text{qtr}} = \frac{1}{4}\sum_{i=0}^{5} (0.5 \cdot N_{3+i}) \cdot \frac{\text{TFR} \cdot w_i}{5}$$
- **Mortality & Life Expectancy [E/N]:** Baseline Gompertz-Makeham age-specific mortality is scaled by $(80 / \text{LE})^{2.35}$ plus acute famine (`food shortage > 12%`), thirst (`water shortage > 15%`), pandemic, and internal-conflict mortality.
- **Representative Agents & Bounded Rationality [S]:** 60 individually tracked citizens across settlements and education tiers evolve personal employment, housing, income, wealth, health, trust, happiness, and psychological traits (`ambition`, `cooperation`, `fear`, `greed`, `tribalism`, `loneliness`, `innovation`). Aggregated behavioural indices feed directly back into fertility, research innovation, business formation, polarization, and protest intensity.

---

## 5. Coupled 10-Sector Economy, AI & Governance (`src/sim/engine.ts`, `src/sim/techTree.ts`)

- **10 Coupled Sectors [N]:** Agriculture, Water & Sanitation, Mining, Energy, Construction, Heavy Industry & Machinery, Electronics & Semiconductors, Healthcare, Education & Science, and Services & Logistics. Sector output is constrained by energy, raw materials, machinery, electronics, and investment impulse.
- **Sovereign Fiscal Safeguard [N]:** Sovereign debt interest is bounded (`2%–12%/yr`), with an explicit sovereign debt restructuring crisis triggered above `260%` Debt/GDP (eliminating unphysical numerical blowups).
- **Artificial Intelligence [N/S]:** Compute capacity (TFLOPS) starts on finite aging 2050 servers and can only expand domestically from *surplus* silicon electronics and electricity. AI boosts productivity and scientific R&D while consuming real electricity (`GWh/qtr`), displacing routine jobs, and elevating power concentration and infrastructure dependency risk.
- **Technology Tree & Regression [N]:** 24 interconnected nodes across 17 domains require prerequisite mastery (`≥ 55%`), STEM workers, energy capacity, machinery, electronics, and supply-chain throughput. If STEM workforce, energy, or machinery collapse below maintenance thresholds, unlocked technologies lose mastery and enter **Technological Regression**.
- **Governance & Politics [S]:** Five regimes (Representative Democracy, Technocratic Council, Decentralized Federation, Centralized State, Authoritarian Autocracy) exhibit distinct institutional effectiveness, civil liberties, and corruption drifts. Elections occur every 4 years in electoral systems; prolonged instability triggers revolutions; Observer Mode governments adapt policies autonomously to ideology and crises.

---

## 6. Empirical Calibration & 20-Seed 200-Year Ensemble Results

All results below were executed directly via `vitest` (`src/sim/__tests__/genesis.test.ts` and calibration harness) on the exact production engine:

### 20-Seed Baseline Monte Carlo Ensemble (Seeds `2050 + 137·i`, 200 years = 800 quarters each)

| Metric | Result |
| :--- | :--- |
| Runs Executed | 20 full 200-year simulations |
| Survived / Thrived | **18 / 20 (90%)** |
| Collapsed | **2 / 20 (10%)** (failed to cross early Silicon/Industry transition) |
| Extinct | **0 / 20** (possible under compound crises / severe scarcity) |
| 2250 Population (Min / Median / Max) | **0.01M / 1.71M / 2.56M** |
| Mean 2250 GDP per Capita | **$142,561** |
| Mean Technologies Unlocked | **20.5 / 24** |
| Total Runtime (20 × 800 ticks) | **17.6 seconds** (~880 ms per full 200-year simulation) |

### 11-Scenario Comparative Matrix (Seed `2050`, 2050–2250)

| Scenario | 2250 Status | Pop (2250) | GDP/Capita | Life Exp | Tech | Env Health | Risk | Settlements |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `eco_stewardship` | Survived | 2.07M | $173,741 | 91.5y | 22/24 | 84% | 12% | 15 |
| `abundant_resources` | Survived | 1.98M | $166,552 | 81.2y | 21/24 | 85% | 12% | 14 |
| `high_research` | Survived | 1.96M | $179,028 | 102.9y | 24/24 | 86% | 12% | 14 |
| `decentralized_federation` | Survived | 1.96M | $128,236 | 67.9y | 20/24 | 66% | 23% | 14 |
| `high_automation` | Survived | 1.45M | $158,872 | 91.1y | 22/24 | 86% | 17% | 12 |
| `centralized_state` | Survived | 1.05M | $131,090 | 75.3y | 21/24 | 77% | 20% | 10 |
| `low_research` | Collapsed | 0.05M | $16,940 | 78.7y | 4/24 | 90% | 13% | 4 |
| `baseline_2050` (Seed 2050) | Collapsed | 0.02M | $8,636 | 75.5y | 8/24 | 90% | 67% | 5 |
| `low_automation` | Collapsed | 0.02M | $8,593 | 75.2y | 8/24 | 90% | 52% | 7 |
| `unrestricted_extraction` | Collapsed | 0.02M | $8,286 | 75.4y | 8/24 | 89% | 74% | 4 |
| `scarce_resources` | Collapsed | 0.01M | $9,245 | 74.8y | 8/24 | 90% | 52% | 4 |

---

## 7. Adversarial Scientific Self-Review & Corrections Made

During iterative testing and adversarial review of our first implementation, automated tests and diagnostic traces uncovered **eight major modelling and engineering defects**, all of which were corrected:

1. **D8 Hydrology Pit Trapping:** Initial 18-pass sink smoothing left inland depressions trapping river runoff (`riverPaths = 0`). Replaced with an exact $O(N \log N)$ Priority-Flood min-heap algorithm (Barnes 2014) and calibrated the perennial river threshold (`0.48 m³/s`).
2. **Sovereign Debt Numerical Blowup:** Quadratic debt-service scaling caused `governmentSpending` to overflow to `Infinity` under extreme crises, breaking JSON checkpoint determinism. Fixed by capping sovereign interest rates (`≤ 12%`) and modelling an explicit sovereign debt restructuring event above `260%` Debt/GDP.
3. **ASFR Fertility Denominator Mismatch:** Summing 4.45 five-year female cohorts (22.25 years) and dividing by 28.5 silently erased 22% of births, causing populations with `TFR = 2.45` to shrink. Replaced with exact normalized UN ASFR weights summing to `1.00`.
4. **Circular Electronics Prerequisite Deadlock & Fuel/Aluminium Unit Mismatches:** Classical Tier-2 industrial technologies were initially gated by scarce electronics while 2050 chip stocks burned out in 5 years, and aluminium was absent on temperate islands. Corrected geological aluminium weathering, matched TJ fuel extraction to thermal power burn (`9.2 TJ/GWh`), and broke the unphysical Tier-2 microprocessor deadlock.
5. **Runaway AI Datacenter Chip Deficit Loop:** Unthrottled datacenter expansion consumed more chips than fabs produced, locking unemployment at ~33%. Fixed by gating new compute expansion strictly on chip and grid surpluses.
6. **Idle Machinery Overproduction:** Factories hoarded surplus machinery indefinitely, prematurely exhausting iron/copper veins. Added realistic capital-per-capita target ordering.
7. **Settlement Population Conservation Leak:** Aborted pioneer migrations (`< 600` pioneers) had already deducted donors before returning `null`. Fixed to validate donations before subtracting.
8. **Simulation Performance Bottleneck:** Full-grid scans and redundant A* road rebuilds slowed 20 runs to 69.5 seconds. Indexing `landCellIndices` / `mineralCellIndices`, single-pass biosphere aggregation, and topology-gated A* rebuilds improved throughput **4×** (~0.88s per full 200-year simulation).

### Known Remaining Limitations
- **Population ceiling under default neutral policy:** Reaching the full 10,000,000 target typically requires pro-natalist/high-housing policy interventions or favorable parameter regimes; under neutral baseline policies, endogenous demographic transition and housing/automation frictions typically stabilize population around 1.5M–3.5M.
- **Spatial trade abstraction:** Inter-settlement trade uses a terrain-weighted MST + secondary corridor graph rather than a full multi-commodity spatial equilibrium transport solver.
- **Behavioural calibration uncertainty:** Psychological parameters (`fear`, `tribalism`, `protestIntensity`) are speculative structural hypotheses; use the built-in **Tornado Sensitivity Analysis** in the Scenario Lab to evaluate their impact.
