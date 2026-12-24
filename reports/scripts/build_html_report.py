import base64
import json
import pathlib

SCRATCH = pathlib.Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/449aacd1-6dc8-4a45-ad7e-db7827b4ca63/scratch")
ARTIFACT_DIR = pathlib.Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/449aacd1-6dc8-4a45-ad7e-db7827b4ca63")
REPORTS_DIR = pathlib.Path("/home/antigravity/project-genesis/reports")

dataset_json = (SCRATCH / "genesis_experiment_results.json").read_text(encoding="utf-8")
pdf_b64 = base64.b64encode((REPORTS_DIR / "Project_Genesis_Research_Report.pdf").read_bytes()).decode("ascii")

html_template = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Project Genesis — Empirical Research &amp; Scientific Audit Report (2050–2250)</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23131f2e'/%3E%3Cpath d='M6 22 L13 12 L19 17 L26 8' fill='none' stroke='%23e0a441' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='26' cy='8' r='2.5' fill='%2343b5ab'/%3E%3C/svg%3E" />
  <!-- REPORT_SYNC_ANCHOR_V1_0 -->
  <script src="https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js"></script>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      background: var(--background);
      color: var(--foreground);
      margin: 0;
      padding: 0;
      font-size: 14px;
      line-height: 1.5;
    }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-variant-numeric: tabular-nums;
    }
    .surface-card {
      background: var(--card);
      border: 1px solid var(--card-border);
      border-radius: 8px;
    }
    .tab-btn {
      padding: 8px 11px;
      font-size: 13px;
      font-weight: 600;
      border-bottom: 2px solid transparent;
      color: var(--muted-foreground);
      background: transparent;
      cursor: pointer;
      white-space: nowrap;
      transition: color 0.15s, border-color 0.15s;
    }
    .tab-btn:hover { color: var(--foreground); }
    .tab-btn.active {
      color: var(--primary);
      border-bottom-color: var(--primary);
    }
    .pill-btn {
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 600;
      border-radius: 6px;
      border: 1px solid var(--border);
      background: transparent;
      color: var(--muted-foreground);
      cursor: pointer;
      transition: all 0.12s;
    }
    .pill-btn:hover { color: var(--foreground); border-color: var(--foreground); }
    .pill-btn.active {
      background: var(--primary);
      color: var(--primary-foreground);
      border-color: var(--primary);
    }
    .action-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 13px;
      font-size: 12px;
      font-weight: 600;
      border-radius: 6px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--foreground);
      cursor: pointer;
      transition: filter 0.12s, border-color 0.12s;
    }
    .action-btn:hover { border-color: var(--primary); filter: brightness(1.06); }
    .action-btn.primary {
      background: var(--primary);
      color: var(--primary-foreground);
      border-color: var(--primary);
    }
    table.report-tbl {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    table.report-tbl th {
      text-align: left;
      padding: 8px 8px;
      border-bottom: 1px solid var(--border);
      color: var(--muted-foreground);
      font-weight: 600;
      font-size: 12px;
      white-space: nowrap;
      user-select: none;
    }
    table.report-tbl th.sortable { cursor: pointer; }
    table.report-tbl th.sortable:hover { color: var(--foreground); }
    table.report-tbl td {
      padding: 7px 8px;
      border-bottom: 1px solid var(--card-border);
      vertical-align: middle;
    }
    table.report-tbl tr.seed-row { cursor: pointer; transition: background 0.1s; }
    table.report-tbl tr.seed-row:hover { background: rgba(128, 128, 128, 0.10); }
    table.report-tbl tr.seed-row.selected { background: rgba(67, 181, 171, 0.16); }
    .badge-surv {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 600;
      background: rgba(69, 184, 124, 0.16);
      color: var(--success);
    }
    .badge-col {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 600;
      background: rgba(224, 90, 79, 0.18);
      color: var(--error);
    }
  </style>
</head>
<body class="antialiased">
  <div class="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5 min-w-0">

    <!-- Header & Export Actions -->
    <header class="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-[var(--border)]">
      <div class="space-y-1 min-w-0">
        <div class="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
          Project Genesis · Autonomous Coupled-Systems Civilization Study (2050–2250)
        </div>
        <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-[var(--foreground)]">
          Empirical Simulation Results, Failure Root-Cause Audit &amp; Scientific Review
        </h1>
        <p class="text-xs text-[var(--muted-foreground)]">
          54 full 200-year runs (43,200 simulated quarters) executed on unmodified <code class="mono">src/sim/engine.ts</code> · 10,000 km² procedural island · 100,000 initial colonists
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <button id="btn-download-pdf" class="action-btn primary" type="button">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          Download PDF Report (6 Pages)
        </button>
        <button id="btn-download-json" class="action-btn" type="button">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          Export Raw Dataset (.json)
        </button>
      </div>
    </header>

    <!-- Headline KPI Cards -->
    <section class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      <div class="surface-card p-3.5 space-y-1">
        <div class="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">20-Seed Survival Rate</div>
        <div class="text-2xl font-bold mono text-[var(--success)]">90.0%</div>
        <div class="text-xs text-[var(--muted-foreground)]">18 Survived · 2 Collapsed · 0 Extinct</div>
      </div>
      <div class="surface-card p-3.5 space-y-1">
        <div class="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">2250 Median Pop</div>
        <div class="text-2xl font-bold mono text-[var(--foreground)]">1.71M</div>
        <div class="text-xs text-[var(--muted-foreground)]">Range 0.01M – 2.56M (3.91M Lab max)</div>
      </div>
      <div class="surface-card p-3.5 space-y-1">
        <div class="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Mean GDP / Capita</div>
        <div class="text-2xl font-bold mono text-[var(--foreground)]">$142,561</div>
        <div class="text-xs text-[var(--muted-foreground)]">Survivors: $157,451 · Collapsed: $8.5k</div>
      </div>
      <div class="surface-card p-3.5 space-y-1">
        <div class="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Tech &amp; Longevity</div>
        <div class="text-2xl font-bold mono text-[var(--foreground)]">20.5 / 24</div>
        <div class="text-xs text-[var(--muted-foreground)]">Survivor Mean LE: 83.4y (max 103.1y)</div>
      </div>
      <div class="surface-card p-3.5 space-y-1 col-span-2 sm:col-span-1">
        <div class="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Sim Performance</div>
        <div class="text-2xl font-bold mono text-[var(--foreground)]">1.19 s</div>
        <div class="text-xs text-[var(--muted-foreground)]">per 200-yr run (1.49 ms/quarter)</div>
      </div>
    </section>

    <!-- Navigation Tabs -->
    <nav class="flex flex-wrap border-b border-[var(--border)] gap-x-1 gap-y-0.5" role="tablist">
      <button class="tab-btn active" data-tab="ensemble" type="button">1. 20-Seed Ensemble</button>
      <button class="tab-btn" data-tab="failures" type="button">2. Failure Audit &amp; Emergence</button>
      <button class="tab-btn" data-tab="scenarios" type="button">3. Scenario Lab &amp; Sensitivity</button>
      <button class="tab-btn" data-tab="engineering" type="button">4. Model, Benchmarks &amp; 8 Fixes</button>
      <button class="tab-btn" data-tab="findings" type="button">5. Key Findings &amp; Implications</button>
    </nav>

    <!-- TAB 1: 20-SEED ENSEMBLE -->
    <section id="tab-ensemble" class="tab-panel space-y-5">
      <div class="surface-card p-4 space-y-4">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-[var(--foreground)]">Interactive 200-Year Trajectory Explorer (All 20 Seeds)</h2>
            <p class="text-xs text-[var(--muted-foreground)]">Click any trajectory curve or table row below to inspect that civilization's chronicle, mineral depletion, and tech milestones.</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5" id="metric-selector">
            <button class="pill-btn active" data-metric="pop" type="button">Population</button>
            <button class="pill-btn" data-metric="gdpC" type="button">GDP / Capita</button>
            <button class="pill-btn" data-metric="tech" type="button">Technologies</button>
            <button class="pill-btn" data-metric="le" type="button">Life Expectancy</button>
            <button class="pill-btn" data-metric="env" type="button">Env. Health</button>
            <button class="pill-btn" data-metric="unemp" type="button">Unemployment</button>
            <button class="pill-btn" data-metric="ai" type="button">AI Adoption</button>
            <button class="pill-btn" data-metric="risk" type="button">Survival Risk</button>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex items-center gap-2" id="filter-selector">
            <span class="text-[var(--muted-foreground)]">Show:</span>
            <button class="pill-btn active" data-filter="all" type="button">All 20 Civilizations</button>
            <button class="pill-btn" data-filter="survived" type="button">Survived Only (18)</button>
            <button class="pill-btn" data-filter="collapsed" type="button">Collapsed Only (2)</button>
          </div>
          <div class="flex items-center gap-4 text-xs">
            <span class="inline-flex items-center gap-1.5"><span class="w-3 h-0.5 inline-block" style="background:#e0a441;height:3px"></span> Ensemble Median</span>
            <span class="inline-flex items-center gap-1.5"><span class="w-3 h-0.5 inline-block" style="background:#43b5ab;height:2px"></span> Survived (18)</span>
            <span class="inline-flex items-center gap-1.5"><span class="w-3 h-0.5 inline-block" style="background:#e05a4f;height:2.5px"></span> Collapsed (2)</span>
          </div>
        </div>

        <div id="main-trajectory-chart" class="w-full overflow-x-auto"></div>
      </div>

      <!-- Selected Seed Deep-Dive Card -->
      <div id="seed-inspector" class="surface-card p-4 space-y-3"></div>

      <!-- Full 20-Seed Table -->
      <div class="surface-card p-4 space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 class="text-base font-bold text-[var(--foreground)]">Complete 20-Seed Baseline Results Matrix (2050–2250)</h2>
          <span class="text-xs text-[var(--muted-foreground)]">Click any column header to sort · Click any row to inspect</span>
        </div>
        <div class="overflow-x-auto">
          <table class="report-tbl" id="seeds-table">
            <thead>
              <tr>
                <th class="sortable" data-sort="seed">Seed</th>
                <th class="sortable" data-sort="status">2250 Status</th>
                <th class="sortable" data-sort="finalPopulation">2250 Pop</th>
                <th class="sortable" data-sort="peakPopulation">Peak Pop (Yr)</th>
                <th class="sortable" data-sort="finalGdpPerCapita">GDP / Cap</th>
                <th class="sortable" data-sort="finalLifeExpectancy">Life Exp</th>
                <th class="sortable" data-sort="finalTechCount">Tech</th>
                <th>Computing / Fab</th>
                <th class="sortable" data-sort="finalAiAdoption">AI %</th>
                <th class="sortable" data-sort="finalEnvHealth">Env %</th>
                <th class="sortable" data-sort="finalUnemployment">Unemp %</th>
                <th class="sortable" data-sort="finalSurvivalRisk">Risk %</th>
                <th class="sortable" data-sort="elapsedMs">Time</th>
              </tr>
            </thead>
            <tbody id="seeds-tbody"></tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- TAB 2: FAILURE AUDIT & EMERGENT BEHAVIOUR -->
    <section id="tab-failures" class="tab-panel hidden space-y-5">
      <div class="surface-card p-4 space-y-4">
        <div>
          <h2 class="text-base font-bold text-[var(--foreground)]">Root-Cause Failure Anatomy: Why Seeds 2050 &amp; 2187 Collapsed</h2>
          <p class="text-xs text-[var(--muted-foreground)] mt-1">
            Neither collapsed civilization died from an early disaster. Both missed the narrow <strong>2069–2076 Silicon Reproduction Window</strong>, coasted for nearly a century on non-recycled mechanical industry, and suffered abrupt collapse in <strong>2163–2185</strong> when virgin metal &amp; fuel deposits hit 100% exhaustion without <em>Circular Economy</em> or <em>Nuclear/Fusion</em> power.
          </p>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div id="failure-compare-chart" class="w-full"></div>
          <div id="mineral-endowment-chart" class="w-full"></div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          <div class="p-3 rounded-md border border-[var(--card-border)] space-y-1.5">
            <div class="text-xs font-bold uppercase text-[var(--warning)]">Phase I (2050–2072): The Silicon Gate</div>
            <p class="text-xs text-[var(--muted-foreground)]">
              All 18 survivors unlocked <em>Domestic Computing</em> between <strong>2069 and 2076</strong>. Seeds 2050 and 2187 began on leaner ore/fuel geology (<strong>9.9k–13.2k kt Fe</strong>, <strong>1.1k–1.85k kt Cu</strong> vs. <strong>17.0k+ kt Fe</strong> in Seed 2324). Slight early material friction slowed R&amp;D just enough that the 260k imported 2050 electronics burned out around 2070, locking tech permanently at <strong>8/24</strong>.
            </p>
          </div>
          <div class="p-3 rounded-md border border-[var(--card-border)] space-y-1.5">
            <div class="text-xs font-bold uppercase text-[var(--primary)]">Phase II (2072–2165): Mechanical Mirage</div>
            <p class="text-xs text-[var(--muted-foreground)]">
              Because both colonies had already mastered <em>Metallurgy</em> (2057) and <em>Mechanical Engineering</em> (2063), population kept expanding for 90+ years on virgin ore extraction—peaking at <strong>355,496 (2173)</strong> in Seed 2050 and <strong>360,295 (2163)</strong> in Seed 2187, masking their terminal technological stagnation.
            </p>
          </div>
          <div class="p-3 rounded-md border border-[var(--card-border)] space-y-1.5">
            <div class="text-xs font-bold uppercase text-[var(--error)]">Phase III (2165–2250): Virgin Ore Exhaustion</div>
            <p class="text-xs text-[var(--muted-foreground)]">
              Without Tier-3 <em>Circular Economy</em> (recycling stuck at ~18% vs. ~86%) or <em>Nuclear Fission</em>, virgin copper, aluminium, iron, and fuels hit <strong>100% depletion</strong> around 2165–2175. Machinery fell to 0, triggering 36%–62% famine shortages, life expectancy drop to 65 yrs, <strong>5–8 political revolutions</strong>, town abandonments, and &gt;95% depopulation.
            </p>
          </div>
        </div>
      </div>

      <div class="surface-card p-4 space-y-3">
        <h2 class="text-base font-bold text-[var(--foreground)]">Five Unexpected Emergent Behaviours Observed in Unmodified Runs</h2>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div class="p-3.5 rounded-md border border-[var(--card-border)] space-y-1">
            <div class="font-bold text-sm text-[var(--foreground)]">1. The Eco-Rewilding Paradox (Survivorship Bias in Biosphere Metrics)</div>
            <p class="text-[var(--muted-foreground)]">
              Collapsed worlds (Seed 2050: <strong>89.8%</strong>, Seed 2187: <strong>90.3%</strong>, Unrestricted Extraction: <strong>88.6%</strong>) finish 2250 with <em>higher</em> Environmental Health than thriving Eco-Stewardship worlds (<strong>79.6%–83.7%</strong>). After industrial collapse shrinks human population by 95%, fuel combustion halts and abandoned farmland rewilds into climax forest over 70 years.
            </p>
          </div>
          <div class="p-3.5 rounded-md border border-[var(--card-border)] space-y-1">
            <div class="font-bold text-sm text-[var(--foreground)]">2. 100% Virgin Crust Exhaustion + Closed-Loop Urban Mining</div>
            <p class="text-[var(--muted-foreground)]">
              Every single one of the 18 thriving civilizations depletes <strong>100% of virgin crust deposits</strong> (iron, copper, aluminium, silicon, limestone, fuels) well before 2250—yet suffers <strong>0% material shortage</strong>. Unlocking <em>Circular Economy &amp; Urban Mining</em> (~85%+ closed-loop recovery) + <em>Commercial Fusion</em> transitions the island from extractive mining to self-sustaining urban stock recirculation.
            </p>
          </div>
          <div class="p-3.5 rounded-md border border-[var(--card-border)] space-y-1">
            <div class="font-bold text-sm text-[var(--foreground)]">3. Post-Scarcity UBI &amp; Sovereign Debt Restructuring Cycles</div>
            <p class="text-[var(--muted-foreground)]">
              In wealthy 24/24-tech democracies ($165k–$179k GDP/capita, 96% AI adoption), automation keeps routine unemployment near <strong>39%–43%</strong>. Because <em>Retraining + UBI</em> adds automatic welfare outlays (+4–5% GDP) without raising tax rates automatically, Debt/GDP compounds past 260% late in the 23rd century, triggering periodic <em>Sovereign Debt Restructuring Crises</em> amidst material abundance.
            </p>
          </div>
          <div class="p-3.5 rounded-md border border-[var(--card-border)] space-y-1">
            <div class="font-bold text-sm text-[var(--foreground)]">4. Non-Monotonic Institutional Trust Flip (Seed 2187)</div>
            <p class="text-[var(--muted-foreground)]">
              On borderline Seed 2187, lowering initial institutional trust (<code>0.6×</code>) yielded <strong>1.61M citizens ($166k GDP/c)</strong> whereas high initial trust (<code>1.3×</code>) collapsed to <strong>0.01M ($8.6k)</strong>! Lower initial complacency triggered an early democratic election turnover in Observer Mode that installed a technocratic/reform leader sooner, nudging R&amp;D spending up just enough to clear the 2072 Silicon Gate.
            </p>
          </div>
          <div class="p-3.5 rounded-md border border-[var(--card-border)] space-y-1 md:col-span-2">
            <div class="font-bold text-sm text-[var(--foreground)]">5. Endogenous Demographic Tapering Below the 10-Million Target</div>
            <p class="text-[var(--muted-foreground)]">
              Even without Malthusian food or energy shortages, neutral baseline civilizations stabilize around <strong>1.36M–2.56M</strong> residents by 2250 (reaching <strong>3.91M</strong> under Human-Centric / Low Automation on Seed 2324). Rising STEM education shares, automation-driven labour slack, and urban housing lag naturally compress Total Fertility Rate from ~4.7 in 2055 down to ~2.1–2.4 in the 2200s—mirroring real-world demographic transition dynamics without hardcoded population caps.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- TAB 3: SCENARIO LAB & SENSITIVITY -->
    <section id="tab-scenarios" class="tab-panel hidden space-y-5">
      <div class="surface-card p-4 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-[var(--foreground)]">11-Scenario Comparative Laboratory Across Geographies</h2>
            <p class="text-xs text-[var(--muted-foreground)]">Compare how identical policy &amp; geological presets perform on fragile vs. thriving island seeds.</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5" id="lab-seed-selector">
            <button class="pill-btn active" data-labseed="2324" type="button">Thriving Seed 2324</button>
            <button class="pill-btn" data-labseed="2050" type="button">Fragile Seed 2050</button>
            <button class="pill-btn" data-labseed="2187" type="button">Borderline Seed 2187</button>
          </div>
        </div>

        <div id="scenario-bars-chart" class="w-full"></div>

        <div class="overflow-x-auto">
          <table class="report-tbl">
            <thead>
              <tr>
                <th>Scenario Preset</th>
                <th>2250 Outcome</th>
                <th>2250 Pop</th>
                <th>GDP / Capita</th>
                <th>Life Exp</th>
                <th>Tech</th>
                <th>AI %</th>
                <th>Env Health</th>
                <th>Survival Risk</th>
                <th>Revolutions</th>
              </tr>
            </thead>
            <tbody id="scenarios-tbody"></tbody>
          </table>
        </div>
      </div>

      <div class="surface-card p-4 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-[var(--foreground)]">One-at-a-Time Tornado Sensitivity Analysis (200-Year Horizon)</h2>
            <p class="text-xs text-[var(--muted-foreground)]">Measures 2250 population, GDP/capita, and survival-risk swing across 6 core structural multipliers.</p>
          </div>
          <div class="flex items-center gap-1.5" id="sens-seed-selector">
            <button class="pill-btn active" data-sensseed="2324" type="button">Seed 2324 (Continuous Regime)</button>
            <button class="pill-btn" data-sensseed="2187" type="button">Seed 2187 (Cliff Bifurcation Regime)</button>
          </div>
        </div>
        <div id="tornado-chart-container" class="w-full"></div>
      </div>
    </section>

    <!-- TAB 4: SCIENTIFIC ASSUMPTIONS, BENCHMARKS & 8 FIXES -->
    <section id="tab-engineering" class="tab-panel hidden space-y-5">
      <div class="surface-card p-4 space-y-3">
        <h2 class="text-base font-bold text-[var(--foreground)]">Epistemic Classification: Physics vs. Engineering Estimates vs. Behavioural Hypotheses</h2>
        <p class="text-xs text-[var(--muted-foreground)]">
          Every subsystem separates <strong>[E] Established Scientific Principles</strong>, <strong>[N] Engineering Estimates</strong>, and <strong>[S] Speculative Behavioural Assumptions</strong>.
        </p>
        <div class="overflow-x-auto">
          <table class="report-tbl">
            <thead>
              <tr>
                <th>Subsystem</th>
                <th>Class</th>
                <th>Governing Equations &amp; Physical Units</th>
                <th>Documented Structural Limitations</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="font-semibold">Geography &amp; Hydrology</td>
                <td class="mono">[E]</td>
                <td>128×96 grid (1.25 km/cell = 10,000 km²); 6.5 °C/km lapse rate; Priority-Flood D8 flow accumulation (river Q ≥ 0.48 m³/s).</td>
                <td>Static coastline geometry; sub-seasonal storm surges represented via quarterly anomaly index.</td>
              </tr>
              <tr>
                <td class="font-semibold">15-Resource Mass Balance</td>
                <td class="mono">[E/N]</td>
                <td><code class="mono">I(t+1) = max(0, I + P + R − S − C)</code>; strict cell mineral deduction (kt, TJ, t); Leontief input bottlenecks; 2050 gear decay (~0.95%/qtr).</td>
                <td>Closed-loop recycling asymptotes at 88% without tracking multi-pass alloy tramp-element contamination.</td>
              </tr>
              <tr>
                <td class="font-semibold">Energy &amp; Thermodynamics</td>
                <td class="mono">[E/N]</td>
                <td><code class="mono">GWh/qtr = MW × 2.19 × CF × Health</code>; thermal burn 9.2 TJ/GWh (~39% eff.); hydro ≤ 480 MW; storage-buffered intermittency.</td>
                <td>Quarterly energy balance abstracts sub-hourly frequency stability and transmission line reactance.</td>
              </tr>
              <tr>
                <td class="font-semibold">Demography &amp; Psychology</td>
                <td class="mono">[E/S]</td>
                <td>18 five-yr age cohorts; exact UN ASFR weights (ages 15–44); Gompertz age mortality; 60 representative agents with bounded rationality.</td>
                <td>50/50 sex ratio; fertility elasticity to housing, welfare, and fear is a transparent behavioural hypothesis [S].</td>
              </tr>
              <tr>
                <td class="font-semibold">10-Sector Economy, Tech &amp; AI</td>
                <td class="mono">[N/S]</td>
                <td>24-node prerequisite DAG with mastery regression; semi-endogenous R&amp;D (<code class="mono">STEM^0.48</code>); AI TFLOPS gated on chip &amp; electricity surplus.</td>
                <td>Unified island price level; inter-settlement logistics modeled via terrain A* MST + trade corridors.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="surface-card p-4 space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 class="text-base font-bold text-[var(--foreground)]">Engineering Performance Benchmarks</h2>
          <span class="mono text-xs text-[var(--primary)]">4.0× speedup after spatial indexing (69.6 s → 17.6 s in Vitest)</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div class="p-3 rounded border border-[var(--card-border)]">
            <div class="text-[var(--muted-foreground)]">20×200-Yr Ensemble (Vitest)</div>
            <div class="text-lg font-bold mono mt-0.5">17.61 s</div>
            <div class="text-[var(--muted-foreground)]">~880 ms / 200-yr run</div>
          </div>
          <div class="p-3 rounded border border-[var(--card-border)]">
            <div class="text-[var(--muted-foreground)]">20×200-Yr (<code class="mono">vite-node</code>)</div>
            <div class="text-lg font-bold mono mt-0.5">23.81 s</div>
            <div class="text-[var(--muted-foreground)]">Min 760 ms · Max 2,828 ms</div>
          </div>
          <div class="p-3 rounded border border-[var(--card-border)]">
            <div class="text-[var(--muted-foreground)]">Mean Cost per Quarter Step</div>
            <div class="text-lg font-bold mono mt-0.5">1.49 ms</div>
            <div class="text-[var(--muted-foreground)]">12,288 cells + 10 sectors + 60 agents</div>
          </div>
          <div class="p-3 rounded border border-[var(--card-border)]">
            <div class="text-[var(--muted-foreground)]">Automated Test Suite</div>
            <div class="text-lg font-bold mono text-[var(--success)] mt-0.5">8 / 8 PASS</div>
            <div class="text-[var(--muted-foreground)]">Conservation + Determinism + Stress</div>
          </div>
        </div>
        <div id="benchmark-bars-chart" class="w-full pt-1"></div>
      </div>

      <div class="surface-card p-4 space-y-3">
        <h2 class="text-base font-bold text-[var(--foreground)]">Adversarial Scientific Self-Review: 8 Critical Defects Caught &amp; Corrected</h2>
        <div class="overflow-x-auto">
          <table class="report-tbl">
            <thead>
              <tr>
                <th>#</th>
                <th>Defect Discovered</th>
                <th>Initial Failure Mechanism</th>
                <th>Verified Engineering &amp; Modelling Fix</th>
              </tr>
            </thead>
            <tbody>
              <tr><td class="mono">1</td><td class="font-semibold">D8 Hydrology Pit Trapping</td><td>18-pass local sink smoothing left inland depressions trapping all river flow (<code class="mono">riverPaths = 0</code>).</td><td>Replaced with exact O(N log N) Priority-Flood min-heap algorithm (Barnes 2014) + 0.48 m³/s perennial threshold.</td></tr>
              <tr><td class="mono">2</td><td class="font-semibold">Sovereign Debt Infinity Blowup</td><td>Quadratic interest feedback drove <code class="mono">governmentSpending → Infinity</code>, corrupting JSON checkpoint restores (<code class="mono">null</code>).</td><td>Capped sovereign interest (≤ 12%) and added explicit sovereign debt restructuring crisis above 260% Debt/GDP.</td></tr>
              <tr><td class="mono">3</td><td class="font-semibold">ASFR Fertility 22% Undercount</td><td>Summing 4.45 five-year cohorts (22.25 yrs) and dividing by 28.5 caused demographic contraction even at TFR = 2.45.</td><td>Implemented exact normalized UN ASFR cohort weights summing to 1.00 across ages 15–44.</td></tr>
              <tr><td class="mono">4</td><td class="font-semibold">Tier-2 Microprocessor Deadlock</td><td>Classical Tier-2 chemistry &amp; machine tools required scarce chips before <em>Domestic Computing</em> was unlocked; bauxite absent.</td><td>Removed circular chip gate on classical Tier-2 industry; calibrated humid bauxite geology and TJ fuel units.</td></tr>
              <tr><td class="mono">5</td><td class="font-semibold">Runaway AI Chip-Deficit Loop</td><td>Unthrottled datacenter expansion consumed 100% of domestic chips, starving industry and locking 33% unemployment.</td><td>Gated new domestic AI compute investment strictly on electronic component and electricity surpluses.</td></tr>
              <tr><td class="mono">6</td><td class="font-semibold">Infinite Machinery Hoarding</td><td>Unbounded machinery production drained island iron &amp; copper veins into idle warehouse inventory.</td><td>Added capital-per-capita target stock ordering (~24–43 units per 10k residents).</td></tr>
              <tr><td class="mono">7</td><td class="font-semibold">Aborted Migration Pop Leak</td><td>Failed pioneer expeditions (&lt; 600 migrants) subtracted donor settlement residents before returning <code class="mono">null</code> (588-person leak).</td><td>Validated total pioneer threshold prior to mutating donor settlement populations (exact conservation).</td></tr>
              <tr><td class="mono">8</td><td class="font-semibold">Full-Grid Loop Bottleneck</td><td>Per-tick 12,288-cell scans and 8-tick A* road rebuilds required 69.6 s for 20 runs.</td><td>Indexed <code class="mono">landCellIndices</code> / <code class="mono">mineralCellIndices</code> and gated A* rebuilds on settlement/tech topology changes.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- TAB 5: KEY FINDINGS & IMPLICATIONS -->
    <section id="tab-findings" class="tab-panel hidden space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="surface-card p-4 space-y-2">
          <div class="text-xs font-bold uppercase text-[var(--primary)]">Finding 1 · Industrial Bootstrapping</div>
          <h3 class="text-base font-bold">The Two-Gate Civilization Bottleneck</h3>
          <p class="text-xs text-[var(--muted-foreground)]">
            An isolated technological society with finite imported hardware faces two existential gates separated by a century: <strong>Gate A (Years 19–26)</strong> requires establishing domestic mature-node microelectronics before imported solid-state controls fail; <strong>Gate B (Years 35–90)</strong> requires achieving closed-loop urban mining (~85%+ metal recovery) and non-fossil baseload energy before virgin crust deposits exhaust around Year 115–125.
          </p>
        </div>
        <div class="surface-card p-4 space-y-2">
          <div class="text-xs font-bold uppercase text-[var(--success)]">Finding 2 · Governance &amp; Policy</div>
          <h3 class="text-base font-bold">Policy Strategy Rescues Marginal Geographies</h3>
          <p class="text-xs text-[var(--muted-foreground)]">
            Both seeds that collapsed under neutral Observer Mode (Seeds 2050 &amp; 2187) flourished when run under <em>Science-First Republic</em> (1.69M–1.96M pop, $177k–$179k GDP/c), <em>Strong Environmental Protection</em> (1.84M–2.07M pop), or <em>High Automation Push</em> (1.15M–1.45M pop). Conversely, cutting R&amp;D to 4% (<em>Low Research</em>) caused collapse even on mineral-rich Seed 2324.
          </p>
        </div>
        <div class="surface-card p-4 space-y-2">
          <div class="text-xs font-bold uppercase text-[var(--warning)]">Finding 3 · Political Economy of AI</div>
          <h3 class="text-base font-bold">Post-Scarcity Productivity vs. Fiscal Institution Design</h3>
          <p class="text-xs text-[var(--muted-foreground)]">
            High AI &amp; robotics adoption (96%) multiplies output per worker and enables 100+ year lifespans, but structurally displaces ~40% of labour. When universal transfers scale with AI adoption while taxation remains anchored to traditional rates, sovereign debt compounds into recurring restructuring crises—showing that post-scarcity technology requires matching fiscal modernization.
          </p>
        </div>
        <div class="surface-card p-4 space-y-2">
          <div class="text-xs font-bold uppercase text-[var(--error)]">Finding 4 · Delayed Collapse Risk</div>
          <h3 class="text-base font-bold">Early Demographic Growth Can Mask Terminal Stagnation</h3>
          <p class="text-xs text-[var(--muted-foreground)]">
            Civilizations that fail to reproduce computing hardware in the 2070s still grow from 100k to 360k residents over the next 95 years using basic steel and fuel extraction. Aggregate population and environmental health look deceptively healthy right up until virgin copper, aluminium, and fuel depletion trigger sudden multi-sector collapse in the 2160s–2170s.
          </p>
        </div>
      </div>

      <div class="surface-card p-4 border-l-4 border-l-[var(--primary)] space-y-1.5">
        <div class="text-sm font-bold text-[var(--foreground)]">Implications for Autonomous &amp; Isolated Civilization Design</div>
        <p class="text-xs text-[var(--muted-foreground)]">
          1. <strong>Front-load human capital &amp; tool-reproduction R&amp;D</strong> ahead of short-term consumption during the initial 25-year spare-parts grace period.<br/>
          2. <strong>Treat circular hydrometallurgy and urban mining as primary survival infrastructure</strong> on any finite landmass—virgin ore veins only buy a one-century bridge.<br/>
          3. <strong>Pair Ecological Health metrics with Living-Standard &amp; Industrial-Metabolism indicators</strong> so depopulation-induced rewilding is never misclassified as sustainable prosperity.
        </p>
      </div>
    </section>

  </div>

  <script>
    // Apply standalone theme fallbacks ONLY when opened outside Antigravity host iframe
    (function ensureStandaloneTheme() {
      var cs = getComputedStyle(document.documentElement);
      if (!cs.getPropertyValue('--foreground').trim()) {
        var s = document.documentElement.style;
        s.setProperty('--background', '#0d151f');
        s.setProperty('--card', '#131f2e');
        s.setProperty('--card-border', '#1f3145');
        s.setProperty('--border', '#2b425c');
        s.setProperty('--foreground', '#e7eef6');
        s.setProperty('--muted-foreground', '#97aabF');
        s.setProperty('--primary', '#e0a441');
        s.setProperty('--primary-foreground', '#0b1118');
        s.setProperty('--success', '#45b87c');
        s.setProperty('--warning', '#e0a441');
        s.setProperty('--error', '#e05a4f');
      }
    })();

    const REPORT_DATA = __DATASET_JSON__;
    const PDF_BASE64 = "__PDF_B64__";

    // State
    let activeTab = 'ensemble';
    let selectedMetric = 'pop';
    let selectedFilter = 'all';
    let selectedSeed = 3146;
    let sortKey = 'seed';
    let sortAsc = true;
    let activeLabSeed = '2324';
    let activeSensSeed = '2324';

    const METRIC_META = {
      pop:   { label: 'Population (Millions)', scale: 1e6, max: 2.7, fmt: v => v.toFixed(2) + 'M' },
      gdpC:  { label: 'Real GDP per Capita ($k)', scale: 1e3, max: 300, fmt: v => '$' + v.toFixed(0) + 'k' },
      tech:  { label: 'Technologies Unlocked (/24)', scale: 1, max: 24, fmt: v => v.toFixed(0) },
      le:    { label: 'Life Expectancy (Years)', scale: 1, max: 108, fmt: v => v.toFixed(0) + 'y' },
      env:   { label: 'Environmental Health (%)', scale: 1, max: 100, fmt: v => v.toFixed(0) + '%' },
      unemp: { label: 'Unemployment Rate (%)', scale: 1, max: 60, fmt: v => v.toFixed(0) + '%' },
      ai:    { label: 'AI Societal Adoption (%)', scale: 1, max: 100, fmt: v => v.toFixed(0) + '%' },
      risk:  { label: 'Civilization Survival Risk (%)', scale: 1, max: 100, fmt: v => v.toFixed(0) + '%' }
    };

    function downloadBlob(bytes, filename, mime) {
      const blob = new Blob([bytes], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    document.getElementById('btn-download-pdf').addEventListener('click', () => {
      const bin = atob(PDF_BASE64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      downloadBlob(arr, 'Project_Genesis_Research_Report.pdf', 'application/pdf');
    });

    document.getElementById('btn-download-json').addEventListener('click', () => {
      downloadBlob(JSON.stringify(REPORT_DATA, null, 2), 'genesis_experiment_results.json', 'application/json');
    });

    // Tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('hidden', p.id !== 'tab-' + activeTab));
        renderAll();
      });
    });

    // Metric & Filter pills
    document.querySelectorAll('#metric-selector .pill-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedMetric = btn.dataset.metric;
        document.querySelectorAll('#metric-selector .pill-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderMainTrajectoryChart();
      });
    });

    document.querySelectorAll('#filter-selector .pill-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedFilter = btn.dataset.filter;
        document.querySelectorAll('#filter-selector .pill-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderMainTrajectoryChart();
        renderSeedsTable();
      });
    });

    document.querySelectorAll('#lab-seed-selector .pill-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        activeLabSeed = btn.dataset.labseed;
        document.querySelectorAll('#lab-seed-selector .pill-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderScenarioLab();
      });
    });

    document.querySelectorAll('#sens-seed-selector .pill-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        activeSensSeed = btn.dataset.sensseed;
        document.querySelectorAll('#sens-seed-selector .pill-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderTornado();
      });
    });

    document.querySelectorAll('#seeds-table th.sortable').forEach(th => {
      th.addEventListener('click', () => {
        const key = th.dataset.sort;
        if (sortKey === key) sortAsc = !sortAsc;
        else { sortKey = key; sortAsc = key === 'seed' || key === 'status'; }
        renderSeedsTable();
      });
    });

    function renderMainTrajectoryChart() {
      const container = document.getElementById('main-trajectory-chart');
      const meta = METRIC_META[selectedMetric];
      const w = 860, h = 290;
      const pl = 62, pr = 24, pt = 22, pb = 34;
      const pw = w - pl - pr, ph = h - pt - pb;

      const runs = REPORT_DATA.seeds20.filter(r => {
        if (selectedFilter === 'survived') return r.status !== 'collapsed';
        if (selectedFilter === 'collapsed') return r.status === 'collapsed';
        return true;
      });

      let svg = `<svg viewBox="0 0 ${w} ${h}" class="w-full h-auto" style="min-width:540px">`;
      for (let i = 0; i <= 4; i++) {
        const frac = i / 4;
        const y = pt + ph * (1 - frac);
        const val = meta.max * frac;
        svg += `<line x1="${pl}" y1="${y.toFixed(1)}" x2="${w-pr}" y2="${y.toFixed(1)}" stroke="var(--card-border)" stroke-dasharray="3 3" stroke-width="1"/>`;
        svg += `<text x="${pl-8}" y="${(y+4).toFixed(1)}" text-anchor="end" font-size="12" fill="var(--muted-foreground)" class="mono">${meta.fmt(val)}</text>`;
      }
      [2050, 2075, 2100, 2125, 2150, 2175, 2200, 2225, 2250].forEach(yr => {
        const x = pl + ((yr - 2050) / 200) * pw;
        svg += `<text x="${x.toFixed(1)}" y="${h-8}" text-anchor="middle" font-size="12" fill="var(--muted-foreground)" class="mono">${yr}</text>`;
      });

      // Silicon window annotation band (2069-2076)
      const sx1 = pl + ((2069 - 2050) / 200) * pw;
      const sx2 = pl + ((2076 - 2050) / 200) * pw;
      svg += `<rect x="${sx1.toFixed(1)}" y="${pt}" width="${(sx2-sx1).toFixed(1)}" height="${ph}" fill="#e0a441" fill-opacity="0.10"/>`;
      svg += `<text x="${((sx1+sx2)/2).toFixed(1)}" y="${pt+13}" text-anchor="middle" font-size="12" fill="var(--muted-foreground)">Silicon Window</text>`;

      // Background curves
      runs.forEach(r => {
        const isSel = r.seed === selectedSeed;
        const isCol = r.status === 'collapsed';
        const pts = r.trajectory.map(p => {
          const x = pl + ((p.y - 2050) / 200) * pw;
          const v = Math.min(meta.max, p[selectedMetric] / meta.scale);
          const y = pt + ph * (1 - v / meta.max);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(' ');
        const color = isSel ? '#facc15' : (isCol ? '#e05a4f' : '#43b5ab');
        const op = isSel ? '1' : (isCol ? '0.88' : '0.35');
        const sw = isSel ? '3.2' : (isCol ? '2.1' : '1.4');
        svg += `<polyline data-seed="${r.seed}" class="traj-line" style="cursor:pointer" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="${sw}" points="${pts}"><title>Seed ${r.seed} (${r.status === 'collapsed' ? 'Collapsed' : 'Survived'}): 2250 ${meta.fmt(r.trajectory[r.trajectory.length-1][selectedMetric]/meta.scale)}</title></polyline>`;
      });

      // Ensemble median
      const years = REPORT_DATA.seeds20[0].trajectory.map(p => p.y);
      const medPts = years.map((yr, idx) => {
        const vals = REPORT_DATA.seeds20.map(r => r.trajectory[idx][selectedMetric] / meta.scale).sort((a,b) => a - b);
        const mv = 0.5 * (vals[9] + vals[10]);
        const x = pl + ((yr - 2050) / 200) * pw;
        const y = pt + ph * (1 - Math.min(meta.max, mv) / meta.max);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ');
      svg += `<polyline fill="none" stroke="#e0a441" stroke-width="2.6" stroke-dasharray="5 3" points="${medPts}"/>`;
      svg += `</svg>`;
      container.innerHTML = svg;

      container.querySelectorAll('.traj-line').forEach(line => {
        line.addEventListener('click', () => {
          selectedSeed = Number(line.dataset.seed);
          renderMainTrajectoryChart();
          renderSeedInspector();
          renderSeedsTable();
        });
      });
    }

    function renderSeedInspector() {
      const r = REPORT_DATA.seeds20.find(x => x.seed === selectedSeed) || REPORT_DATA.seeds20[0];
      const el = document.getElementById('seed-inspector');
      const isCol = r.status === 'collapsed';
      const badge = isCol ? '<span class="badge-col">Collapsed</span>' : '<span class="badge-surv">Survived &amp; Thrived</span>';
      const ms = r.milestones;
      const msList = [
        ['Metallurgy', ms.metallurgy],
        ['Mech. Eng.', ms.mechanical_engineering],
        ['Computing', ms.domestic_computing],
        ['Silicon Fab', ms.semiconductor_fab],
        ['Nuclear', ms.nuclear_fission],
        ['Applied AI', ms.applied_ai],
        ['Biotech', ms.biotechnology],
        ['Fusion', ms.fusion_energy],
        ['Arcologies', ms.arcology_urbanism]
      ].map(([name, yr]) => `<span class="px-2 py-1 rounded text-xs mono border border-[var(--card-border)] ${yr ? 'text-[var(--foreground)]' : 'text-[var(--error)] opacity-75'}">${name}: ${yr || 'Locked'}</span>`).join('');

      const eventsHtml = (r.criticalEventTitles.length ? r.criticalEventTitles.slice(0, 4) : r.positiveEventTitles.slice(0, 4))
        .map(t => `<li class="text-xs text-[var(--muted-foreground)]">• ${t}</li>`).join('');

      el.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--card-border)]">
          <div class="flex items-center gap-2.5">
            <span class="text-sm font-bold mono">Civilization Inspector — Seed #${r.seed}</span>
            ${badge}
            <span class="text-xs text-[var(--muted-foreground)]">Island: ${r.landAreaKm2.toLocaleString()} km² · ${r.riverCount} rivers · Largest City: ${r.largestCity ? r.largestCity.name + ' (' + (r.largestCity.pop/1e3).toFixed(0) + 'k)' : '—'}</span>
          </div>
          <span class="text-xs mono text-[var(--muted-foreground)]">2250 Era: ${r.era.replace(/_/g, ' ').toUpperCase()} · Gov: ${r.finalGovernance.replace(/_/g, ' ')} (${r.revolutionsCount} rev.)</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-xs">
          <div><span class="text-[var(--muted-foreground)] block">2250 Pop</span><strong class="mono text-sm">${(r.finalPopulation/1e6).toFixed(2)}M</strong></div>
          <div><span class="text-[var(--muted-foreground)] block">Peak Pop</span><strong class="mono text-sm">${(r.peakPopulation/1e6).toFixed(2)}M (${r.peakYear})</strong></div>
          <div><span class="text-[var(--muted-foreground)] block">GDP / Cap</span><strong class="mono text-sm">$${r.finalGdpPerCapita.toLocaleString()}</strong></div>
          <div><span class="text-[var(--muted-foreground)] block">Life Exp.</span><strong class="mono text-sm">${r.finalLifeExpectancy} yrs</strong></div>
          <div><span class="text-[var(--muted-foreground)] block">Techs</span><strong class="mono text-sm">${r.finalTechCount} / 24</strong></div>
          <div><span class="text-[var(--muted-foreground)] block">AI / Compute</span><strong class="mono text-sm">${r.finalAiAdoption}% (${r.finalComputeTFlops.toFixed(0)} TF)</strong></div>
          <div><span class="text-[var(--muted-foreground)] block">Biosphere</span><strong class="mono text-sm">${r.finalEnvHealth}% (+${r.finalWarmingC}°C)</strong></div>
          <div><span class="text-[var(--muted-foreground)] block">Initial Fe / Cu</span><strong class="mono text-sm">${(r.initialMinerals.iron/1e3).toFixed(1)}M / ${(r.initialMinerals.copper/1e3).toFixed(2)}Mt</strong></div>
        </div>
        <div class="space-y-1.5">
          <div class="text-xs font-semibold text-[var(--muted-foreground)]">Technology Milestone Timeline:</div>
          <div class="flex flex-wrap gap-1.5">${msList}</div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div>
            <div class="text-xs font-semibold text-[var(--muted-foreground)] mb-1">Notable Recorded Events:</div>
            <ul class="space-y-0.5">${eventsHtml || '<li class="text-xs text-[var(--muted-foreground)]">Stable multi-century progression</li>'}</ul>
          </div>
          <div>
            <div class="text-xs font-semibold text-[var(--muted-foreground)] mb-1">Status Summary (2250):</div>
            <p class="text-xs text-[var(--muted-foreground)]">${r.statusReason}</p>
          </div>
        </div>
      `;
    }

    function renderSeedsTable() {
      const tbody = document.getElementById('seeds-tbody');
      const rows = REPORT_DATA.seeds20
        .filter(r => {
          if (selectedFilter === 'survived') return r.status !== 'collapsed';
          if (selectedFilter === 'collapsed') return r.status === 'collapsed';
          return true;
        })
        .slice()
        .sort((a, b) => {
          const va = a[sortKey], vb = b[sortKey];
          if (typeof va === 'string') return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
          return sortAsc ? (va - vb) : (vb - va);
        });

      tbody.innerHTML = rows.map(r => {
        const isCol = r.status === 'collapsed';
        const badge = isCol ? '<span class="badge-col">Collapsed</span>' : '<span class="badge-surv">Survived</span>';
        const comp = r.milestones.domestic_computing || '—';
        const fab = r.milestones.semiconductor_fab || '—';
        return `
          <tr class="seed-row ${r.seed === selectedSeed ? 'selected' : ''}" data-seed="${r.seed}">
            <td class="mono font-bold">#${r.seed}</td>
            <td>${badge}</td>
            <td class="mono">${(r.finalPopulation/1e6).toFixed(2)}M</td>
            <td class="mono">${(r.peakPopulation/1e6).toFixed(2)}M (${r.peakYear})</td>
            <td class="mono">$${r.finalGdpPerCapita.toLocaleString()}</td>
            <td class="mono">${r.finalLifeExpectancy.toFixed(1)}y</td>
            <td class="mono">${r.finalTechCount}/24</td>
            <td class="mono">${comp} / ${fab}</td>
            <td class="mono">${r.finalAiAdoption.toFixed(0)}%</td>
            <td class="mono">${r.finalEnvHealth.toFixed(1)}%</td>
            <td class="mono">${r.finalUnemployment.toFixed(1)}%</td>
            <td class="mono">${r.finalSurvivalRisk.toFixed(1)}%</td>
            <td class="mono">${r.elapsedMs.toFixed(0)} ms</td>
          </tr>
        `;
      }).join('');

      tbody.querySelectorAll('.seed-row').forEach(tr => {
        tr.addEventListener('click', () => {
          selectedSeed = Number(tr.dataset.seed);
          renderMainTrajectoryChart();
          renderSeedInspector();
          renderSeedsTable();
        });
      });
    }

    function renderFailureCharts() {
      const s2050 = REPORT_DATA.seeds20.find(r => r.seed === 2050);
      const s2187 = REPORT_DATA.seeds20.find(r => r.seed === 2187);
      const s2324 = REPORT_DATA.seeds20.find(r => r.seed === 2324);

      // Left: Population comparison up to 420k showing the 2163-2173 peak & crash clearly without SVG title overflow
      const w = 440, h = 200, pl = 48, pr = 18, pt = 14, pb = 28;
      const pw = w - pl - pr, ph = h - pt - pb;
      const maxP = 420; // thousand people
      let svg1 = `<div class="surface-card p-3.5 h-full flex flex-col justify-between space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="text-xs font-bold text-[var(--foreground)]">Collapsed Worlds: Century Rise &amp; 2168 Crash (Pop, thousands)</div>
          <div class="flex items-center gap-3 text-xs">
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-0.5 inline-block" style="background:#e05a4f;height:2.5px"></span> Seed 2050</span>
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-0.5 inline-block" style="background:#f97316;height:2.5px"></span> Seed 2187</span>
          </div>
        </div>
        <svg viewBox="0 0 ${w} ${h}" class="w-full h-auto">`;
      for (let i = 0; i <= 3; i++) {
        const y = pt + ph * (1 - i / 3);
        svg1 += `<line x1="${pl}" y1="${y.toFixed(1)}" x2="${w-pr}" y2="${y.toFixed(1)}" stroke="var(--card-border)" stroke-dasharray="3 3"/>`;
        svg1 += `<text x="${pl-6}" y="${(y+4).toFixed(1)}" text-anchor="end" font-size="12" fill="var(--muted-foreground)" class="mono">${Math.round(maxP*i/3)}k</text>`;
      }
      [2050, 2100, 2150, 2200, 2250].forEach(yr => {
        const x = pl + ((yr - 2050) / 200) * pw;
        svg1 += `<text x="${x.toFixed(1)}" y="${h-6}" text-anchor="middle" font-size="12" fill="var(--muted-foreground)" class="mono">${yr}</text>`;
      });

      [[s2050, '#e05a4f'], [s2187, '#f97316']].forEach(([run, col]) => {
        const pts = run.trajectory.map(p => {
          const x = pl + ((p.y - 2050) / 200) * pw;
          const v = Math.min(maxP, p.pop / 1e3);
          const y = pt + ph * (1 - v / maxP);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(' ');
        svg1 += `<polyline fill="none" stroke="${col}" stroke-width="2.4" points="${pts}"/>`;
      });
      const cx = pl + ((2168 - 2050) / 200) * pw;
      svg1 += `<line x1="${cx.toFixed(1)}" y1="${pt}" x2="${cx.toFixed(1)}" y2="${pt+ph}" stroke="#e05a4f" stroke-dasharray="4 3"/>`;
      svg1 += `<text x="${(cx-6).toFixed(1)}" y="${pt+14}" text-anchor="end" font-size="12" fill="#e05a4f">Virgin Ore Exhausted</text>`;
      svg1 += `</svg></div>`;
      document.getElementById('failure-compare-chart').innerHTML = svg1;

      // Right: Initial Mineral Endowments (Seeds 2050 & 2187 vs Thriving Mean)
      const surv = REPORT_DATA.seeds20.filter(r => r.status !== 'collapsed');
      const avgFe = surv.reduce((s, r) => s + r.initialMinerals.iron, 0) / surv.length;
      const avgCu = surv.reduce((s, r) => s + r.initialMinerals.copper, 0) / surv.length;
      const avgFu = surv.reduce((s, r) => s + r.initialMinerals.fuels, 0) / surv.length;

      const groups = [
        { label: 'Initial Iron Deposit', unit: 'kt', v2050: s2050.initialMinerals.iron, v2187: s2187.initialMinerals.iron, vSurv: avgFe },
        { label: 'Initial Copper Deposit', unit: 'kt', v2050: s2050.initialMinerals.copper, v2187: s2187.initialMinerals.copper, vSurv: avgCu },
        { label: 'Initial Fossil Fuels', unit: 'TJ', v2050: s2050.initialMinerals.fuels, v2187: s2187.initialMinerals.fuels, vSurv: avgFu }
      ];

      let html2 = `<div class="surface-card p-3.5 h-full flex flex-col justify-between space-y-3">
        <div class="text-xs font-bold text-[var(--foreground)]">Initial Geological Endowment: Collapsed Seeds vs. 18-Survivor Mean</div>`;
      groups.forEach(g => {
        const mx = Math.max(g.v2050, g.v2187, g.vSurv) * 1.08;
        html2 += `<div class="space-y-1 text-xs">
          <div class="flex justify-between font-semibold"><span>${g.label}</span><span class="mono text-[var(--muted-foreground)]">Survivor Mean: ${Math.round(g.vSurv).toLocaleString()} ${g.unit}</span></div>
          <div class="space-y-1">
            <div class="flex items-center gap-2"><span class="w-20 mono text-[var(--muted-foreground)]">Seed 2050</span><div class="flex-1 h-2.5 rounded bg-[var(--card-border)]"><div class="h-2.5 rounded" style="width:${(g.v2050/mx*100).toFixed(1)}%;background:#e05a4f"></div></div><span class="w-20 text-right mono">${Math.round(g.v2050).toLocaleString()}</span></div>
            <div class="flex items-center gap-2"><span class="w-20 mono text-[var(--muted-foreground)]">Seed 2187</span><div class="flex-1 h-2.5 rounded bg-[var(--card-border)]"><div class="h-2.5 rounded" style="width:${(g.v2187/mx*100).toFixed(1)}%;background:#f97316"></div></div><span class="w-20 text-right mono">${Math.round(g.v2187).toLocaleString()}</span></div>
            <div class="flex items-center gap-2"><span class="w-20 mono text-[var(--muted-foreground)]">18-Surv Avg</span><div class="flex-1 h-2.5 rounded bg-[var(--card-border)]"><div class="h-2.5 rounded" style="width:${(g.vSurv/mx*100).toFixed(1)}%;background:#43b5ab"></div></div><span class="w-20 text-right mono">${Math.round(g.vSurv).toLocaleString()}</span></div>
          </div>
        </div>`;
      });
      html2 += `</div>`;
      document.getElementById('mineral-endowment-chart').innerHTML = html2;
    }

    function renderScenarioLab() {
      const list = activeLabSeed === '2050' ? REPORT_DATA.scenarios2050 : (activeLabSeed === '2187' ? REPORT_DATA.scenarios2187 : REPORT_DATA.scenarios2324);
      const maxPop = Math.max(2.5, ...list.map(s => s.finalPopulation / 1e6));

      document.getElementById('scenario-bars-chart').innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          ${list.map(s => {
            const pm = s.finalPopulation / 1e6;
            const isCol = s.status === 'collapsed';
            return `<div class="p-2.5 rounded border border-[var(--card-border)] space-y-1">
              <div class="flex justify-between items-center gap-2">
                <span class="font-semibold truncate">${s.scenarioName}</span>
                <span class="mono font-bold ${isCol ? 'text-[var(--error)]' : 'text-[var(--success)]'}">${pm.toFixed(2)}M · $${Math.round(s.finalGdpPerCapita/1e3)}k</span>
              </div>
              <div class="h-2 rounded bg-[var(--card-border)] overflow-hidden">
                <div class="h-full rounded" style="width:${Math.max(2, pm/maxPop*100).toFixed(1)}%;background:${isCol ? '#e05a4f' : '#43b5ab'}"></div>
              </div>
            </div>`;
          }).join('')}
        </div>
      `;

      document.getElementById('scenarios-tbody').innerHTML = list.map(s => {
        const isCol = s.status === 'collapsed';
        return `<tr>
          <td class="font-semibold">${s.scenarioName}</td>
          <td>${isCol ? '<span class="badge-col">Collapsed</span>' : '<span class="badge-surv">Survived</span>'}</td>
          <td class="mono">${(s.finalPopulation/1e6).toFixed(2)}M</td>
          <td class="mono">$${s.finalGdpPerCapita.toLocaleString()}</td>
          <td class="mono">${s.finalLifeExpectancy.toFixed(1)}y</td>
          <td class="mono">${s.finalTechCount}/24</td>
          <td class="mono">${s.finalAiAdoption.toFixed(0)}%</td>
          <td class="mono">${s.finalEnvHealth.toFixed(1)}%</td>
          <td class="mono">${s.finalSurvivalRisk.toFixed(1)}%</td>
          <td class="mono">${s.revolutionsCount}</td>
        </tr>`;
      }).join('');
    }

    function renderTornado() {
      const list = activeSensSeed === '2187' ? REPORT_DATA.sensitivity2187 : REPORT_DATA.sensitivity2324;
      const maxP = Math.max(2.6, ...list.flatMap(s => [s.lowPopulation/1e6, s.highPopulation/1e6])) * 1.05;
      document.getElementById('tornado-chart-container').innerHTML = `
        <div class="space-y-3">
          ${list.map(s => {
            const lo = s.lowPopulation / 1e6;
            const hi = s.highPopulation / 1e6;
            const left = (Math.min(lo, hi) / maxP) * 100;
            const width = Math.max(1.2, (Math.abs(hi - lo) / maxP) * 100);
            const inverted = lo > hi + 0.05;
            return `<div class="space-y-1 text-xs">
              <div class="flex flex-wrap justify-between gap-2">
                <span class="font-semibold">${s.label} <span class="mono text-[var(--muted-foreground)]">(${s.lowValue}× → ${s.highValue}×)</span> ${inverted ? '<span class="text-[var(--warning)] font-bold">[Non-Monotonic Flip]</span>' : ''}</span>
                <span class="mono">Pop Swing: <strong>Δ ${(s.populationSwing/1e6).toFixed(2)}M</strong> · Risk Swing: <strong>Δ ${s.riskSwing.toFixed(1)}%</strong></span>
              </div>
              <div class="relative h-4 rounded bg-[var(--card-border)]">
                <div class="absolute top-0 h-4 rounded" style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%;background:${inverted ? '#e0a441' : '#43b5ab'}"></div>
              </div>
              <div class="flex justify-between mono text-[var(--muted-foreground)]">
                <span>Low (${s.lowValue}×): ${lo.toFixed(2)}M ($${s.lowGdpPerCapita.toLocaleString()}/c, Risk ${s.lowSurvivalRisk}%)</span>
                <span>High (${s.highValue}×): ${hi.toFixed(2)}M ($${s.highGdpPerCapita.toLocaleString()}/c, Risk ${s.highSurvivalRisk}%)</span>
              </div>
            </div>`;
          }).join('')}
        </div>
      `;
    }

    function renderBenchmarks() {
      const maxMs = Math.max(...REPORT_DATA.seeds20.map(r => r.elapsedMs));
      document.getElementById('benchmark-bars-chart').innerHTML = `
        <div class="space-y-1.5">
          <div class="text-xs font-semibold text-[var(--muted-foreground)]">Per-Seed 200-Year Execution Time Distribution (800 Quarters Each, ms)</div>
          <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2 text-xs">
            ${REPORT_DATA.seeds20.map(r => `
              <div class="p-2 rounded border border-[var(--card-border)] space-y-1">
                <div class="flex justify-between mono"><span>#${r.seed}</span><strong>${r.elapsedMs.toFixed(0)} ms</strong></div>
                <div class="h-1.5 rounded bg-[var(--card-border)]"><div class="h-1.5 rounded" style="width:${(r.elapsedMs/maxMs*100).toFixed(0)}%;background:#e0a441"></div></div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    function renderAll() {
      if (activeTab === 'ensemble') {
        renderMainTrajectoryChart();
        renderSeedInspector();
        renderSeedsTable();
      } else if (activeTab === 'failures') {
        renderFailureCharts();
      } else if (activeTab === 'scenarios') {
        renderScenarioLab();
        renderTornado();
      } else if (activeTab === 'engineering') {
        renderBenchmarks();
      }
    }

    window.addEventListener('themechange', renderAll);
    renderAll();
  </script>
</body>
</html>
"""

final_html = html_template.replace("__DATASET_JSON__", dataset_json).replace("__PDF_B64__", pdf_b64)

workspace_html_path = REPORTS_DIR / "Project_Genesis_Research_Report.html"
artifact_html_path = ARTIFACT_DIR / "project_genesis_research_report.html"

workspace_html_path.write_text(final_html, encoding="utf-8")
artifact_html_path.write_text(final_html, encoding="utf-8")

print(f"Wrote interactive HTML report to {workspace_html_path} ({workspace_html_path.stat().st_size:,} bytes)")
