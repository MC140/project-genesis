import json
import math
import pathlib
import subprocess
import base64

SCRATCH = pathlib.Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/449aacd1-6dc8-4a45-ad7e-db7827b4ca63/scratch")
ARTIFACT_DIR = pathlib.Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/449aacd1-6dc8-4a45-ad7e-db7827b4ca63")
REPORTS_DIR = pathlib.Path("/home/antigravity/project-genesis/reports")
REPORTS_DIR.mkdir(parents=True, exist_ok=True)

data_path = SCRATCH / "genesis_experiment_results.json"
data = json.loads(data_path.read_text(encoding="utf-8"))

# Also save raw verified dataset into workspace reports/
(REPORTS_DIR / "genesis_experiment_results.json").write_text(
    json.dumps(data, indent=2), encoding="utf-8"
)

seeds20 = data["seeds20"]
sc2050 = data["scenarios2050"]
sc2187 = data["scenarios2187"]
sc2324 = data["scenarios2324"]
sens2187 = data["sensitivity2187"]
sens2324 = data["sensitivity2324"]
bench = data["benchmarks"]

# Compute aggregate statistics for 20-seed ensemble
survived_runs = [r for r in seeds20 if r["status"] != "collapsed" and r["status"] != "extinct"]
collapsed_runs = [r for r in seeds20 if r["status"] == "collapsed"]
pops_sorted = sorted(r["finalPopulation"] for r in seeds20)
median_pop = 0.5 * (pops_sorted[9] + pops_sorted[10])
mean_pop = sum(pops_sorted) / len(pops_sorted)
mean_gdp_all = sum(r["finalGdpPerCapita"] for r in seeds20) / len(seeds20)
mean_gdp_surv = sum(r["finalGdpPerCapita"] for r in survived_runs) / len(survived_runs)
mean_le_surv = sum(r["finalLifeExpectancy"] for r in survived_runs) / len(survived_runs)
mean_tech_all = sum(r["finalTechCount"] for r in seeds20) / len(seeds20)

# Helper to build static crisp SVG charts for the print/PDF edition
def svg_trajectories_chart(metric_key, title, y_max, y_fmt, unit_scale=1.0):
    w, h = 720, 235
    pl, pr, pt, pb = 58, 22, 26, 32
    pw, ph = w - pl - pr, h - pt - pb
    years = [p["y"] for p in seeds20[0]["trajectory"]]

    lines = []
    # Gridlines
    for i in range(5):
        frac = i / 4
        y = pt + ph * (1 - frac)
        val = y_max * frac
        lines.append(f'<line x1="{pl}" y1="{y:.1f}" x2="{w-pr}" y2="{y:.1f}" stroke="#cbd5e1" stroke-dasharray="3 3" stroke-width="0.8"/>')
        lines.append(f'<text x="{pl-8}" y="{y+4:.1f}" text-anchor="end" font-size="10" fill="#475569" font-family="monospace">{y_fmt(val)}</text>')

    for yr in [2050, 2100, 2150, 2200, 2250]:
        x = pl + ((yr - 2050) / 200) * pw
        lines.append(f'<text x="{x:.1f}" y="{h-10}" text-anchor="middle" font-size="10" fill="#475569" font-family="monospace">{yr}</text>')

    # Plot each of 20 seeds
    for r in seeds20:
        is_col = r["status"] == "collapsed"
        pts = []
        for p in r["trajectory"]:
            x = pl + ((p["y"] - 2050) / 200) * pw
            v = min(y_max, (p[metric_key] / unit_scale))
            y = pt + ph * (1 - v / y_max)
            pts.append(f"{x:.1f},{y:.1f}")
        color = "#dc2626" if is_col else "#0f766e"
        opacity = "0.9" if is_col else "0.35"
        sw = "2.0" if is_col else "1.3"
        lines.append(f'<polyline fill="none" stroke="{color}" stroke-opacity="{opacity}" stroke-width="{sw}" points="{" ".join(pts)}"/>')

    # Median trajectory across all 20
    med_pts = []
    for idx, yr in enumerate(years):
        vals = sorted(r["trajectory"][idx][metric_key] / unit_scale for r in seeds20)
        mv = 0.5 * (vals[9] + vals[10])
        x = pl + ((yr - 2050) / 200) * pw
        y = pt + ph * (1 - min(y_max, mv) / y_max)
        med_pts.append(f"{x:.1f},{y:.1f}")
    lines.append(f'<polyline fill="none" stroke="#b45309" stroke-width="2.6" points="{" ".join(med_pts)}"/>')

    # Legend
    lines.append(f'<text x="{pl}" y="15" font-size="11.5" font-weight="700" fill="#0f172a">{title}</text>')
    lines.append(f'<line x1="{w-290}" y1="11" x2="{w-274}" y2="11" stroke="#b45309" stroke-width="2.6"/><text x="{w-269}" y="15" font-size="9.5" fill="#334155">Median</text>')
    lines.append(f'<line x1="{w-212}" y1="11" x2="{w-196}" y2="11" stroke="#0f766e" stroke-width="1.8"/><text x="{w-191}" y="15" font-size="9.5" fill="#334155">Thriving (18)</text>')
    lines.append(f'<line x1="{w-108}" y1="11" x2="{w-92}" y2="11" stroke="#dc2626" stroke-width="2.0"/><text x="{w-87}" y="15" font-size="9.5" fill="#334155">Collapsed (2)</text>')

    return f'<svg viewBox="0 0 {w} {h}" width="100%" style="border:1px solid #e2e8f0;border-radius:6px;background:#f8fafc">{"".join(lines)}</svg>'

def svg_tornado_chart(sens_list, title):
    w, h = 720, 210
    pl, pr, pt, pb = 225, 95, 28, 22
    pw = w - pl - pr
    max_pop = 3.8
    lines = [f'<text x="14" y="18" font-size="11.5" font-weight="700" fill="#0f172a">{title}</text>']
    row_h = (h - pt - pb) / len(sens_list)
    for i, s in enumerate(sens_list):
        y = pt + i * row_h + row_h * 0.5
        lo_m = s["lowPopulation"] / 1e6
        hi_m = s["highPopulation"] / 1e6
        x1 = pl + (min(lo_m, hi_m) / max_pop) * pw
        x2 = pl + (max(lo_m, hi_m) / max_pop) * pw
        bw = max(3, x2 - x1)
        lines.append(f'<text x="{pl-10}" y="{y+4:.1f}" text-anchor="end" font-size="10.5" fill="#1e293b">{s["label"]} ({s["lowValue"]}x–{s["highValue"]}x)</text>')
        lines.append(f'<rect x="{pl}" y="{y-7:.1f}" width="{pw}" height="14" rx="3" fill="#e2e8f0"/>')
        lines.append(f'<rect x="{x1:.1f}" y="{y-7:.1f}" width="{bw:.1f}" height="14" rx="3" fill="#0f766e"/>')
        lines.append(f'<text x="{w-10}" y="{y+4:.1f}" text-anchor="end" font-size="10" font-family="monospace" fill="#0f172a">Δ {s["populationSwing"]/1e6:.2f}M</text>')
    return f'<svg viewBox="0 0 {w} {h}" width="100%" style="border:1px solid #e2e8f0;border-radius:6px;background:#f8fafc">{"".join(lines)}</svg>'

pop_svg = svg_trajectories_chart("pop", "Population Trajectories Across 20 Seeds (2050–2250, Millions)", 2.8, lambda v: f"{v:.1f}M", 1e6)
gdp_svg = svg_trajectories_chart("gdpC", "Real GDP per Capita Across 20 Seeds (2050–2250, $k)", 300, lambda v: f"${v:.0f}k", 1e3)
tornado_svg = svg_tornado_chart(sens2324, "One-at-a-Time Tornado Sensitivity Analysis — 2250 Population Swing (Seed 2324)")

seed_rows_html = []
for idx, r in enumerate(seeds20, 1):
    st_badge = (
        '<span style="color:#991b1b;background:#fee2e2;padding:1px 6px;border-radius:3px;font-weight:700">Collapsed</span>'
        if r["status"] == "collapsed"
        else '<span style="color:#065f46;background:#d1fae5;padding:1px 6px;border-radius:3px;font-weight:700">Survived</span>'
    )
    comp_yr = r["milestones"]["domestic_computing"] or "—"
    fab_yr = r["milestones"]["semiconductor_fab"] or "—"
    seed_rows_html.append(f"""
      <tr>
        <td class="mono">{idx}</td>
        <td class="mono"><strong>{r['seed']}</strong></td>
        <td>{st_badge}</td>
        <td class="mono">{r['finalPopulation']/1e6:.2f}M</td>
        <td class="mono">{r['peakPopulation']/1e6:.2f}M ({r['peakYear']})</td>
        <td class="mono">${r['finalGdpPerCapita']:,}</td>
        <td class="mono">{r['finalLifeExpectancy']:.1f}y</td>
        <td class="mono">{r['finalTechCount']}/24</td>
        <td class="mono">{comp_yr} / {fab_yr}</td>
        <td class="mono">{r['finalAiAdoption']:.0f}%</td>
        <td class="mono">{r['finalEnvHealth']:.1f}%</td>
        <td class="mono">{r['finalSurvivalRisk']:.1f}%</td>
        <td class="mono">{r['activeSettlements']} ({r['abandonedSettlements']})</td>
      </tr>
    """)

sc_rows_html = []
for s20, s23 in zip(sc2050, sc2324):
    b20 = "Collapsed" if s20["status"] == "collapsed" else "Survived"
    b23 = "Collapsed" if s23["status"] == "collapsed" else "Survived"
    c20 = "#991b1b" if b20 == "Collapsed" else "#065f46"
    c23 = "#991b1b" if b23 == "Collapsed" else "#065f46"
    sc_rows_html.append(f"""
      <tr>
        <td><strong>{s20['scenarioName']}</strong></td>
        <td style="color:{c20};font-weight:700">{b20}</td>
        <td class="mono">{s20['finalPopulation']/1e6:.2f}M</td>
        <td class="mono">${s20['finalGdpPerCapita']:,}</td>
        <td class="mono">{s20['finalTechCount']}/24</td>
        <td class="mono">{s20['finalEnvHealth']:.0f}%</td>
        <td style="color:{c23};font-weight:700">{b23}</td>
        <td class="mono">{s23['finalPopulation']/1e6:.2f}M</td>
        <td class="mono">${s23['finalGdpPerCapita']:,}</td>
        <td class="mono">{s23['finalTechCount']}/24</td>
        <td class="mono">{s23['finalEnvHealth']:.0f}%</td>
      </tr>
    """)

pdf_html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>Project Genesis — Empirical Research & Scientific Audit Report (2050–2250)</title>
<style>
  @page {{
    size: letter;
    margin: 0.55in 0.55in 0.6in 0.55in;
  }}
  * {{ box-sizing: border-box; }}
  body {{
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #0f172a;
    font-size: 10pt;
    line-height: 1.45;
    margin: 0;
  }}
  .mono {{ font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }}
  header {{
    border-bottom: 2px solid #0f172a;
    padding-bottom: 10px;
    margin-bottom: 14px;
  }}
  .eyebrow {{
    font-size: 8.5pt;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #0f766e;
  }}
  h1 {{ font-size: 19pt; margin: 4px 0 4px 0; line-height: 1.15; color: #0f172a; }}
  h2 {{
    font-size: 12.5pt;
    margin: 16px 0 6px 0;
    padding-bottom: 3px;
    border-bottom: 1px solid #cbd5e1;
    color: #0f172a;
    break-after: avoid;
  }}
  h3 {{ font-size: 10.5pt; margin: 10px 0 4px 0; color: #1e293b; break-after: avoid; }}
  p {{ margin: 4px 0 8px 0; }}
  .kpi-strip {{
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 8px;
    margin: 10px 0 14px 0;
  }}
  .kpi {{
    border: 1px solid #cbd5e1;
    border-radius: 5px;
    padding: 7px 9px;
    background: #f8fafc;
  }}
  .kpi-lbl {{ font-size: 7.5pt; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; font-weight: 700; }}
  .kpi-val {{ font-size: 14pt; font-weight: 700; color: #0f172a; margin-top: 2px; }}
  .kpi-sub {{ font-size: 7.5pt; color: #475569; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 8.2pt; margin: 6px 0 12px 0; }}
  th {{
    background: #f1f5f9;
    text-align: left;
    padding: 4px 5px;
    border-bottom: 1.5px solid #94a3b8;
    font-size: 7.5pt;
    text-transform: uppercase;
    color: #334155;
  }}
  td {{ padding: 3.5px 5px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }}
  .callout {{
    border-left: 3.5px solid #0f766e;
    background: #f0fdfa;
    padding: 8px 11px;
    border-radius: 0 5px 5px 0;
    margin: 8px 0;
    break-inside: avoid;
  }}
  .callout.warn {{ border-left-color: #b45309; background: #fffbeb; }}
  .callout.crit {{ border-left-color: #dc2626; background: #fef2f2; }}
  .grid-2 {{ display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }}
  .card {{
    border: 1px solid #cbd5e1;
    border-radius: 5px;
    padding: 8px 10px;
    background: #ffffff;
    break-inside: avoid;
  }}
  .page-break {{ page-break-before: always; }}
  ul {{ margin: 4px 0 8px 18px; padding: 0; }}
  li {{ margin-bottom: 3px; }}
</style>
</head>
<body>
  <header>
    <div class="eyebrow">Project Genesis · Coupled-Systems Civilization Experiment (2050–2250)</div>
    <h1>Empirical Simulation Results, Root-Cause Failure Audit &amp; Scientific Review</h1>
    <div style="font-size:8.8pt;color:#475569">
      Engine: Unmodified <span class="mono">src/sim/engine.ts</span> (800 quarterly ticks / run · 10,000 km² procedural Earth-like island · 100,000 initial colonists) · 54 full 200-year runs analyzed (43,200 simulated quarters)
    </div>
  </header>

  <div class="kpi-strip">
    <div class="kpi">
      <div class="kpi-lbl">20-Seed Survival Rate</div>
      <div class="kpi-val mono">90.0%</div>
      <div class="kpi-sub">18 Survived · 2 Collapsed · 0 Extinct</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">2250 Median Pop</div>
      <div class="kpi-val mono">{median_pop/1e6:.2f}M</div>
      <div class="kpi-sub">Range: 0.01M – 2.56M (Peak 2.56M)</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Mean GDP / Capita</div>
      <div class="kpi-val mono">${mean_gdp_all:,.0f}</div>
      <div class="kpi-sub">Survivors: ${mean_gdp_surv:,.0f} · Collapsed: $8.5k</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Mean Tech &amp; Lifespan</div>
      <div class="kpi-val mono">{mean_tech_all:.1f}/24</div>
      <div class="kpi-sub">Survivor Mean LE: {mean_le_surv:.1f} yrs</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Engine Throughput</div>
      <div class="kpi-val mono">{bench['ensemble20MeanMs']:.0f} ms</div>
      <div class="kpi-sub">per 200-yr run ({bench['msPerQuarterTick']:.2f} ms/qtr)</div>
    </div>
  </div>

  <div class="callout warn">
    <strong>Epistemic Scope:</strong> Project Genesis is a coupled physical-economic-demographic modelling experiment, not a predictive forecast of 200 years of real human history. None of the 20 baseline runs artificially reached the aspirational 10,000,000 population goal under neutral Observer Mode policies (max 2.56M; 3.52M under high-fertility sensitivity), whereas 18 of 20 surpassed contemporary 2050 developed nations in real GDP/capita ($90.5k–$178.8k), life expectancy (up to 102.8 years), and clean technological capability (Commercial Fusion, Photonic Computing, Arcologies).
  </div>

  <h2>1. Complete 20-Civilization Baseline Monte Carlo Ensemble (Seeds 2050 + 137·i)</h2>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Seed</th>
        <th>2250 Outcome</th>
        <th>2250 Pop</th>
        <th>Peak Pop (Yr)</th>
        <th>GDP/Cap</th>
        <th>Life Exp</th>
        <th>Tech</th>
        <th>Comp / Fab Yr</th>
        <th>AI</th>
        <th>Env</th>
        <th>Risk</th>
        <th>Towns (Aband.)</th>
      </tr>
    </thead>
    <tbody>
      {"".join(seed_rows_html)}
    </tbody>
  </table>

  <div style="margin-bottom:10px">{pop_svg}</div>
  <div>{gdp_svg}</div>

  <div class="page-break"></div>

  <h2>2. Root Causes of Civilization Failure: The Dual Silicon &amp; Ore-Depletion Trap</h2>
  <p>
    A striking bifurcation separates the 18 thriving civilizations from the 2 collapsed worlds (<strong>Seed 2050</strong> and <strong>Seed 2187</strong>). Every surviving civilization unlocked <em>Domestic Computing</em> between <strong>2069 and 2076</strong> and <em>Semiconductor Fab</em> between <strong>2084 and 2098</strong>. Both collapsed worlds missed that window and followed an identical three-stage failure cascade:
  </p>
  <div class="grid-2">
    <div class="card">
      <h3>Stage 1: Missing the 2070–2076 Silicon Window</h3>
      <p>
        Colonists arrive with 260k imported solid-state electronic components (~20–24 yr operational bridge). Seeds 2050 and 2187 generated geologically leaner islands (<strong>13,184 kt</strong> and <strong>9,857 kt</strong> initial iron; <strong>1,850 kt</strong> and <strong>1,118 kt</strong> copper; <strong>272k–279k TJ</strong> fuels) compared to thriving seeds like 2324/3146 (<strong>17,030+ kt</strong> iron; <strong>305k–369k TJ</strong> fuels). Early extraction friction slowed R&amp;D just enough that imported electronics hit zero around 2070 with technology frozen at <strong>8/24</strong>. Without electronics, <em>Domestic Computing</em> deadlocked permanently.
      </p>
    </div>
    <div class="card">
      <h3>Stage 2 &amp; 3: Century Plateau → Terminal Ore Collapse (2163–2190)</h3>
      <p>
        Missing silicon did <em>not</em> cause immediate extinction: having unlocked <em>Metallurgy</em> (2057) and <em>Mechanical Engineering</em> (2063), both societies grew for another century as mechanical industrial-agrarian economies, peaking at <strong>355.5k (2173)</strong> and <strong>360.3k (2163)</strong>. However, frozen at 8/24 techs, they lacked <em>Circular Economy</em> (stuck at ~18% recycling vs. ~86%) and <em>Nuclear Fission</em>. Around 2163–2175, virgin copper, aluminium, iron, and fuels hit <strong>100% exhaustion</strong>. Machinery collapsed to 0, triggering 36%–62% food deficits, 5–8 political revolutions, and a &gt;95% demographic collapse to 14k–18k survivors.
      </p>
    </div>
  </div>

  <h2>3. Comparative Scenario Matrix &amp; Parameter Sensitivity</h2>
  <p>
    Crucially, geography is <strong>not</strong> destiny: running the 11 policy/endowment scenarios on both fragile <strong>Seed 2050</strong> and thriving <strong>Seed 2324</strong> proves that proactive science, automation, or conservation policies rescue Seed 2050 from collapse (lifting 2250 population from 0.02M to <strong>1.45M–2.07M</strong>).
  </p>
  <table>
    <thead>
      <tr>
        <th>Scenario Preset</th>
        <th>Seed 2050 Status</th>
        <th>2050 Pop</th>
        <th>2050 GDP/c</th>
        <th>2050 Tech</th>
        <th>2050 Env</th>
        <th>Seed 2324 Status</th>
        <th>2324 Pop</th>
        <th>2324 GDP/c</th>
        <th>2324 Tech</th>
        <th>2324 Env</th>
      </tr>
    </thead>
    <tbody>
      {"".join(sc_rows_html)}
    </tbody>
  </table>

  <div>{tornado_svg}</div>

  <h2>4. Five Unexpected Emergent Behaviours</h2>
  <ul>
    <li><strong>1. The Eco-Rewilding Paradox:</strong> Collapsed civilizations (Seed 2050, Unrestricted Extraction, Scarce Resources) end 2250 with <strong>89%–90% Environmental Health</strong>—higher than thriving Eco-Stewardship (80%–84%)—because 95% depopulation halts coal/fuel burn and allows abandoned farmland to reforest over 70 years.</li>
    <li><strong>2. Closed-Loop Crust Exhaustion Steady-State:</strong> All 18 thriving civilizations deplete <strong>100% of virgin crust ores</strong> (Fe, Cu, Al, Si, fuels) before 2250 yet experience 0% material shortage because <em>Circular Economy &amp; Urban Mining</em> (~85%+ closed-loop metal recovery) + <em>Commercial Fusion</em> sustain an urban-mined industrial metabolism.</li>
    <li><strong>3. Post-Scarcity Automation Welfare Debt Churn:</strong> Even in wealthy 24/24-tech democracies ($165k–$179k GDP/capita, 96% AI adoption), automation keeps structural unemployment near 39%–43%. Under <em>Retraining + UBI</em>, automatic welfare outlays (+4–5% GDP) compound sovereign debt past 260% Debt/GDP, triggering recurring late-century <em>Sovereign Debt Restructuring Crises</em> amidst material abundance.</li>
    <li><strong>4. Non-Monotonic Institutional Trust Flip (Seed 2187):</strong> In Seed 2187 sensitivity testing, <em>lower</em> initial trust (0.6×) produced <strong>1.61M citizens</strong> while high initial trust (1.3×) collapsed to <strong>0.01M</strong>: early electoral dissatisfaction rotated an industrial-growth cabinet into a technocratic/reform leader sooner, adding just enough R&amp;D funding to beat the 2072 Silicon Cliff.</li>
    <li><strong>5. Century-Delayed Collapse Horizon:</strong> Civilizations that fail the 2070 computing transition continue expanding demographically for 90–100 years before virgin mineral exhaustion abruptly triggers collapse—masking systemic fragility for three human generations.</li>
  </ul>

  <div class="page-break"></div>

  <h2>5. Scientific Assumptions, Epistemic Classification &amp; Limitations</h2>
  <table>
    <thead>
      <tr>
        <th>Subsystem</th>
        <th>Class</th>
        <th>Governing Formulation &amp; Units</th>
        <th>Key Known Limitation</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Terrain &amp; Hydrology</strong></td>
        <td>[E]</td>
        <td>128×96 cells (1.25 km, ~10,000 km²); 6.5 °C/km lapse rate; Priority-Flood D8 runoff (Q ≥ 0.48 m³/s).</td>
        <td>Static sea level; no dynamic coastal erosion over 200 yrs.</td>
      </tr>
      <tr>
        <td><strong>Resource Balance</strong></td>
        <td>[E/N]</td>
        <td>I(t+1) = max(0, I + P + R − S − C); finite cell ore deduction; Leontief input throttling (kt, Mm³, TJ).</td>
        <td>Recycling recovery capped at 88% without thermodynamic entropy floor per pass.</td>
      </tr>
      <tr>
        <td><strong>Energy &amp; Grid</strong></td>
        <td>[E/N]</td>
        <td>GWh/qtr = MW × 2.19 × CF × Health; thermal 9.2 TJ/GWh; hydro ≤ 480 MW; storage curtailment buffer.</td>
        <td>Quarterly aggregation smooths sub-daily peak-load dispatch transients.</td>
      </tr>
      <tr>
        <td><strong>Demography &amp; Agents</strong></td>
        <td>[E/S]</td>
        <td>18 five-yr cohorts; normalized UN ASFR weights (15–44); Gompertz mortality; 60 bounded-rationality agents.</td>
        <td>50/50 sex ratio assumed; TFR sensitivity to housing/fear is structural [S].</td>
      </tr>
      <tr>
        <td><strong>10-Sector Economy &amp; AI</strong></td>
        <td>[N/S]</td>
        <td>Utilization bounded by energy, materials, machinery, chips; AI TFLOPS gated on chip &amp; grid surplus.</td>
        <td>Single island currency; inter-city trade uses MST graph rather than spatial price solver.</td>
      </tr>
    </tbody>
  </table>

  <h2>6. Engineering Benchmarks &amp; Eight Adversarial Self-Review Defects Corrected</h2>
  <p>
    <strong>Execution Performance (Node v22.23.5, Linux x86_64):</strong> 20 full 200-year runs (16,000 quarterly steps across 12,288 world cells, 10 economic sectors, 18 demographic cohorts, 60 agents, and 24 tech nodes) completed in <strong>17.61 s</strong> under Vitest (<strong>23.81 s</strong> under standalone <span class="mono">vite-node</span>; mean <strong>1.19 s/run</strong>, min <strong>0.76 s</strong>, max <strong>2.83 s</strong>, <strong>1.49 ms/quarter</strong>). Offscreen hillshade caching renders the 128×96 interactive map at 60 FPS while running simulation ticks asynchronously in a Web Worker.
  </p>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Defect Identified in Adversarial Review</th>
        <th>Root Cause in Initial Implementation</th>
        <th>Engineering &amp; Scientific Correction Verified</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>1</td><td><strong>D8 Hydrology Pit Trapping</strong></td><td>18-pass local sink smoothing left inland basins trapping runoff (0 rivers reaching coast).</td><td>Implemented exact O(N log N) Priority-Flood min-heap solver (Barnes 2014) + 0.48 m³/s river threshold.</td></tr>
      <tr><td>2</td><td><strong>Sovereign Debt Infinity Overflow</strong></td><td>Unbounded quadratic debt-service caused <span class="mono">governmentSpending → Infinity</span>, breaking JSON determinism.</td><td>Capped sovereign interest (≤ 12%) and added explicit debt restructuring crisis above 260% Debt/GDP.</td></tr>
      <tr><td>3</td><td><strong>ASFR Fertility 22% Undercount</strong></td><td>Dividing 4.45 weighted 5-yr cohorts (22.25 woman-yrs) by 28.5 caused population shrinkage at TFR 2.4.</td><td>Replaced with exact normalized UN ASFR cohort weights summing to 1.00 across ages 15–44.</td></tr>
      <tr><td>4</td><td><strong>Tier-2 Electronics Circular Deadlock</strong></td><td>Classical Tier-2 chemistry/machinery required microprocessors before <em>Domestic Computing</em> existed.</td><td>Removed ahistorical chip gates on classical Tier-2 industry; matched fuel extraction to TJ thermal burn.</td></tr>
      <tr><td>5</td><td><strong>Runaway AI Chip-Deficit Loop</strong></td><td>Unthrottled datacenter growth consumed all domestic chips, starving industry and locking 33% joblessness.</td><td>Gated new domestic AI compute investment strictly on electronic component and grid surpluses.</td></tr>
      <tr><td>6</td><td><strong>Infinite Machinery Hoarding</strong></td><td>Factories produced machinery without bound, prematurely exhausting island iron and copper veins.</td><td>Introduced capital-per-capita target stock ordering (~24–43 units per 10k residents).</td></tr>
      <tr><td>7</td><td><strong>Aborted Migration Pop Leak</strong></td><td>Failed pioneer expeditions (&lt; 600 migrants) deducted donor city populations before returning <span class="mono">null</span>.</td><td>Validated total pioneer threshold prior to mutating donor settlement populations (exact conservation).</td></tr>
      <tr><td>8</td><td><strong>Full-Grid Scan Bottleneck</strong></td><td>Repeated 12,288-cell scans + 8-tick A* road rebuilds took 69.6 s for 20 runs.</td><td>Pre-indexed <span class="mono">landCellIndices</span> / <span class="mono">mineralCellIndices</span> and topology-gated A* (~4× speedup).</td></tr>
    </tbody>
  </table>

  <h2>7. Most Significant Findings &amp; Strategic Implications</h2>
  <div class="grid-2" style="margin-bottom:10px">
    <div class="card">
      <h3>Finding 1: The Two-Gate Technological Bottleneck</h3>
      <p>
        Survival over 200 years hinges on clearing two sequential industrial gates: <strong>Gate A (2069–2076)</strong>—replacing imported 2050 chips via <em>Domestic Computing</em> before solid-state spares hit zero; and <strong>Gate B (2085–2135)</strong>—mastering <em>Circular Economy &amp; Urban Mining</em> + <em>Nuclear/Fusion</em> before virgin island metal and fuel deposits exhaust around 2165.
      </p>
    </div>
    <div class="card">
      <h3>Finding 2: Policy Dominates Marginal Geography</h3>
      <p>
        Marginal worlds that collapse under default laissez-faire / neutral settings (Seeds 2050 &amp; 2187) thrive when governed under <em>Science-First Republic</em> (24% R&amp;D, 26% Education → <strong>1.96M pop, $179k GDP/c</strong>) or <em>Strong Environmental Protection</em> (<strong>2.07M pop, 84% biosphere health</strong>). Conversely, <em>Low Research</em> (4% R&amp;D) collapses even mineral-rich Seed 2324 (0.02M pop).
      </p>
    </div>
    <div class="card">
      <h3>Finding 3: Automation Abundance vs. Fiscal Fragility</h3>
      <p>
        High AI/robotics adoption (96%) lifts per-capita output past $175,000 and life expectancy past 102 years, yet displaces ~40% of routine labour. Financing UBI/welfare without broadening the automated-capital tax base triggers chronic sovereign debt restructurings (&gt;260% Debt/GDP) even in materially post-scarcity societies.
      </p>
    </div>
    <div class="card">
      <h3>Finding 4: Demographic Ceiling vs. Quality-of-Life</h3>
      <p>
        Reaching 10 million residents on 10,000 km² (1,000 people/km²) does not occur spontaneously: as STEM education, urbanization, and automation rise, endogenous TFR tapers from ~4.5 to ~2.1–2.4, stabilizing thriving populations at <strong>1.4M–3.9M</strong> while achieving living standards far exceeding 2050 Earth.
      </p>
    </div>
  </div>

  <div class="callout">
    <strong>Core Conclusion:</strong> An isolated 100,000-person industrial colony cannot survive 200 years by rationed conservation of its 2050 cargo kit alone, nor by unrestricted raw extraction. Long-run survival requires <strong>front-loading STEM and R&amp;D investment in the first 25 years</strong> to cross domestic silicon reproduction, followed by <strong>closed-loop urban mining (~85%+ metal recovery) and high-density clean baseload energy</strong> to decouple prosperity from finite crust depletion.
  </div>
</body>
</html>
"""

print_html_path = SCRATCH / "report_print_source.html"
print_html_path.write_text(pdf_html, encoding="utf-8")

pdf_out_workspace = REPORTS_DIR / "Project_Genesis_Research_Report.pdf"
pdf_out_artifact = ARTIFACT_DIR / "Project_Genesis_Research_Report.pdf"

subprocess.run(
    [
        "/usr/bin/google-chrome",
        "--headless",
        "--disable-gpu",
        "--no-sandbox",
        "--no-pdf-header-footer",
        f"--print-to-pdf={pdf_out_workspace}",
        f"file://{print_html_path}",
    ],
    check=True,
)

pdf_bytes = pdf_out_workspace.read_bytes()
pdf_out_artifact.write_bytes(pdf_bytes)
print(f"Generated PDF: {pdf_out_workspace} ({len(pdf_bytes):,} bytes)")
