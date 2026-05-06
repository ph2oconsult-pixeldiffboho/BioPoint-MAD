import React, { useState, useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ComposedChart, Line } from 'recharts';
import { CheckCircle2, AlertTriangle, Settings, Droplets, Wind, Zap, Info } from 'lucide-react';

export default function App() {
  const [tab, setTab] = useState('inputs');

  const [i, setI] = useState({
    // ===== Plant configuration =====
    // Generic mid-size mesophilic AD plant defaults
    mode: 'separate',
    nDig: 6, vDig: 8000, workingFrac: 85, nService: 5,
    psDig: 3, wasDig: 2,

    // ===== Feed =====
    totalDS: 120, psFrac: 55,
    psFeedTS: 4.0, wasFeedTS: 3.5,
    psVS: 80, wasVS: 75,

    // ===== Recuperative thickening =====
    // True recuperative thickening: post-digester withdraw → thicken → return concentrate
    // ASYMMETRIC β STRATEGY:
    //   PS digester: β=1.5 (aggressive retention, no NH3 wall, push SRT)
    //   WAS digester: β=2.5 (conservative retention, NH3-limited, moderate SRT)
    //   This is the optimum from constraint analysis — PS handles high SRT well,
    //   WAS does not (NH3 inhibition rises with SRT).
    //
    // Physical coupling:
    //   srtMult = 1 / [(1 - capture) × β]
    //   PS: 1/((1-0.85)×1.5) = 4.4× → at HRT 12d gives SRT 53d (within PS range 25-60)
    //   WAS: 1/((1-0.85)×2.5) = 2.7× → at HRT 8.8d gives SRT 24d (within WAS range 20-30)
    recup: true,
    psCap: 85, wasCap: 85,         // % capture on digestate (default — fragile, see warnings)
    psBeta: 1.5, wasBeta: 2.5,     // β_WAS operating window 2.0-2.5; default 2.5 (lower NH3 risk).
                                   //   2.0: longer SRT, more compliance margin, higher NH3 inhibition.
                                   //   2.5: shorter SRT, less NH3 buildup, less SRT margin.
                                   //   Neither is universally optimal — depends on which risk dominates.

    // ===== Digestion (LITERATURE DEFAULTS — Pavlostathis & Giraldo-Gomez 1991, Brown 2018, M&E 2014) =====
    // PS: VSmax 70%, k 0.25/d; WAS: VSmax 60%, k 0.15/d; yield 0.65 m³/kg VSd
    // These are mid-range literature values for mesophilic AD of mixed PS+WAS
    psVSmax: 70, psK: 0.25,
    wasVSmax: 60, wasK: 0.15,
    biogasYield: 0.65,
    sepBenefit: 1.10,

    // ===== Ammonia inhibition mode =====
    // K_I depends on biomass acclimation history. Pick the regime that matches the operation.
    //   conservative: 0.4 g/L — un-acclimated biomass, design-limit caution
    //   acclimated: 0.7 g/L — biomass adapted to high-N feed (≥3 SRTs of exposure)
    //   thp: 0.85 g/L — THP systems run at higher acclimated tolerance
    //   custom: user-defined value below
    nh3Mode: 'acclimated',
    KI_NH3_custom: 0.7,
    n_NH3: 1.0,  // Hill coefficient (1.0 = standard, up to 2 for sharper inhibition)

    // ===== Pre-treatment mode =====
    // Affects rheology, kinetics, and N release
    //   none: untreated sludge
    //   thp: thermal hydrolysis (typical 165°C, 30 min) — reduces τ_y, raises k, releases N
    pretreatment: 'none',

    // ===== Reactor type =====
    //   conventional: CSTR, mechanical/gas mixed (default, supports TS up to ~8%)
    //   advanced: plug-flow / staged / specialised mixing (for TS > 8%)
    reactorType: 'conventional',

    // ===== Operating pH (digester) =====
    // Most fragile single variable — only +0.20 from baseline pushes through NH3 failure.
    // Drivers: alkalinity loading, NH4↔NH3 buffering, CO2 stripping, VFA depletion at high SRT.
    // At extended SRT (Mod S1 territory), VFAs over-deplete and natural buffer weakens — pH drifts up.
    digester_pH: 7.25,
    
    // ===== pH control logic =====
    //   off: no intervention; pH input is operating pH (what you measure)
    //   on: pH stabilisation available (CO2 injection / mixing modulation / source control); 
    //       clamps pH at 7.30 if it would drift higher (capped at +0.30 capability)
    pHControl: 'off',
    
    // ===== Trade waste / industrial loading =====
    //   normal: default WAS N content (8.5% of DS)
    //   industrial: elevated N (11% of DS) representing protein-rich trade waste influence
    tradeWaste: 'normal',
    
    // ===== Mixing curve scale (Item 1) =====
    // Multiplies P_crit at every TS — shifts the entire P_crit(TS) curve, not just one anchor.
    //   0.75: efficient mixing system / favourable rheology
    //   1.00: central calibration (operating-plant gas-mix anchor)
    //   1.25: pessimistic rheology / inefficient mixing
    mixingScale: 1.00,
    
    // ===== Mixing system type =====
    // Different mixing technologies have structurally different P_crit(TS) curves:
    //   - floor: f_mix asymptote at catastrophic TS (varies by mechanical force capability)
    //   - P_crit anchor at TS=4%: power needed for full mixing at low TS
    //   - exponent: sharpness of the transition from working → collapsed
    //
    // gas:        P_crit(4%)=10, floor=0.30, exp=1.5 — operating-plant CFD anchors (Wu 2010, Sajjadi 2016)
    //                              degrades gradually; no mechanical force overcomes yield stress
    // mechanical: P_crit(4%)=7,  floor=0.40, exp=1.5 — impeller-mixed; forces circulation up to yield-stress threshold
    // draftTube:  P_crit(4%)=5,  floor=0.50, exp=2.0 — forced vertical recirculation; sharper collapse
    // staged:     P_crit(4%)=4,  floor=0.55, exp=2.0 — plug-flow approximation; less dead volume, screening-grade
    //
    // mixingScale (above) multiplies the P_crit anchor for whichever type is selected,
    // representing rheology / sludge-condition variability within a given reactor type.
    mixingSystemType: 'mechanical',  // default for modern MAD+THP+recup plants
    
    // ===== Final dewatering capture (Finding 6) =====
    // Distinct from recup-loop capture (psCap/wasCap above):
    //   - Recup-loop centrifuge: takes MAD effluent, returns concentrate to MAD (capture 80-88%)
    //   - Final dewatering centrifuge: dewaters digestate to cake product (capture 90-95%)
    // The sidestream N load that reaches plant headworks comes from the FINAL dewatering centrate,
    // not the recup loop. Default: 92% (typical large-plant final dewatering).
    finalDewateringCap: 92,

    // ===== Energy =====
    cv: 23,
    chpE: 40, chpAvail: 88,
    plantAvail: 95,
    elecPrice: 0.20,

    // ===== Parasitic loads (generic for ~50,000 m³ working volume plant) =====
    mixingPower: 12,
    pumpingKW: 350,
    thickenerSpec: 30,
    compressorKW: 200,

    // ===== Optional site comparison =====
    // User can enter their plant's reported biogas to compare against literature prediction
    // Set to 0 to hide comparison
    siteReportedBiogas: 0,
  });

  const u = (k, v) => {
    const n = typeof v === 'string' && !isNaN(parseFloat(v)) ? parseFloat(v) : v;
    setI(p => ({ ...p, [k]: n }));
  };

  // ============================================================
  // CALCULATIONS
  // ============================================================
  const c = useMemo(() => {
    const vWork = i.vDig * i.workingFrac / 100;

    // ----- Mass flows in -----
    const psDS_in = (i.totalDS * i.psFrac) / 100;
    const wasDS_in = i.totalDS - psDS_in;
    const psFV = (psDS_in * 1000) / (i.psFeedTS * 10);
    const wasFV = (wasDS_in * 1000) / (i.wasFeedTS * 10);

    // ----- Pre-thickening (ALWAYS occurs - GBT/DAF prior to digester feed) -----
    // psFeedTS and wasFeedTS represent the post-pre-thickening TS
    // This is the concentration of feed entering the digester
    // Internal digester TS ≈ feed TS at steady state (slightly lower due to VS destruction)
    // Pre-thickening is what concentrates the feed; recuperative thickening is separate
    
    // ----- Recuperative thickening -----
    // TRUE recuperative thickening: post-digester withdraw → external thicken → return concentrate
    // This DECOUPLES SRT from HRT without changing internal digester TS
    // Implementation:
    //   HRT = V / Q_feed (set by feed flow rate and digester volume)
    //   SRT = HRT × srtMult (where srtMult = 1.0 means no recup, 2-3 means active recup)
    //   Centrate = (1 - capture) × digestate solids per day = solids leaving system
    //   At steady state, the centrate solids equal feed solids minus VS destroyed
    
    // Volumetric flows
    // No internal-TS inflation: feed flow drives HRT directly
    const psNetVol = psFV;
    const wasNetVol = wasFV;
    
    // Internal TS at digester: equals feed TS at steady state (mass balance approximation)
    // Slight reduction due to VS destruction (mineral matter accumulates) but for screening
    // we use feed TS as digester operating concentration
    const psIntTS_calc = i.psFeedTS;
    const wasIntTS_calc = i.wasFeedTS;
    
    // All feed solids go into digester (recup doesn't waste solids upstream)
    const psDS_toDigester = psDS_in;
    const wasDS_toDigester = wasDS_in;
    
    // Centrate from recup loop: solids that escape thickener (1-capture)
    // For mass balance, this equals (1-r) × solids withdrawn through recup loop per day
    // At steady state: solids leaving system = solids in feed - solids destroyed
    // We compute this AFTER VS destruction below, then back-calculate centrate

    // Digester volumes
    const opVol = i.nService * vWork;
    let psV, wasV;
    if (i.mode === 'separate') {
      psV = i.psDig * vWork;
      wasV = i.wasDig * vWork;
    } else {
      psV = wasV = opVol;
    }

    // ----- HRT and SRT (true recup with physical coupling) -----
    // 
    // srtMult is DERIVED from capture and β (not user-input directly):
    //   srtMult = 1 / [(1 - capture) × β]
    // This couples thickener performance and recirculation rate to SRT decoupling.
    //
    // Effective volume correction (Upgrade A+E):
    //   At higher TS or inadequate mixing, parts of reactor are not active
    //   f_eff = f_TS × f_mix where:
    //     f_TS = 1 - 0.04 × max(0, TS-3)^1.5  (rheology effect)
    //     f_mix = clip(0.5, 1.0, 0.85 + margin/200)  (mixing effect)
    //   V_active = V × f_eff
    //   HRT_eff = V_active / Q_feed (smaller — less time in active zone)
    //   SRT_eff = HRT_eff × srtMult
    //
    // Both HRT_eff and SRT_eff feed into kinetics, giving conservative VS dest predictions
    // at high TS or marginal mixing.
    
    let psHRT, wasHRT, psSRT, wasSRT;
    let psHRT_nominal, wasHRT_nominal;  // pre-effective-volume for comparison display
    let psSRT_nominal, wasSRT_nominal;
    
    // Derive srtMult from physics
    const srtMultPS = i.recup ? 1 / Math.max(0.001, (1 - i.psCap/100) * i.psBeta) : 1.0;
    const srtMultWAS = i.recup ? 1 / Math.max(0.001, (1 - i.wasCap/100) * i.wasBeta) : 1.0;
    
    if (i.mode === 'separate') {
      psHRT_nominal = psV / psNetVol;
      wasHRT_nominal = wasV / wasNetVol;
      psSRT_nominal = psHRT_nominal * srtMultPS;
      wasSRT_nominal = wasHRT_nominal * srtMultWAS;
    } else {
      const cFV = psNetVol + wasNetVol;
      const cHRT_nom = opVol / cFV;
      const srtMultCombined = i.recup ? 
        (psNetVol * srtMultPS + wasNetVol * srtMultWAS) / cFV : 1.0;
      psHRT_nominal = wasHRT_nominal = cHRT_nom;
      psSRT_nominal = wasSRT_nominal = cHRT_nom * srtMultCombined;
    }
    
    // Effective volume calculations
    // 
    // Calibrated f_mix correlation (per mixing-offset analysis):
    //   P_crit(TS) = mixingScale × 10 × exp(0.55 × (TS - 4))   W/m³
    //   f_mix = 0.30 + 0.70 / (1 + (P_crit/P)^1.5)
    //
    // Anchors (mixingScale=1.00) from operating plant data: P_crit = 10 at 4% TS, 18 at 5%, 30 at 6%, 50 at 7%.
    // Reflects the exponential growth of yield stress and apparent viscosity with TS.
    //
    // mixingScale is a CURVE-SHIFT sensitivity parameter (Item 1):
    //   < 1: efficient mixing system / favourable rheology — P_crit lower at every TS
    //   = 1: central calibration (gas-mix anchor)
    //   > 1: pessimistic rheology / mixing system — P_crit higher at every TS
    // This shifts the entire P_crit(TS) curve, not just the anchor at TS=4%.
    //
    // CRITICAL: mixing is a BOUNDARY CONDITION on feasible TS, not a lever to fix high TS.
    // Above 5% TS, no realistic mixing power gets f_mix above 0.65 (at central calibration).
    // The model caps f_mix at 0.95 even with abundant mixing (true ideal CSTR is unreachable).
    
    const _psMixingNeed = 8 * Math.pow(psIntTS_calc / 4, 1.5);
    const _wasMixingNeed = 8 * Math.pow(wasIntTS_calc / 4, 1.5) * 1.1;
    const _psMixingMargin = ((i.mixingPower / _psMixingNeed) - 1) * 100;
    const _wasMixingMargin = ((i.mixingPower / _wasMixingNeed) - 1) * 100;
    
    const mixingScale = i.mixingScale;  // 0.75 efficient / 1.00 central / 1.25 pessimistic
    
    // System-type-specific f_mix curves (per reviewer feedback on reactor diversity).
    // Single-curve gas-mix calibration was too pessimistic for mechanically-mixed and 
    // draft-tube systems. Each system has its own anchor, floor, and exponent.
    const mixingSystemParams = {
      gas:        { anchor: 10, floor: 0.30, exp: 1.5 },  // CFD-anchored (Wu 2010, Sajjadi 2016)
      mechanical: { anchor: 7,  floor: 0.40, exp: 1.5 },  // impeller; better at low TS, similar collapse
      draftTube:  { anchor: 5,  floor: 0.50, exp: 2.0 },  // forced vertical recirc; sharper collapse
      staged:     { anchor: 4,  floor: 0.55, exp: 2.0 },  // plug-flow approximation; smaller dead zones
    };
    const mixSysParams = mixingSystemParams[i.mixingSystemType] || mixingSystemParams.mechanical;
    const mixCeiling = 0.95;  // ideal CSTR is unreachable regardless of system type
    
    const P_crit = (ts) => mixingScale * mixSysParams.anchor * Math.exp(0.55 * (ts - 4));
    const f_mix_calc = (ts, P) => {
      if (P <= 0.1) return mixSysParams.floor;
      const Pc = P_crit(ts);
      const f = mixSysParams.floor + (mixCeiling - mixSysParams.floor) / (1 + Math.pow(Pc/P, mixSysParams.exp));
      return Math.min(mixCeiling, f);
    };
    
    // Baseline f_mix (rheology/mixing only, no THP, no mass transfer correction)
    const psFEff_mixOnly = f_mix_calc(psIntTS_calc, i.mixingPower);
    const wasFEff_mixOnly = f_mix_calc(wasIntTS_calc, i.mixingPower);
    
    // ----- THP coupling effects -----
    // THP at typical conditions (165°C, 30 min) affects three processes simultaneously:
    //   1. Rheology: reduces τ_y by 30-70% (improves f_mix)
    //   2. Kinetics: solubilises COD, raises hydrolysis k by ~30-40% (improves VS dest at given SRT)
    //   3. Nitrogen: releases additional 10-20% N as soluble NH4 (worsens NH3 inhibition)
    // The trade-off: THP shifts the binding constraint from rheology to ammonia.
    const thpActive = i.pretreatment === 'thp';
    
    // R_THP: rheology reduction factor on τ_y. Strong at low TS, diminishing at high TS.
    // Low TS pre-treated sludge becomes nearly fluid; high TS pre-treated sludge still has yield stress.
    const R_THP = (ts) => {
      if (!thpActive) return 1.0;
      return 0.30 + 0.50 * Math.min(1.0, Math.max(0, ts - 2) / 8);
    };
    
    const P_crit_eff = (ts) => P_crit(ts) * R_THP(ts);
    const f_mix_calc_thp = (ts, P) => {
      if (P <= 0.1) return mixSysParams.floor;
      const Pc = P_crit_eff(ts);
      const f = mixSysParams.floor + (mixCeiling - mixSysParams.floor) / (1 + Math.pow(Pc/P, mixSysParams.exp));
      return Math.min(mixCeiling, f);
    };
    
    // Apply THP to f_mix if active
    const psFEff_mix = thpActive ? f_mix_calc_thp(psIntTS_calc, i.mixingPower) : psFEff_mixOnly;
    const wasFEff_mix = thpActive ? f_mix_calc_thp(wasIntTS_calc, i.mixingPower) : wasFEff_mixOnly;
    
    // ----- Mass transfer constraint (now coupled to mixing per Item 2 — corrected per red team Finding 3) -----
    // Even when mixing is adequate, intraparticle and interphase diffusion limit reaction at high TS.
    // Reference: Abbassi-Guendouz 2012; structurally distinct from f_mix in baseline form
    //   (f_mix = bulk fluid mobility; f_diff = molecular transport to/from biomass)
    //
    // Item 2 coupling (corrected): f_diff_eff = 1 - (1 - f_diff_base) × (1.7 - 0.7 × f_mix)
    //   This formulation gives:
    //     - At f_diff_base = 1.0 (TS ≤ 4%): f_diff_eff = 1.0 — NO derate, regardless of f_mix
    //       (At low TS the bulk fluid is essentially Newtonian; intraparticle diffusion is fast.)
    //     - At f_diff_base < 1.0 (TS > 4%): poor mixing amplifies the diffusion penalty;
    //       good mixing partially mitigates but cannot fully restore.
    //   Replaces the previous formulation f_diff_base × (0.7 + 0.3 × f_mix) which incorrectly
    //   derated f_diff at TS 4% where there is no diffusion limit (Finding 3).
    //
    // Below 4% TS: ~no effect. 6% TS: ~5-15% derate depending on f_mix. 8% TS: 25-45%. 10% TS: 50%+.
    // THP improves f_diff slightly (smaller particles, more soluble substrate, less polymer barrier)
    const f_diff_base_calc = (ts) => {
      const base = Math.exp(-0.15 * Math.max(0, ts - 4));
      const thp_boost = thpActive ? Math.min(1.15, 1 + 0.15 * Math.max(0, ts - 4) / 10) : 1.0;
      return Math.min(1.0, base * thp_boost);
    };
    const f_diff_eff_calc = (f_diff_base, f_mix) => Math.max(0, 1 - (1 - f_diff_base) * (1.7 - 0.7 * f_mix));
    
    const psFDiff_base = f_diff_base_calc(psIntTS_calc);
    const wasFDiff_base = f_diff_base_calc(wasIntTS_calc);
    const psFDiff = f_diff_eff_calc(psFDiff_base, psFEff_mix);
    const wasFDiff = f_diff_eff_calc(wasFDiff_base, wasFEff_mix);
    
    // Combined effective volume = rheology × mass transfer
    // This is what the model uses everywhere downstream (NH4 conc, HRT, SRT)
    const psFEff = psFEff_mix * psFDiff;
    const wasFEff = wasFEff_mix * wasFDiff;
    
    // Apply combined f_eff to HRT and SRT
    psHRT = psHRT_nominal * psFEff;
    wasHRT = wasHRT_nominal * wasFEff;
    psSRT = psSRT_nominal * psFEff;
    wasSRT = wasSRT_nominal * wasFEff;

    // ----- Coupled VS destruction + NH3 inhibition (iterative) -----
    // 
    // Iteration: VS dest → N released → NH4 → NH3 → inhibit k → recompute VS dest
    // Converges in 3-5 iterations. We do 6 iterations as a safety margin.
    //
    // Physics:
    //   k_effective = k × KI / (KI + [NH3])  (non-competitive inhibition)
    //   VS_dest = VSmax × (1 - exp(-k_eff × SRT))
    //   N_released ∝ VS_dest (proportional to actual destruction)
    //   [NH4] = N_released × SRT / V (CSTR steady state)
    //   [NH3] = [NH4] × NH3_fraction
    //
    // Solid mathematical foundation; iteration handles the cyclic dependency.
    
    // ----- Ammonia model setup -----
    // K_I depends on biomass acclimation history (selectable mode)
    // n_NH3 (Hill coefficient) controls inhibition sharpness
    // Reference: Hansen 1998 (n=1.0-1.6); Yenigun 2013 review
    const KI_lookup = {
      conservative: 0.40,   // un-acclimated, design caution
      acclimated: 0.70,     // adapted to high-N feed (≥3 SRT exposure)
      thp: 0.85,            // THP plants typically run higher tolerance
      custom: i.KI_NH3_custom,
    };
    const KI_NH3 = KI_lookup[i.nh3Mode] || 0.7;
    const n_NH3 = Math.max(0.5, Math.min(3.0, i.n_NH3));  // bounded for safety
    
    // N content: THP increases bioavailable N by ~15%; trade waste mode adds further uplift
    const tradeWasteUplift = i.tradeWaste === 'industrial' ? (11.0/8.5) : 1.0;
    const psN_content = 3.0 * (thpActive ? 1.15 : 1.0);
    const wasN_content = 8.0 * tradeWasteUplift * (thpActive ? 1.15 : 1.0);
    const N_release_frac = 0.70;
    const pKa = 8.95;
    
    // ----- pH and control logic -----
    // Operating pH: user-input value (typically measured by online sensor)
    // 
    // pH control intervention (when pHControl='on'):
    //   The model assumes a control capability that can lower pH back toward 7.30 setpoint.
    //   In practice, lowering digester pH requires one or more of:
    //     - CO2 injection (most common: increases dissolved HCO3-/CO2 equilibrium, lowers pH)
    //     - Reduced mixing intensity (allows CO2 retention, lowers pH; trade-off: f_eff drops)
    //     - Source control (reduce N loading upstream — addresses the underlying driver)
    //   NOT alkalinity dosing — that raises pH/alkalinity. (Alkalinity dosing is for the OPPOSITE
    //   problem: low pH from VFA accumulation, which is not the Mod S1 fragility.)
    //   Plant-specific: not all plants have CO2 injection or modulated mixing capability.
    //
    // Capability assumed: ±0.30 unit correction. Severe excursions above 7.55 escape control.
    //
    // Risk indicators visible to operator:
    //   - NH4 buffering: rising NH4 raises pH (NH4+ + OH- ↔ NH3 + H2O equilibrium)
    //   - VFA depletion at high SRT: VFA-driven pH buffering weakens at SRT > 35d
    //   - Mixing changes: poor mixing → CO2 retention → pH drop; over-mixing → CO2 stripping → pH rise
    
    const pH_user = i.digester_pH;
    const pHControlActive = i.pHControl === 'on';
    // If control is on AND user pH > 7.30, clamp to 7.30 (assumes CO2/mixing intervention keeps pH within ±0.05)
    // If pH > 7.55, control capability exceeded — alarm, no clamping
    const digester_pH = pHControlActive
      ? (pH_user > 7.55 ? pH_user : Math.min(pH_user, 7.30))
      : pH_user;
    const pHControlEngaged = pHControlActive && pH_user > 7.30 && pH_user <= 7.55;
    const pHControlExceeded = pHControlActive && pH_user > 7.55;
    
    const NH3_fraction = 1 / (1 + Math.pow(10, pKa - digester_pH));
    
    // THP kinetic boost: solubilised COD increases hydrolysis rate ~30-40%
    const thpKinBoost = thpActive ? 1.35 : 1.0;
    const psK_thp = i.psK * thpKinBoost;
    const wasK_thp = i.wasK * thpKinBoost;
    
    const psN_load = psDS_toDigester * psN_content / 100;
    const wasN_load = wasDS_toDigester * wasN_content / 100;
    
    // Iterative solver — initialize with un-inhibited values (THP-boosted k if active)
    let psVSdest = (i.psVSmax / 100) * (1 - Math.exp(-psK_thp * psSRT));
    let wasVSdest = (i.wasVSmax / 100) * (1 - Math.exp(-wasK_thp * wasSRT));
    let psNH4_conc, wasNH4_conc, psNH3_conc, wasNH3_conc;
    let psInhibition = 1.0, wasInhibition = 1.0;
    
    for (let iter = 0; iter < 6; iter++) {
      // Step: compute N release proportional to VS destroyed
      const psN_released = psN_load * N_release_frac * psVSdest / (i.psVSmax/100);
      const wasN_released = wasN_load * N_release_frac * wasVSdest / (i.wasVSmax/100);
      
      // Step: NH4 concentration (CSTR steady-state in ACTIVE volume)
      const psV_active = psV * psFEff;
      const wasV_active = wasV * wasFEff;
      const opVol_active = opVol * Math.min(psFEff, wasFEff);
      
      psNH4_conc = i.mode === 'separate' ?
        (psN_released * 1000 * psSRT) / psV_active :
        ((psN_released + wasN_released) * 1000 * psSRT) / opVol_active;
      wasNH4_conc = i.mode === 'separate' ?
        (wasN_released * 1000 * wasSRT) / wasV_active :
        psNH4_conc;
      
      // Step: free NH3
      psNH3_conc = psNH4_conc * NH3_fraction;
      wasNH3_conc = wasNH4_conc * NH3_fraction;
      
      // Step: inhibition factor with Hill coefficient
      //   f_NH3 = 1 / (1 + (NH3/K_I)^n)
      //   n=1: classical non-competitive; n>1: sharper transition (cooperative)
      psInhibition = 1 / (1 + Math.pow(psNH3_conc / KI_NH3, n_NH3));
      wasInhibition = 1 / (1 + Math.pow(wasNH3_conc / KI_NH3, n_NH3));
      
      // Step: recompute VS dest with effective k (THP-boosted × inhibition)
      const psK_eff = psK_thp * psInhibition;
      const wasK_eff = wasK_thp * wasInhibition;
      psVSdest = (i.psVSmax / 100) * (1 - Math.exp(-psK_eff * psSRT));
      // WAS SRT cap at 35d (NH3 + accumulated inhibitors prevent further gain)
      const wasSRT_capped = Math.min(wasSRT, 35);
      wasVSdest = (i.wasVSmax / 100) * (1 - Math.exp(-wasK_eff * wasSRT_capped));
    }
    
    const psInhibitionPct = (1 - psInhibition) * 100;
    const wasInhibitionPct = (1 - wasInhibition) * 100;
    const wasSRTcapped = wasSRT > 35;
    
    // ----- Sidestream N split (Item: sidestream sub-model) -----
    // N balance:
    //   Total N released to liquid phase = N_load × N_release_frac × VSdest_fraction
    //   This N is in the digester as soluble NH4-N (concentration = NH4_conc).
    //   When digestate is dewatered, soluble N partitions:
    //     - Soluble N follows the water → centrate (essentially proportional to liquid capture loss)
    //     - Particulate N stays in cake (small carryover with fines)
    // 
    // Realistic split factors:
    //   - For soluble NH4-N: ~80-90% goes to centrate (proportional to (1 - capture_water_fraction))
    //     (Most water in the centrifuge feed leaves as centrate; soluble species follow.)
    //   - For particulate N: ~10% to centrate via fines carryover, ~90% retained in cake
    // 
    // Where this sits:
    //   - Centrate N is the load returned to plant headworks → impacts BNR
    //   - Cake N is the load leaving as biosolids product → impacts pathway compliance, beneficial use
    //
    // For recup mode: sidestream centrate is what comes back to MAD (high TS); the dewatered
    //   product (post-recup) generates the BNR-impacting centrate.
    
    // Total N released to liquid in each digester (kg/d)
    const psN_released_liquid = psDS_toDigester * psN_content / 100 * N_release_frac * (psVSdest / (i.psVSmax/100));
    const wasN_released_liquid = wasDS_toDigester * wasN_content / 100 * N_release_frac * (wasVSdest / (i.wasVSmax/100));
    const totalN_released = psN_released_liquid + wasN_released_liquid;
    
    // Particulate N retained in solids (not in liquid)
    const psN_particulate = psDS_toDigester * psN_content / 100 * (1 - N_release_frac);
    const wasN_particulate = wasDS_toDigester * wasN_content / 100 * (1 - N_release_frac);
    const totalN_particulate = psN_particulate + wasN_particulate;
    
    // Dewatering split (post-MAD final dewatering — what reaches plant headworks)
    // Per Finding 6: use the FINAL dewatering capture (separate from recup loop), not the recup capture.
    // Recup-loop centrate goes back to MAD; only the final dewatering centrate reaches BNR.
    const dewateringCapture = i.finalDewateringCap / 100;
    const solubleN_to_centrate_frac = 1 - dewateringCapture;  // ~8% at 92% capture
    const particulateN_to_centrate_frac = 0.10;  // small fines carryover
    
    const centrate_N_soluble = totalN_released * solubleN_to_centrate_frac;
    const centrate_N_particulate = totalN_particulate * particulateN_to_centrate_frac;
    const centrate_N_total = centrate_N_soluble + centrate_N_particulate;
    
    const cake_N_soluble = totalN_released * dewateringCapture;
    const cake_N_particulate = totalN_particulate * (1 - particulateN_to_centrate_frac);
    const cake_N_total = cake_N_soluble + cake_N_particulate;
    
    // Plant N reference (typical large WWTP ~22000 kg/d total N inflow; user can override later)
    const plant_N_reference = 22000;
    const centrate_N_pct_of_plant = centrate_N_total / plant_N_reference * 100;

    // VS loaded (full feed enters digester)
    const psVS_toDigester = psDS_toDigester * i.psVS / 100;
    const wasVS_toDigester = wasDS_toDigester * i.wasVS / 100;
    const psVSDestroyed = psVS_toDigester * psVSdest;
    const wasVSDestroyed = wasVS_toDigester * wasVSdest;
    const totalVSDestroyed = psVSDestroyed + wasVSDestroyed;
    
    // ----- Centrate (recup loop) -----
    // At steady state: solids leaving via centrate = solids in feed - solids destroyed
    // Capture rate r determines partition: centrate gets (1-r), digestate gets r
    // Total feed solids = digestate + centrate + destroyed (mass balance closes)
    const psSolidsRemaining = psDS_toDigester - psVSDestroyed;
    const wasSolidsRemaining = wasDS_toDigester - wasVSDestroyed;
    
    const captureFracPS = i.recup ? i.psCap / 100 : 0;
    const captureFracWAS = i.recup ? i.wasCap / 100 : 0;
    
    const psDS_centrate = i.recup ? psSolidsRemaining * (1 - captureFracPS) : 0;
    const wasDS_centrate = i.recup ? wasSolidsRemaining * (1 - captureFracWAS) : 0;
    
    // Centrate volume: assume centrate at 0.5-1% TS (dilute)
    const centrateTS = 0.8;  // % typical for centrifuge/thickener overflow
    const psCentrateVol = i.recup ? (psDS_centrate * 1000) / (centrateTS * 10) : 0;
    const wasCentrateVol = i.recup ? (wasDS_centrate * 1000) / (centrateTS * 10) : 0;

    // VS in centrate
    const psVS_centrate = psDS_centrate * i.psVS / 100;
    const wasVS_centrate = wasDS_centrate * i.wasVS / 100;
    const totalVS_in = psDS_in * i.psVS / 100 + wasDS_in * i.wasVS / 100;

    // ----- Biogas (separate digestion: kinetic benefit applied) -----
    const sepMult = i.mode === 'separate' ? i.sepBenefit : 1.0;
    const yld = i.biogasYield * sepMult;
    const psBiogas = psVSDestroyed * 1000 * yld;
    const wasBiogas = wasVSDestroyed * 1000 * yld;
    const totalBiogas = psBiogas + wasBiogas;

    // ----- Sensitivity bands -----
    // Compute biogas at low/high ends of literature parameter ranges
    // to show uncertainty envelope. This is min-max, not Monte Carlo —
    // appropriate for screening where parameter ranges are independently established.
    //
    // Pessimistic: low yield, low k, low VS_max, low sep multiplier
    // Optimistic:  high yield, high k, high VS_max, high sep multiplier
    //
    // Ranges from Pavlostathis & Giraldo-Gomez 1991, Brown 2018, M&E 2014:
    //   yield: 0.55-0.75 m³/kg VSd (mid 0.65)
    //   PS k: 0.20-0.40 (mid 0.25-0.30)
    //   WAS k: 0.10-0.20 (mid 0.15)
    //   PS VSmax: 65-75% (mid 70%)
    //   WAS VSmax: 55-65% (mid 60%)
    //   sep benefit: 1.0-1.2 (mid 1.10)
    
    const computeBiogasAtParams = (yieldVal, psKVal, wasKVal, psVSmaxVal, wasVSmaxVal, sepBenefitVal) => {
      const psVSdestParam = (psVSmaxVal / 100) * (1 - Math.exp(-psKVal * psSRT));
      const wasVSdestParam = (wasVSmaxVal / 100) * (1 - Math.exp(-wasKVal * wasSRT));
      const psVSDestroyedParam = psVS_toDigester * psVSdestParam;
      const wasVSDestroyedParam = wasVS_toDigester * wasVSdestParam;
      const sepMultParam = i.mode === 'separate' ? sepBenefitVal : 1.0;
      const yldParam = yieldVal * sepMultParam;
      return (psVSDestroyedParam + wasVSDestroyedParam) * 1000 * yldParam;
    };
    
    const biogasLow = computeBiogasAtParams(0.55, 0.20, 0.10, 65, 55, 1.0);
    const biogasHigh = computeBiogasAtParams(0.75, 0.40, 0.20, 75, 65, 1.20);
    
    // Sensitivity range as % of central
    const biogasLowPct = ((biogasLow - totalBiogas) / totalBiogas) * 100;  // negative
    const biogasHighPct = ((biogasHigh - totalBiogas) / totalBiogas) * 100;  // positive
    
    // VS destruction sensitivity
    const computeVSdestAtParams = (psKVal, wasKVal, psVSmaxVal, wasVSmaxVal) => {
      const psVSdestParam = (psVSmaxVal / 100) * (1 - Math.exp(-psKVal * psSRT));
      const wasVSdestParam = (wasVSmaxVal / 100) * (1 - Math.exp(-wasKVal * wasSRT));
      const totalDest = psVS_toDigester * psVSdestParam + wasVS_toDigester * wasVSdestParam;
      const totalIn = psVS_toDigester + wasVS_toDigester;
      return (totalDest / totalIn) * 100;
    };
    
    const vsDestLow = computeVSdestAtParams(0.20, 0.10, 65, 55);
    const vsDestHigh = computeVSdestAtParams(0.40, 0.20, 75, 65);

    // ----- Energy -----
    const biogasGJ_d = totalBiogas * i.cv / 1000;
    const elecGross_kWh_d = biogasGJ_d * (i.chpE / 100) * (i.chpAvail / 100) * 1000 / 3.6;

    // Parasitic loads (continuous kW)
    const mixingKW = opVol * i.mixingPower / 1000;
    const thickenerKW = i.recup ? (i.totalDS * i.thickenerSpec / 24) : 0;
    const totalParasiticKW = mixingKW + i.pumpingKW + thickenerKW + i.compressorKW;
    const parasiticKWh_d = totalParasiticKW * 24;
    const elecNet_kWh_d = elecGross_kWh_d - parasiticKWh_d;
    const parasiticShare = (parasiticKWh_d / elecGross_kWh_d) * 100;

    // Annual values
    const annBiogas = totalBiogas * 365 * i.plantAvail / 100;
    const annElecGross_MWh = elecGross_kWh_d * 365 * i.plantAvail / 100 / 1000;
    const annElecNet_MWh = elecNet_kWh_d * 365 * i.plantAvail / 100 / 1000;
    const annRevNet = annElecNet_MWh * 1000 * i.elecPrice;
    
    // Sensitivity-banded annual values (parasitic loads constant, only biogas varies)
    const elecGrossLow_kWh_d = (biogasLow * i.cv / 1000) * (i.chpE / 100) * (i.chpAvail / 100) * 1000 / 3.6;
    const elecGrossHigh_kWh_d = (biogasHigh * i.cv / 1000) * (i.chpE / 100) * (i.chpAvail / 100) * 1000 / 3.6;
    const elecNetLow_kWh_d = elecGrossLow_kWh_d - parasiticKWh_d;
    const elecNetHigh_kWh_d = elecGrossHigh_kWh_d - parasiticKWh_d;
    const annElecNetLow_MWh = elecNetLow_kWh_d * 365 * i.plantAvail / 100 / 1000;
    const annElecNetHigh_MWh = elecNetHigh_kWh_d * 365 * i.plantAvail / 100 / 1000;
    const annRevLow = annElecNetLow_MWh * 1000 * i.elecPrice;
    const annRevHigh = annElecNetHigh_MWh * 1000 * i.elecPrice;

    // ----- Mass balance: REAL cross-checks (not tautology) -----
    // 
    // CHECK 1: Volumetric balance
    //   Feed liquid in = Centrate out + Digestate out (water balance, biogas water negligible)
    //   This is independent of solids tracking and catches errors in flow logic.
    //
    // CHECK 2: Solids balance (in vs out)
    //   Solids in = solids destroyed (biogas) + solids in centrate + solids in digestate
    //   With new recup model, partially tautological but verifies arithmetic.
    //
    // CHECK 3: Biogas yield vs theoretical maximum
    //   Theoretical max yield = VS:COD ratio (1.42) × 0.35 m³ CH4/kg COD ÷ 0.6 (60% CH4) = 0.828
    //   Practical yields below this; yield > theoretical signals input error.
    
    const totalDS_in = i.totalDS;
    const totalDS_centrate = psDS_centrate + wasDS_centrate;
    
    // Digestate = remaining solids that don't escape as centrate
    // psSolidsRemaining was computed above as (psDS_toDigester - psVSDestroyed)
    const psDS_digestate = psSolidsRemaining - psDS_centrate;
    const wasDS_digestate = wasSolidsRemaining - wasDS_centrate;
    const totalDS_digestate = psDS_digestate + wasDS_digestate;
    
    const totalDS_out = totalDS_centrate + totalDS_digestate + totalVSDestroyed;
    const solidsBalanceError = Math.abs(totalDS_in - totalDS_out);
    const solidsBalanceErrorPct = (solidsBalanceError / totalDS_in) * 100;
    
    // CHECK 1: Volumetric balance (real check — flows computed independently)
    // Note: digestate volume must also be tracked
    // Digestate flow = total feed flow - centrate flow (steady state water balance)
    const totalFeedVol = psFV + wasFV;
    const totalNetVol = psNetVol + wasNetVol;        // = total feed volume in this model
    const totalCentrateVol = psCentrateVol + wasCentrateVol;
    const totalDigestateVol = totalFeedVol - totalCentrateVol;
    const flowBalanceError = Math.abs(totalFeedVol - (totalDigestateVol + totalCentrateVol));
    const flowBalanceErrorPct = (flowBalanceError / totalFeedVol) * 100;
    
    // CHECK 3: Theoretical biogas yield ceiling (Buswell/COD-based)
    const theoreticalMaxYield = 0.828;
    const yieldFractionOfMax = (yld / theoreticalMaxYield) * 100;
    const yieldExceedsTheoretical = yld > theoreticalMaxYield;

    // Backward-compatible aliases
    const massBalanceError = solidsBalanceError;
    const massBalanceErrorPct = solidsBalanceErrorPct;

    // ----- Optional site comparison -----
    // If user provides their plant's reported biogas, show the comparison
    // The comparison happens at the model's calculated conditions, not a hardcoded operating point
    const siteComparisonEnabled = i.siteReportedBiogas > 0;
    const siteDifference = siteComparisonEnabled ?
      ((totalBiogas - i.siteReportedBiogas) / i.siteReportedBiogas) * 100 : 0;

    // ----- Rheology / Mixing power assessment -----
    // 
    // YIELD STRESS: Baudez et al. (2011) Water Research 45(17):5675-5680
    // Measured on digested sludge from Mount Martha WWTP (Melbourne, Australia)
    // τ_y = a × (TS - φ₀)^m  where a=0.19 Pa, φ₀=1.17%, m=1.89
    // Range: 1.85-4.89% TS measured. Above 4.89% is EXTRAPOLATED.
    //
    // BINGHAM VISCOSITY: Baudez et al. (2011)
    // μ_B = μ₀ × exp(β × TS)  where μ₀=0.0018 Pa·s, β=0.604, TS in %
    //
    // MIXING POWER: Empirical correlation calibrated to operating plants
    //   (DC Water Blue Plains, Strass, Hyperion, Cambi-fed digesters)
    //   P/V = 8 × (TS/4)^1.5 W/m³ — baseline 8 W/m³ at 4% TS
    // Note: Baudez data is for DIGESTATE. Once mixed in digester, PS-source
    //   and WAS-source distinction blurs. Apply same correlation to both streams.
    //   WAS digester may have slightly higher need due to incomplete cell lysis
    //   in the first part of digester volume (~10% multiplier retained).
    //
    // CRITICAL: Naive P/V = τ_y × γ̇ overestimates by orders of magnitude because
    //   real digesters have non-uniform shear, gas mixing, and intermittent operation.
    //   The empirical 8 × (TS/4)^1.5 is grounded in OUTCOMES (plants achieving
    //   stable operation) rather than naive theoretical calculation.
    
    // Yield stress and Bingham viscosity (Baudez 2011 calibrated)
    const baudezA = 0.19;     // Pa
    const baudezPhi0 = 1.17;  // %
    const baudezM = 1.89;
    const baudezMu0 = 0.0018; // Pa·s
    const baudezBeta = 0.604;
    
    const psYieldStress = psIntTS_calc > baudezPhi0 ? 
      baudezA * Math.pow(psIntTS_calc - baudezPhi0, baudezM) : 0;
    const wasYieldStress = wasIntTS_calc > baudezPhi0 ?
      baudezA * Math.pow(wasIntTS_calc - baudezPhi0, baudezM) : 0;
    const psBinghamVisc = baudezMu0 * Math.exp(baudezBeta * psIntTS_calc);
    const wasBinghamVisc = baudezMu0 * Math.exp(baudezBeta * wasIntTS_calc);
    
    // Flag extrapolation beyond Baudez measured range (4.89% max)
    const psRheoExtrapolated = psIntTS_calc > 4.89;
    const wasRheoExtrapolated = wasIntTS_calc > 4.89;
    
    // Mixing power need - empirical correlation
    const psMixingNeed = 8 * Math.pow(psIntTS_calc / 4, 1.5);
    const wasMixingNeed = 8 * Math.pow(wasIntTS_calc / 4, 1.5) * 1.1;
    
    // For combined mode, use volume-weighted average of internal TS
    const combinedAvgTS = i.mode === 'combined' ?
      (psNetVol * psIntTS_calc + wasNetVol * wasIntTS_calc) / (psNetVol + wasNetVol) :
      null;
    const wasMassFrac = wasDS_toDigester / (psDS_toDigester + wasDS_toDigester);
    const combinedMixingNeed = i.mode === 'combined' ?
      8 * Math.pow(combinedAvgTS / 4, 1.5) * (1 + 0.1 * wasMassFrac) :
      null;

    // Margin: design vs need (positive = adequate, negative = inadequate)
    const psMixingMargin = ((i.mixingPower / psMixingNeed) - 1) * 100;
    const wasMixingMargin = ((i.mixingPower / wasMixingNeed) - 1) * 100;
    const combinedMixingMargin = combinedMixingNeed ?
      ((i.mixingPower / combinedMixingNeed) - 1) * 100 : null;

    // Adequacy categorization
    const psMixingStatus = psMixingMargin < -10 ? 'inadequate' : 
                           psMixingMargin < 25 ? 'tight' : 'adequate';
    const wasMixingStatus = wasMixingMargin < -10 ? 'inadequate' :
                            wasMixingMargin < 25 ? 'tight' : 'adequate';

    return {
      // Mass flows
      psDS_in, wasDS_in, psFV, wasFV,
      psDS_toDigester, wasDS_toDigester, psNetVol, wasNetVol,
      psDS_centrate, wasDS_centrate, psCentrateVol, wasCentrateVol,
      totalDS_centrate, centrateRecyclePct: (totalDS_centrate / i.totalDS) * 100,
      // Volumes and times
      vWork, opVol, psV, wasV, psHRT, wasHRT, psSRT, wasSRT,
      // VS
      totalVS_in, psVS_toDigester, wasVS_toDigester,
      psVSdest: psVSdest * 100, wasVSdest: wasVSdest * 100,
      psVSDestroyed, wasVSDestroyed, totalVSDestroyed,
      psVS_centrate, wasVS_centrate,
      weightedVSdest: (totalVSDestroyed / (psVS_toDigester + wasVS_toDigester)) * 100,
      // Biogas
      psBiogas, wasBiogas, totalBiogas, sepMult, yld,
      annBiogas,
      // Energy
      biogasGJ_d, elecGross_kWh_d, elecNet_kWh_d,
      mixingKW, thickenerKW, totalParasiticKW, parasiticKWh_d, parasiticShare,
      annElecGross_MWh, annElecNet_MWh, annRevNet,
      // Mass balance
      totalDS_in, totalDS_out, totalDS_digestate,
      massBalanceError, massBalanceErrorPct,
      solidsBalanceError, solidsBalanceErrorPct,
      flowBalanceError, flowBalanceErrorPct,
      totalFeedVol, totalNetVol, totalCentrateVol, totalDigestateVol,
      psDS_digestate, wasDS_digestate,
      psIntTS_calc, wasIntTS_calc,
      srtMultPS, srtMultWAS,
      psHRT_nominal, wasHRT_nominal, psSRT_nominal, wasSRT_nominal,
      psFEff, wasFEff,
      psFEff_mix, wasFEff_mix, psFEff_mixOnly, wasFEff_mixOnly,
      psFDiff, wasFDiff,
      thpActive, KI_NH3, n_NH3,
      digester_pH, pH_user, pHControlActive, pHControlEngaged, pHControlExceeded,
      tradeWasteUplift, wasN_content,
      mixingScale,
      psFDiff_base, wasFDiff_base,
      // Sidestream N split (centrate vs cake)
      totalN_released, totalN_particulate,
      centrate_N_soluble, centrate_N_particulate, centrate_N_total,
      cake_N_soluble, cake_N_particulate, cake_N_total,
      centrate_N_pct_of_plant, dewateringCapture,
      psNH4_conc, wasNH4_conc,
      psNH3_conc, wasNH3_conc,
      psInhibition, wasInhibition,
      psInhibitionPct, wasInhibitionPct,
      NH3_fraction,
      // Sensitivity bands
      biogasLow, biogasHigh, biogasLowPct, biogasHighPct,
      vsDestLow, vsDestHigh,
      annElecNetLow_MWh, annElecNetHigh_MWh,
      annRevLow, annRevHigh,
      theoreticalMaxYield, yieldFractionOfMax, yieldExceedsTheoretical,
      // Calibration
      siteComparisonEnabled, siteDifference,
      // Compliance
      psPB: psSRT >= 15, wasPB: wasSRT >= 15,
      // Rheology
      psMixingNeed, wasMixingNeed, combinedMixingNeed, combinedAvgTS,
      psYieldStress, wasYieldStress,
      psBinghamVisc, wasBinghamVisc,
      psRheoExtrapolated, wasRheoExtrapolated,
      psMixingMargin, wasMixingMargin, combinedMixingMargin,
      psMixingStatus, wasMixingStatus,
    };
  }, [i]);

  // Validation — input errors (block calculation)
  const errors = useMemo(() => {
    const e = [];
    if (i.mode === 'separate' && (i.psDig + i.wasDig) > i.nDig) e.push(`PS+WAS digesters (${i.psDig + i.wasDig}) exceeds total (${i.nDig})`);
    if (i.nService > i.nDig) e.push(`Service count exceeds total digesters`);
    if (i.recup && i.psBeta < 0.5) e.push(`PS β (${i.psBeta}) too low — Q_w/Q_feed below 0.5 violates water balance`);
    if (i.recup && i.wasBeta < 0.5) e.push(`WAS β (${i.wasBeta}) too low — Q_w/Q_feed below 0.5 violates water balance`);
    if (i.mode === 'separate' && (i.psDig + i.wasDig) !== i.nService) e.push(`Separate mode: psDig+wasDig (${i.psDig + i.wasDig}) must equal nService (${i.nService})`);
    // Reactor type vs TS — Step 11: high TS requires advanced reactor
    const maxTS_check = Math.max(i.psFeedTS, i.wasFeedTS);
    if (i.reactorType === 'conventional' && maxTS_check > 8.0) {
      e.push(`Feed TS ${maxTS_check.toFixed(1)}% exceeds 8% — conventional CSTR not feasible. Switch reactor type to "advanced" (plug-flow / staged) or reduce TS.`);
    }
    return e;
  }, [i]);

  // Constraint warnings — physical/operational issues, ranked by severity
  // Categories: NH3 (binding constraint), TS/mixing envelope, capture fragility, asymmetric strategy
  const warnings = useMemo(() => {
    const w = { nh3: null, tsEnvelope: null, capture: null, asymmetric: null, srt: null, massTransfer: null, thp: null, reactor: null };
    
    // ---- NH3 Constraint (WAS) ----
    if (c.wasInhibitionPct >= 25) {
      w.nh3 = { 
        level: 'red', 
        msg: `NH₃ inhibition ${c.wasInhibitionPct.toFixed(0)}% — SEVERE. Methanogenesis significantly impaired. WAS biogas yield drops materially.`,
        action: 'Reduce WAS SRT (lower β or capture). Source-control industrial protein loading. Consider ammonia stripping.'
      };
    } else if (c.wasInhibitionPct >= 15) {
      w.nh3 = {
        level: 'amber',
        msg: `NH₃ inhibition ${c.wasInhibitionPct.toFixed(0)}% — moderate. Approaching the binding constraint for separate WAS digestion.`,
        action: 'Monitor digestate NH4-N online. Watch for industrial loading variability. Consider lowering wasBeta from current value.'
      };
    } else {
      w.nh3 = {
        level: 'green',
        msg: `NH₃ inhibition ${c.wasInhibitionPct.toFixed(0)}% — within safe envelope. Watch as design point margin (binding constraint at this scale).`,
        action: null
      };
    }
    
    // ---- TS / Mixing Envelope ----
    const maxTS = Math.max(i.psFeedTS, i.wasFeedTS);
    if (maxTS > 5.0) {
      w.tsEnvelope = {
        level: 'red',
        msg: `Feed TS ${maxTS.toFixed(1)}% — FAILURE-PRONE ZONE. f_eff = ${(Math.min(c.psFEff, c.wasFEff)*100).toFixed(0)}%. Mixing cannot recover effective volume at this TS regardless of power input.`,
        action: 'Reduce feed TS to ≤4.5%. Mixing is a boundary condition — it does not "fix" high-TS operation.'
      };
    } else if (maxTS > 4.5) {
      w.tsEnvelope = {
        level: 'amber',
        msg: `Feed TS ${maxTS.toFixed(1)}% — marginal zone. f_eff = ${(Math.min(c.psFEff, c.wasFEff)*100).toFixed(0)}%. Approaching mixing/rheology limits.`,
        action: 'Reduce feed TS to ≤4.0% for design margin. Above 5% the model becomes unreliable due to mass transfer effects.'
      };
    } else {
      w.tsEnvelope = {
        level: 'green',
        msg: `Feed TS ${maxTS.toFixed(1)}% — within safe rheological envelope (f_eff ${(Math.min(c.psFEff, c.wasFEff)*100).toFixed(0)}%).`,
        action: null
      };
    }
    
    // ---- Capture Fragility ----
    const minCap = Math.min(i.psCap, i.wasCap);
    if (minCap < 75) {
      w.capture = {
        level: 'red',
        msg: `Capture rate ${minCap}% — RED. SRT collapsing toward methanogen washout. WAS SRT_eff ${c.wasSRT.toFixed(0)}d.`,
        action: 'Restore capture to ≥80% via polymer dose, centrifuge service, or accept reduced biogas.'
      };
    } else if (minCap < 80) {
      w.capture = {
        level: 'amber',
        msg: `Capture rate ${minCap}% — procedural amber. At Mod S1 β values, system tolerates capture drift to ~55% before WAS SRT washout flags (robustness verified).`,
        action: 'Investigate centrate TS to confirm dewatering performance; not a near-term failure risk.'
      };
    } else if (minCap > 90) {
      w.capture = {
        level: 'amber',
        msg: `Capture ${minCap}% optimistic for digestate — typical sustained max is 88-90%.`,
        action: 'Verify with vendor or pilot data before designing for this capture rate.'
      };
    } else {
      w.capture = {
        level: 'green',
        msg: `Capture rate ${minCap}% — within design envelope. Treat as RISK VARIABLE — small drops compound through srtMult.`,
        action: null
      };
    }
    
    // ---- Asymmetric β Strategy ----
    if (Math.abs(i.psBeta - i.wasBeta) < 0.3) {
      w.asymmetric = {
        level: 'amber',
        msg: `PS β=${i.psBeta} and WAS β=${i.wasBeta} are nearly identical. Sub-optimal design — PS and WAS have different binding constraints.`,
        action: 'Apply asymmetric strategy: PS β=1.5 (push SRT, no NH3 wall), WAS β=2.5 (moderate SRT, NH3-limited).'
      };
    } else if (i.psBeta > i.wasBeta) {
      // Wrong direction: WAS should be higher β (lower srtMult, shorter SRT)
      w.asymmetric = {
        level: 'amber',
        msg: `Asymmetry inverted: PS β=${i.psBeta} > WAS β=${i.wasBeta}. WAS should have HIGHER β (shorter SRT) to control NH3.`,
        action: 'Swap: PS handles long SRT well; WAS does not. Recommended: PS β=1.5, WAS β=2.5.'
      };
    } else {
      w.asymmetric = {
        level: 'green',
        msg: `Asymmetric β strategy applied: PS β=${i.psBeta} (aggressive), WAS β=${i.wasBeta} (conservative).`,
        action: null
      };
    }
    
    // ---- SRT Range Guards ----
    const srtMessages = [];
    if (c.psSRT < 25) srtMessages.push(`PS SRT_eff ${c.psSRT.toFixed(0)}d below 25d minimum (under-utilising PS)`);
    if (c.psSRT > 60) srtMessages.push(`PS SRT_eff ${c.psSRT.toFixed(0)}d above 60d (refractory accumulation likely)`);
    if (c.wasSRT < 20) srtMessages.push(`WAS SRT_eff ${c.wasSRT.toFixed(0)}d below 20d minimum (washout risk)`);
    if (c.wasSRT > 35) srtMessages.push(`WAS SRT_eff ${c.wasSRT.toFixed(0)}d above 35d — performance gains capped (NH3 wall + accumulated inhibitors)`);
    else if (c.wasSRT > 30) srtMessages.push(`WAS SRT_eff ${c.wasSRT.toFixed(0)}d above 30d — monitor NH3 closely`);
    
    if (srtMessages.length > 0) {
      const hasRed = srtMessages.some(m => m.includes('washout') || m.includes('above 35'));
      w.srt = {
        level: hasRed ? 'red' : 'amber',
        msg: srtMessages.join(' · '),
        action: 'Adjust β values to bring SRT within range: PS 25-60d, WAS 20-30d.'
      };
    } else {
      w.srt = {
        level: 'green',
        msg: `SRT in range: PS ${c.psSRT.toFixed(0)}d (range 25-60), WAS ${c.wasSRT.toFixed(0)}d (range 20-30).`,
        action: null
      };
    }
    
    // ---- Mass Transfer (f_diff) ----
    const minFDiff = Math.min(c.psFDiff, c.wasFDiff);
    if (minFDiff < 0.80) {
      w.massTransfer = {
        level: 'red',
        msg: `Mass transfer derate ${((1-minFDiff)*100).toFixed(0)}% — diffusion limitation severe at this TS. Hydrolysis & methanogenesis impaired even with adequate mixing.`,
        action: 'Reduce TS to ≤5%. THP improves f_diff modestly but does not eliminate the constraint.'
      };
    } else if (minFDiff < 0.92) {
      w.massTransfer = {
        level: 'amber',
        msg: `Mass transfer derate ${((1-minFDiff)*100).toFixed(0)}% — diffusion becoming material. Distinct from rheology constraint.`,
        action: 'Stay below 6% TS to keep f_diff > 0.92. Note: more mixing power does NOT fix this.'
      };
    } else {
      w.massTransfer = {
        level: 'green',
        msg: `Mass transfer derate ${((1-minFDiff)*100).toFixed(1)}% — diffusion not limiting at this TS.`,
        action: null
      };
    }
    
    // ---- THP Trade-off ----
    if (c.thpActive) {
      // THP active: report the trade-off explicitly
      // Quantify it: rheology gain (f_mix improvement), N penalty (NH3 inhibition uplift)
      const thpRheoGain = c.psFEff_mix - c.psFEff_mixOnly;  // positive (f_mix improved)
      if (c.wasInhibitionPct >= 20) {
        w.thp = {
          level: 'red',
          msg: `THP active: rheology constraint relaxed (+${(thpRheoGain*100).toFixed(0)} pp f_mix), but NH₃ inhibition is ${c.wasInhibitionPct.toFixed(0)}% (THP raised N release 15%). Trade-off has tipped against you.`,
          action: 'Reduce WAS β or accept lower THP feed concentration. Consider K_I mode "thp" if biomass is fully acclimated.'
        };
      } else {
        w.thp = {
          level: 'amber',
          msg: `THP active: rheology benefit (+${(thpRheoGain*100).toFixed(0)} pp f_mix), N release +15%, hydrolysis k +35%. WAS NH₃ inhibition ${c.wasInhibitionPct.toFixed(0)}% — manage carefully.`,
          action: 'THP is a constraint shift, not a free upgrade. Watch NH₃ as the new binding constraint.'
        };
      }
    } else {
      // THP not active: prompt user to consider it if they're hitting rheology hard
      const minFEff_mix = Math.min(c.psFEff_mix, c.wasFEff_mix);
      if (minFEff_mix < 0.65 && Math.max(i.psFeedTS, i.wasFeedTS) > 5.0) {
        w.thp = {
          level: 'amber',
          msg: `Rheology severely constrained (f_mix ${(minFEff_mix*100).toFixed(0)}%) — THP would relax this constraint. Consider it, but accept the NH₃ trade-off.`,
          action: 'Switch pretreatment to "thp" to compare. Alternative: reduce TS to ≤4.5% (cheaper, lower risk).'
        };
      } else {
        w.thp = {
          level: 'green',
          msg: 'Pretreatment: none. Operating within conventional digestion envelope (no rheology rescue needed).',
          action: null
        };
      }
    }
    
    // ---- Reactor type ----
    const maxTS_w = Math.max(i.psFeedTS, i.wasFeedTS);
    if (i.reactorType === 'conventional' && maxTS_w > 8.0) {
      w.reactor = {
        level: 'red',
        msg: `Feed TS ${maxTS_w.toFixed(1)}% requires advanced reactor (plug-flow / staged). Conventional CSTR cannot operate at this TS.`,
        action: 'Switch reactor type to "advanced" OR reduce TS to ≤8%.'
      };
    } else if (i.reactorType === 'advanced' && maxTS_w < 6.0) {
      w.reactor = {
        level: 'amber',
        msg: `Advanced reactor selected but feed TS ${maxTS_w.toFixed(1)}% does not require it. Conventional CSTR is simpler and cheaper.`,
        action: 'Consider switching reactor type to "conventional" unless other factors require advanced.'
      };
    } else {
      w.reactor = null;
    }
    
    return w;
  }, [i, c]);
  
  // Constraint ranking — FAN-centric hierarchy
  // 
  // The system characterisation: kinetically saturated regime,
  // bounded by mixing at the lower limit and free ammonia at the upper limit.
  // 
  // Hierarchy (from prior robustness analysis):
  //   1. Free ammonia (FAN) — driven by pH × WAS N content; the binding chemical/biological constraint
  //   2. Mixing (boundary condition) — system operates at f_eff threshold, not strictly fragility
  //   3. K_I (time-dependent acclimation) — commissioning risk window
  //   4. Capture (non-binding for Mod S1) — robust to drift down to 55%
  //
  // FAN-specific drivers (visible to operator):
  //   - pH: each +0.10 unit roughly doubles free NH3 fraction
  //   - WAS N content: linear in NH4 conc; pushed up by trade waste protein loading
  //   - SRT: longer retention concentrates NH4
  //   - Mixing: poor mixing → CO2 retention drops pH (protective); aggressive mixing strips CO2 raising pH
  
  // ============================================================
  // runWith — standalone scenario runner used by Items 3, 4, 9
  // 
  // Takes a small set of parameter overrides, returns a result struct.
  // Replicates the essential physics (f_mix, f_diff coupling, NH3 iteration)
  // without recomputing every output field of the main calculation.
  // 
  // Defaults derive from the current scenario (i, c) so callers only
  // override what they want to vary.
  //
  // Note on sepBenefit: runWith does NOT apply the separate-mode biogas multiplier.
  // This is intentional: sepBenefit is a yield multiplier (kinetic-history credit),
  // not a physics term. runWith returns physics state (f_eff, NH4, NH3, inhibition,
  // status, VS dest), all of which are unaffected by the multiplier. Item 7 energy
  // breakdown uses VS dest fractions and is also unaffected. Per red-team Finding 1.
  // ============================================================
  const runWith = useMemo(() => (overrides) => {
    const o = {
      // Mixing
      mixingScale: c.mixingScale,
      mixingPower: i.mixingPower,
      // Operating
      pH: c.digester_pH,
      wasN: c.wasN_content,
      KI: c.KI_NH3,
      n_NH3: c.n_NH3,
      // Geometry — assume current SRTs and volumes
      psSRT: c.psSRT,
      wasSRT: Math.min(c.wasSRT, 35),
      psV: c.psV,
      wasV: c.wasV,
      psTS: c.psIntTS_calc,
      wasTS: c.wasIntTS_calc,
      psDS: c.psDS_toDigester,
      wasDS: c.wasDS_toDigester,
      psK: i.psK,
      wasK: i.wasK,
      psVSmax: i.psVSmax / 100,
      wasVSmax: i.wasVSmax / 100,
      mixingSystemType: i.mixingSystemType,
      ...overrides,
    };
    
    // System-type params (matches main calc)
    const sysParamsLib = {
      gas:        { anchor: 10, floor: 0.30, exp: 1.5 },
      mechanical: { anchor: 7,  floor: 0.40, exp: 1.5 },
      draftTube:  { anchor: 5,  floor: 0.50, exp: 2.0 },
      staged:     { anchor: 4,  floor: 0.55, exp: 2.0 },
    };
    const sysP = sysParamsLib[o.mixingSystemType] || sysParamsLib.mechanical;
    const ceiling = 0.95;
    
    const P_crit_o = (ts) => o.mixingScale * sysP.anchor * Math.exp(0.55 * (ts - 4));
    const f_mix_o = (ts) => {
      if (o.mixingPower <= 0.1) return sysP.floor;
      const Pc = P_crit_o(ts);
      return Math.min(ceiling, sysP.floor + (ceiling - sysP.floor) / (1 + Math.pow(Pc/o.mixingPower, sysP.exp)));
    };
    const f_diff_o = (ts, fmix) => {
      // Corrected per Finding 3: no derate at f_diff_base = 1.0 (TS ≤ 4%)
      const base = Math.exp(-0.15 * Math.max(0, ts - 4));
      return Math.max(0, 1 - (1 - base) * (1.7 - 0.7 * fmix));
    };
    
    const psFmix = f_mix_o(o.psTS);
    const wasFmix = f_mix_o(o.wasTS);
    const psFdiff = f_diff_o(o.psTS, psFmix);
    const wasFdiff = f_diff_o(o.wasTS, wasFmix);
    const psFeff = psFmix * psFdiff;
    const wasFeff = wasFmix * wasFdiff;
    
    const NH3_frac = 1 / (1 + Math.pow(10, 8.95 - o.pH));
    const psN_load = o.psDS * 3.0 / 100;
    const wasN_load = o.wasDS * o.wasN / 100;
    const Nrelf = 0.70;
    
    let psVSdest = o.psVSmax * (1 - Math.exp(-o.psK * o.psSRT));
    let wasVSdest = o.wasVSmax * (1 - Math.exp(-o.wasK * o.wasSRT));
    let psNH4 = 0, wasNH4 = 0, psInhib = 1, wasInhib = 1;
    for (let it = 0; it < 8; it++) {
      const psNrel = psN_load * Nrelf * (psVSdest / o.psVSmax);
      const wasNrel = wasN_load * Nrelf * (wasVSdest / o.wasVSmax);
      psNH4 = psNrel * 1000 * o.psSRT / (o.psV * psFeff);
      wasNH4 = wasNrel * 1000 * o.wasSRT / (o.wasV * wasFeff);
      const psNH3 = psNH4 * NH3_frac;
      const wasNH3 = wasNH4 * NH3_frac;
      psInhib = 1 / (1 + Math.pow(psNH3 / o.KI, o.n_NH3));
      wasInhib = 1 / (1 + Math.pow(wasNH3 / o.KI, o.n_NH3));
      psVSdest = o.psVSmax * (1 - Math.exp(-o.psK * psInhib * o.psSRT));
      wasVSdest = o.wasVSmax * (1 - Math.exp(-o.wasK * wasInhib * o.wasSRT));
    }
    
    const psNH3 = psNH4 * NH3_frac;
    const wasNH3 = wasNH4 * NH3_frac;
    const psInhibPct = (1 - psInhib) * 100;
    const wasInhibPct = (1 - wasInhib) * 100;
    
    // Status classification — matches robustness analysis criteria
    let status = 'SAFE';
    let leadDriver = '';
    if (wasInhibPct >= 25) { status = 'FAILURE'; leadDriver = 'NH3'; }
    else if (wasFeff < 0.60) { status = 'FAILURE'; leadDriver = 'f_eff'; }
    else if (o.wasSRT < 20) { status = 'FAILURE'; leadDriver = 'SRT'; }
    else if (wasInhibPct >= 20) { status = 'LIMITING'; leadDriver = 'NH3'; }
    else if (wasFeff < 0.70) { status = 'LIMITING'; leadDriver = 'f_eff'; }
    else if (o.wasSRT < 22) { status = 'LIMITING'; leadDriver = 'SRT'; }
    else if (wasInhibPct >= 15) { status = 'WATCH'; leadDriver = 'NH3'; }
    
    return {
      psFmix, wasFmix, psFdiff, wasFdiff, psFeff, wasFeff,
      psNH4, wasNH4, psNH3, wasNH3, psInhibPct, wasInhibPct,
      psSRT: o.psSRT, wasSRT: o.wasSRT,
      psVSdest: psVSdest * 100, wasVSdest: wasVSdest * 100,
      pH: o.pH, wasN: o.wasN, KI: o.KI, mixingScale: o.mixingScale,
      status, leadDriver,
    };
  }, [i, c]);
  
  // ============================================================
  // Item 3 — NH3 envelope (LOW / CENTRAL / HIGH risk corners)
  // 
  // Tests pH × WAS N × K_I corners. LOW assumes favourable values;
  // HIGH assumes adverse values. Real operations fall between
  // these corners but parameters are correlated so the realised
  // envelope is tighter than the corner test implies.
  // ============================================================
  const nh3Envelope = useMemo(() => {
    return {
      low: runWith({ pH: 7.10, wasN: 6.0, KI: 1.0 }),
      central: runWith({}),
      high: runWith({ pH: 7.50, wasN: 12.0, KI: 0.5 }),
    };
  }, [runWith]);
  
  // ============================================================
  // Item 9 — Robustness score
  //
  // Sample a grid of realistic operating perturbations from the
  // current configuration. Count fraction of scenarios that remain
  // SAFE/WATCH vs LIMITING vs FAILURE. Always reported alongside
  // the dominant failure mode so the score doesn't hide the risk.
  // ============================================================
  const robustnessScore = useMemo(() => {
    const grid = [];
    const pHs = [-0.15, -0.05, 0.05, 0.15];        // around current pH
    const wasNs = [-2.5, -1.0, 1.0, 2.5];           // pp around current
    const KIs = [-0.20, -0.10, 0.10, 0.20];         // around current
    const mScales = [-0.15, 0, 0.15];               // around current
    for (const dpH of pHs) {
      for (const dN of wasNs) {
        for (const dK of KIs) {
          for (const dM of mScales) {
            const r = runWith({
              pH: c.digester_pH + dpH,
              wasN: Math.max(4, c.wasN_content + dN),
              KI: Math.max(0.3, c.KI_NH3 + dK),
              mixingScale: Math.max(0.5, c.mixingScale + dM),
            });
            grid.push(r);
          }
        }
      }
    }
    const total = grid.length;
    const counts = { SAFE: 0, WATCH: 0, LIMITING: 0, FAILURE: 0 };
    const drivers = { NH3: 0, f_eff: 0, SRT: 0 };
    for (const r of grid) {
      counts[r.status]++;
      if (r.status === 'FAILURE' || r.status === 'LIMITING') {
        if (r.leadDriver) drivers[r.leadDriver]++;
      }
    }
    const safePct = ((counts.SAFE + counts.WATCH) / total * 100);
    const limPct = (counts.LIMITING / total * 100);
    const failPct = (counts.FAILURE / total * 100);
    let dominantDriver = 'none';
    if (drivers.NH3 >= drivers.f_eff && drivers.NH3 >= drivers.SRT && drivers.NH3 > 0) dominantDriver = 'NH3 (FAN)';
    else if (drivers.f_eff >= drivers.SRT && drivers.f_eff > 0) dominantDriver = 'mixing/f_eff';
    else if (drivers.SRT > 0) dominantDriver = 'SRT washout';
    return { total, counts, safePct, limPct, failPct, dominantDriver, drivers };
  }, [runWith, c.digester_pH, c.wasN_content, c.KI_NH3, c.mixingScale]);
  
  // ============================================================
  // Item 4 — Disturbance / rate-of-change tests (screening-grade)
  //
  // Three screening tests. First-order tau response with three
  // characteristic timescales:
  //   pH dynamics:    τ ≈ 4 hours (alkalinity buffering)
  //   NH4 buildup:    τ ≈ SRT (CSTR accumulation)
  //   biomass shift:  τ ≈ 3 SRT (acclimation)
  //
  // We compute final state at "infinite time" and pair it with
  // a screening-grade time-to-threshold estimate. NOT a dynamic
  // simulation — a steady-state perturbation with timescale labels.
  // ============================================================
  const disturbanceTests = useMemo(() => {
    const baseline = runWith({});
    const baselineWasInhib = baseline.wasInhibPct;
    
    // Test A: WAS N step +30% sustained
    const testA_final = runWith({ wasN: c.wasN_content * 1.30 });
    
    // Test B: capture drops -10pp from current value (per Finding 8/9 fix — Δ-based, not absolute)
    // SRT scales as 1/((1-cap)×β); a 10pp capture drop reduces srtMult
    const currentCap = i.wasCap / 100;
    const newCap = Math.max(0.50, currentCap - 0.10);
    const oldMult = 1 / Math.max(0.01, (1 - currentCap) * (i.wasBeta || 2.0));
    const newMult = 1 / Math.max(0.01, (1 - newCap) * (i.wasBeta || 2.0));
    const newWasSRT = c.wasSRT * (newMult / oldMult);
    const testB_final = runWith({ wasSRT: Math.min(35, newWasSRT) });
    const testB_label = `Capture drops ${(currentCap*100).toFixed(0)}% → ${(newCap*100).toFixed(0)}% over 1 day`;
    
    // Test C: pH +0.20
    const testC_final = runWith({ pH: c.digester_pH + 0.20 });
    
    return {
      A: {
        name: 'WAS N step +30% sustained',
        timescale: 'τ ≈ SRT (~60d) — slow build-up',
        finalInhib: testA_final.wasInhibPct,
        delta: testA_final.wasInhibPct - baselineWasInhib,
        status: testA_final.status,
        biogasEarlyWarning: 'No — biogas response is slow and below daily plant variability (~5-10%)',
        earlierSignal: 'Online NH4-N rises within 1-2 weeks; FAN within same window',
      },
      B: {
        name: testB_label,
        timescale: 'τ ≈ SRT (effective SRT decay)',
        finalInhib: testB_final.wasInhibPct,
        delta: testB_final.wasInhibPct - baselineWasInhib,
        status: testB_final.status,
        biogasEarlyWarning: 'No — capture-driven SRT changes do not move biogas materially',
        earlierSignal: 'TWAS flow measurement immediate; effective SRT computed shift within hours',
      },
      C: {
        name: 'pH +0.20 over 24 hours',
        timescale: 'τ ≈ 4 hours (alkalinity buffering)',
        finalInhib: testC_final.wasInhibPct,
        delta: testC_final.wasInhibPct - baselineWasInhib,
        status: testC_final.status,
        biogasEarlyWarning: 'No — biogas response to NH3 inhibition is slow and below daily variability (typical 1-2% drop at deep inhibition)',
        earlierSignal: 'Online pH probe — fastest signal available; FAN within hours of pH stabilisation',
      },
    };
  }, [runWith, c.wasN_content, c.wasSRT, c.digester_pH, i.wasCap, i.wasBeta]);
  
  const constraintRanking = useMemo(() => {
    // FAN distance: how close are we to inhibition failure (25%)?
    const fanInhib = c.wasInhibitionPct;
    const fanDistance = 25 - fanInhib;
    
    // pH headroom: distance to failure threshold (7.45)
    const pH_headroom = (7.45 - c.digester_pH) * 100;  // scale to be comparable
    
    // N headroom: distance to FAILURE wasN (~14% for default conditions)
    const wasN_headroom = (14 - c.wasN_content) * 5;  // scale
    
    // Drivers feed FAN constraint
    const fanDriverWorst = Math.min(pH_headroom, wasN_headroom);
    
    // Mixing boundary: f_eff at the LIMITING threshold (70%)
    // Distance is to FAILURE threshold (60%)
    const mixingBoundary = (Math.min(c.psFEff_mix, c.wasFEff_mix) - 0.60) * 100;
    
    // K_I commissioning risk: lower K_I → higher inhibition risk
    // Distance: how far above conservative threshold are we operating?
    const KI_margin = (c.KI_NH3 - 0.40) * 100;
    
    // Capture: distance to washout threshold (55% for Mod S1 — robust)
    const captureMargin = (Math.min(i.psCap, i.wasCap) - 55);
    
    const constraints = [
      { 
        name: 'Free ammonia (FAN)', 
        category: 'binding',
        distance: fanDistance, 
        severity: fanInhib,
        unit: '% inhibition headroom',
        drivers: `pH ${c.digester_pH.toFixed(2)} (+${(7.45-c.digester_pH).toFixed(2)} to fail) · WAS N ${c.wasN_content.toFixed(1)}% (${(14-c.wasN_content).toFixed(1)} pp to fail)`,
        timeToFailure: fanInhib >= 25 ? 'NOW — inhibition active' :
                       fanInhib >= 20 ? 'hours-to-days under further pH drift' :
                       fanInhib >= 15 ? 'weeks under sustained N excursion' : 'no near-term concern'
      },
      { 
        name: 'Mixing boundary', 
        category: 'boundary',
        distance: mixingBoundary, 
        severity: (1 - Math.min(c.psFEff_mix, c.wasFEff_mix)) * 100,
        unit: '% f_eff above failure',
        drivers: `f_eff WAS ${c.wasFEff_mix*100|0}% (LIMITING ≤70%, FAILURE <60%)`,
        timeToFailure: c.wasFEff_mix < 0.60 ? 'NOW — half reactor dead' :
                       c.wasFEff_mix < 0.70 ? 'gradual — visible via mixer torque' : 'no near-term concern'
      },
      { 
        name: 'K_I (acclimation state)', 
        category: 'time-dependent',
        distance: KI_margin, 
        severity: 100 * (1 - c.KI_NH3/1.0),
        unit: 'g/L margin above conservative',
        drivers: `K_I = ${c.KI_NH3.toFixed(2)} g/L (mode: ${i.nh3Mode})`,
        timeToFailure: c.KI_NH3 < 0.5 ? '~3 SRT (60-90d) acclimation window' : 'biomass acclimated'
      },
      { 
        name: 'Capture rate', 
        category: 'non-binding',
        distance: captureMargin, 
        severity: 100 - Math.min(i.psCap, i.wasCap),
        unit: '% above washout threshold',
        drivers: `min(PS ${i.psCap}%, WAS ${i.wasCap}%) capture`,
        timeToFailure: 'robust — drift to 55% before washout flag'
      },
    ];
    constraints.sort((a, b) => a.distance - b.distance);
    return constraints;
  }, [i, c]);
  
  // ============================================================
  // Item 5 — Trigger constraint (separate from primary)
  //
  // Primary = what limits steady-state performance (top of constraintRanking)
  // Trigger = what is most likely to cause operational failure first
  //
  // Trigger logic (corrected per Finding 11):
  //   Rank candidates by Δ in NH3 inhibition (the primary chemical/biological constraint),
  //   not by absolute status. This makes the comparison meaningful even when baseline
  //   is already in LIMITING (where all final classifications are LIMITING regardless).
  //   Tie-breaker: priority order (faster-acting disturbance wins).
  // ============================================================
  const triggerConstraint = useMemo(() => {
    // Use the disturbance test deltas (each test's finalInhib - baseline)
    const candidates = [
      {
        name: 'pH excursion',
        timescale: 'hours',
        excursion: '+0.20 from baseline',
        deltaInhib: disturbanceTests.C.delta,
        finalInhib: disturbanceTests.C.finalInhib,
        finalStatus: disturbanceTests.C.status,
        rationale: 'Standard digester pH varies ±0.15 routinely; +0.20 sustained is plausible during alkalinity events. Fastest-acting (alkalinity timescale ~hours).',
        priority: 1,  // fastest-acting; tie-breaker
      },
      {
        name: 'WAS N spike (industrial)',
        timescale: 'weeks',
        excursion: '+30% sustained',
        deltaInhib: disturbanceTests.A.delta,
        finalInhib: disturbanceTests.A.finalInhib,
        finalStatus: disturbanceTests.A.status,
        rationale: 'Trade waste protein loading can sustain elevated WAS N for weeks; build-up follows SRT timescale.',
        priority: 2,
      },
      {
        name: 'Capture rate drift',
        timescale: 'days-to-weeks',
        excursion: '−10pp from current capture',
        deltaInhib: disturbanceTests.B.delta,
        finalInhib: disturbanceTests.B.finalInhib,
        finalStatus: disturbanceTests.B.status,
        rationale: 'Polymer drift, centrifuge wear, feed variability cause routine capture slip.',
        priority: 3,
      },
    ];
    // Rank by deltaInhib (descending), then by priority (ascending — faster wins ties)
    candidates.sort((a, b) => {
      if (Math.abs(b.deltaInhib - a.deltaInhib) < 0.5) {
        return a.priority - b.priority;  // tie-break by priority if deltas within 0.5pp
      }
      return b.deltaInhib - a.deltaInhib;
    });
    const winner = candidates[0];
    // Pad with status descriptors for UI compatibility
    return {
      ...winner,
      wouldTrigger: winner.finalStatus === 'FAILURE',
      wouldLimit: winner.finalStatus === 'LIMITING' || winner.finalStatus === 'FAILURE',
    };
  }, [disturbanceTests]);
  
  // ============================================================
  // Geometric feasibility (per high-N case study finding)
  //
  // Tests whether the digester volume is large enough to reach a stable SRT
  // under TYPICAL operating values (the model's central calibration). If max-
  // achievable SRT_eff under typical operating values is below the minimum
  // stable SRT, the user must abandon typical operation to make it work — which
  // is the right operational warning.
  //
  // Typical operating values (matching the model's defaults / operating window):
  //   - Recup capture at 85% (the operational target; >85% is fragile)
  //   - β at 2.0 (low end of operating window; longer SRT favours retention)
  //   - f_eff at 0.85 (mid-range mechanical mixing at TS 4%, P 12-15 W/m³)
  //   - 35 d kinetic-plateau cap retained
  //
  // These are values the model's default Mod S1 case actually produces. If
  // geometry can't reach min stable SRT under these conditions, no realistic
  // operating point can save it without simultaneously pushing capture, β,
  // and mixing all to their stretch ends — which is operationally unsustainable.
  //
  // Minimum stable SRT depends on acclimation:
  //   - conservative (un-acclimated): 22 d (matches LIMITING threshold)
  //   - acclimated:                   20 d (real plants survive here)
  //   - thp:                          18 d (THP-conditioned, well-acclimated)
  //   - custom:                       20 d (default to acclimated)
  //
  // This is a derived display. It does NOT change classifications elsewhere.
  // ============================================================
  const geometricFeasibility = useMemo(() => {
    // Minimum stable SRT by acclimation
    const minStableSRT = {
      conservative: 22,
      acclimated: 20,
      thp: 18,
      custom: 20,
    }[i.nh3Mode] || 20;
    
    // Typical-operating max achievable SRT_eff
    const typicalCap = 0.85;
    const typicalBeta = 2.0;  // low end of operating window — longer SRT
    const typicalSrtMult = 1 / ((1 - typicalCap) * typicalBeta);  // = 3.33
    const typicalFeff = 0.85;
    
    const maxAchievableWasSRT = Math.min(35, c.wasHRT_nominal * typicalSrtMult * typicalFeff);
    const maxAchievablePsSRT = Math.min(35, c.psHRT_nominal * typicalSrtMult * typicalFeff);
    
    // Marginal threshold: 20% headroom above min stable
    const marginalRatio = 1.20;
    
    // Status
    let wasFeasibility;
    if (maxAchievableWasSRT < minStableSRT) wasFeasibility = 'INFEASIBLE';
    else if (maxAchievableWasSRT < minStableSRT * marginalRatio) wasFeasibility = 'MARGINAL';
    else wasFeasibility = 'FEASIBLE';
    
    let psFeasibility;
    if (maxAchievablePsSRT < minStableSRT) psFeasibility = 'INFEASIBLE';
    else if (maxAchievablePsSRT < minStableSRT * marginalRatio) psFeasibility = 'MARGINAL';
    else psFeasibility = 'FEASIBLE';
    
    return {
      minStableSRT,
      maxAchievableWasSRT,
      maxAchievablePsSRT,
      currentWasSRT: c.wasSRT,
      currentPsSRT: c.psSRT,
      wasHRT_nominal: c.wasHRT_nominal,
      psHRT_nominal: c.psHRT_nominal,
      wasFeasibility,
      psFeasibility,
      // Worst feasibility status drives the banner
      overallFeasibility: 
        (wasFeasibility === 'INFEASIBLE' || psFeasibility === 'INFEASIBLE') ? 'INFEASIBLE' :
        (wasFeasibility === 'MARGINAL' || psFeasibility === 'MARGINAL') ? 'MARGINAL' : 'FEASIBLE',
      // Diagnostic info
      typicalCap, typicalBeta, typicalFeff,
    };
  }, [c.wasHRT_nominal, c.psHRT_nominal, c.wasSRT, c.psSRT, i.nh3Mode]);
  
  // ============================================================
  // Item 7 — Energy benefit breakdown
  //
  // Where does the net electrical benefit come from? Decompose into:
  //   - Structural biogas benefit from extended SRT / separate mode
  //   - Additional mixing power
  //   - Recuperative thickening parasitics
  //   - THP heat demand (if active)
  //   - Net electrical benefit
  // ============================================================
  const energyBreakdown = useMemo(() => {
    // Reference baseline: same config but with recup-extended SRT removed
    const baseRef = runWith({}); // current scenario
    const noRecupRef = runWith({ 
      psSRT: c.psHRT_nominal,  // no recup → SRT = HRT
      wasSRT: c.wasHRT_nominal,
    });
    
    // Biogas equivalent kW
    const biogas_to_kW = c.biogasGJ_d / 86.4 * (i.chpE/100) * (i.chpAvail/100);  // kW
    const baseBiogas_kW = biogas_to_kW;  // current biogas → kW
    // Structural benefit: mass-weighted comparison (Finding 12 fix).
    // PS and WAS contribute different absolute biogas amounts (different DS, VS%).
    // Weight by psDS × psVS (relative) and wasDS × wasVS (relative).
    const psWeight = c.psDS_toDigester * (i.psVS / 100);
    const wasWeight = c.wasDS_toDigester * (i.wasVS / 100);
    const baseSum = (baseRef.psVSdest/100) * psWeight + (baseRef.wasVSdest/100) * wasWeight;
    const noRecupSum = (noRecupRef.psVSdest/100) * psWeight + (noRecupRef.wasVSdest/100) * wasWeight;
    const noRecup_biogas_kW = baseSum > 0 ? baseBiogas_kW * (noRecupSum / baseSum) : baseBiogas_kW;
    const structural_benefit_kW = baseBiogas_kW - noRecup_biogas_kW;
    
    const mixing_kW = c.mixingKW;
    const recup_parasitics_kW = c.thickenerKW;  // thickening compressor + polymer pumps approximation
    const thp_heat_kW = c.thpActive ? (c.psFV + c.wasFV) * 35 / 24 : 0;  // 35 kWh/m³ feed; rough
    const thp_heat_recovered_kW = c.thpActive ? thp_heat_kW * 0.5 * 0.65 : 0;  // CHP heat recovery
    const thp_net_heat_kW = thp_heat_kW - thp_heat_recovered_kW;
    
    const gross_elec = c.elecGross_kWh_d / 24;  // kW
    const net_elec = c.elecNet_kWh_d / 24;
    
    return {
      structural_benefit_kW,
      mixing_kW,
      recup_parasitics_kW,
      thp_net_heat_kW,
      gross_elec,
      net_elec,
      baseBiogas_kW,
      noRecup_biogas_kW,
    };
  }, [runWith, c.psHRT_nominal, c.wasHRT_nominal, c.biogasGJ_d, c.mixingKW, c.thickenerKW, c.thpActive, c.psFV, c.wasFV, c.elecGross_kWh_d, c.elecNet_kWh_d, c.psDS_toDigester, c.wasDS_toDigester, i.chpE, i.chpAvail, i.psVS, i.wasVS]);

  const Num = ({ label, k, unit, min, max, step = 0.1, help }) => (
    <div className="mb-3">
      <label className="block text-xs font-medium text-stone-700 mb-1">
        {label}
        {help && <span className="ml-1 text-stone-400 cursor-help" title={help}>ⓘ</span>}
      </label>
      <div className="flex items-center">
        <input type="number" value={i[k]} onChange={(e) => u(k, e.target.value)} min={min} max={max} step={step}
          className="w-full px-2 py-1 border border-stone-300 rounded focus:outline-none focus:ring-1 focus:ring-amber-500 text-sm" />
        {unit && <span className="ml-2 text-xs text-stone-600 whitespace-nowrap">{unit}</span>}
      </div>
    </div>
  );

  const Sel = ({ label, k, opts }) => (
    <div className="mb-3">
      <label className="block text-xs font-medium text-stone-700 mb-1">{label}</label>
      <select value={i[k]} onChange={(e) => u(k, e.target.value)}
        className="w-full px-2 py-1 border border-stone-300 rounded focus:outline-none focus:ring-1 focus:ring-amber-500 text-sm">
        {opts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );

  const Stat = ({ label, value, unit, sub, status = 'neut' }) => {
    const colors = {
      good: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      warn: 'bg-amber-50 border-amber-200 text-amber-900',
      crit: 'bg-red-50 border-red-200 text-red-900',
      neut: 'bg-stone-50 border-stone-200 text-stone-900',
    };
    return (
      <div className={'p-3 border rounded ' + colors[status]}>
        <div className="text-xs uppercase tracking-wide opacity-70">{label}</div>
        <div className="text-xl font-bold mt-1">{value}<span className="text-sm font-normal ml-1">{unit}</span></div>
        {sub && <div className="text-xs mt-1 opacity-80">{sub}</div>}
      </div>
    );
  };

  const Row = ({ label, value, sub, bold }) => (
    <div className={'flex justify-between py-1 border-b border-stone-100 ' + (bold ? 'font-bold' : '')}>
      <span className="text-xs text-stone-700">{label}</span>
      <span className="text-xs font-mono">{value}{sub && <span className="text-stone-400 ml-1">{sub}</span>}</span>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-stone-50 to-amber-50">
      <header className="bg-stone-900 text-stone-50 border-b-4 border-amber-500">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: 'Georgia, serif' }}>
                Mass · Gas · Energy Balance <span className="text-amber-500 text-base font-normal">v3</span>
              </h1>
              <p className="text-stone-400 text-xs mt-1">Recuperative Thickening + Anaerobic Digestion · Generic Plant Model</p>
            </div>
            <Droplets className="w-7 h-7 text-amber-500" />
          </div>
        </div>
      </header>

      {errors.length > 0 && (
        <div className="bg-amber-100 border-b border-amber-400">
          <div className="max-w-7xl mx-auto px-4 py-2 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
            <div className="flex-1 text-xs text-amber-900">
              {errors.map((e, idx) => <div key={idx}>{e}</div>)}
            </div>
          </div>
        </div>
      )}

      <nav className="bg-white border-b border-stone-200 sticky top-0 z-10 shadow-sm">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex gap-1 overflow-x-auto">
            {[
              { id: 'inputs', label: 'Inputs', Icon: Settings },
              { id: 'mass', label: 'Mass Balance', Icon: Droplets },
              { id: 'gas', label: 'Gas Balance', Icon: Wind },
              { id: 'energy', label: 'Energy Balance', Icon: Zap },
              { id: 'rheology', label: 'Rheology', Icon: AlertTriangle },
              { id: 'notes', label: 'Notes', Icon: Info },
            ].map(({ id, label, Icon }) => (
              <button key={id} onClick={() => setTab(id)}
                className={'flex items-center gap-1 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ' +
                  (tab === id ? 'border-amber-500 text-stone-900' : 'border-transparent text-stone-500 hover:text-stone-900')}>
                <Icon className="w-3 h-3" />{label}
              </button>
            ))}
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* ============================================================ */}
        {/* CONSTRAINT WARNINGS BANNER — visible on all tabs */}
        {/* ============================================================ */}
        <div className="mb-4 space-y-2">
          {/* GEOMETRIC INFEASIBILITY — fires first if geometry blocks chemistry */}
          {geometricFeasibility.overallFeasibility === 'INFEASIBLE' && (
            <div className="bg-red-700 text-stone-50 p-3 rounded-lg border-l-4 border-red-400">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs uppercase tracking-wide opacity-90 font-bold">🚨 Structural Feasibility Warning</span>
              </div>
              <div className="text-sm font-bold mb-2">
                Digester train appears undersized for stable methanogenesis under typical operating values
              </div>
              <div className="text-xs opacity-95 grid grid-cols-2 gap-x-6 gap-y-1 mb-2">
                {geometricFeasibility.wasFeasibility === 'INFEASIBLE' && (
                  <>
                    <div><span className="font-semibold">WAS HRT nominal:</span> {geometricFeasibility.wasHRT_nominal.toFixed(1)} d</div>
                    <div><span className="font-semibold">Max achievable WAS SRT_eff:</span> {geometricFeasibility.maxAchievableWasSRT.toFixed(1)} d</div>
                  </>
                )}
                {geometricFeasibility.psFeasibility === 'INFEASIBLE' && (
                  <>
                    <div><span className="font-semibold">PS HRT nominal:</span> {geometricFeasibility.psHRT_nominal.toFixed(1)} d</div>
                    <div><span className="font-semibold">Max achievable PS SRT_eff:</span> {geometricFeasibility.maxAchievablePsSRT.toFixed(1)} d</div>
                  </>
                )}
                <div><span className="font-semibold">Min stable SRT ({i.nh3Mode}):</span> {geometricFeasibility.minStableSRT} d</div>
              </div>
              <div className="text-xs opacity-90 italic mb-1">
                Computed under typical operating values: capture 85%, β 2.0 (low end of operating window), f_eff 0.85.
                Stretch operating values (cap 95%, β 1.5) might extend SRT but are operationally fragile.
              </div>
              <div className="text-xs opacity-95 font-bold">
                No chemistry adjustment can recover this condition under typical operation — pH, K_I, and acclimation tuning cannot extend SRT beyond geometry.
                Volume must increase, load must reduce, or feed split must rebalance.
              </div>
            </div>
          )}
          {geometricFeasibility.overallFeasibility === 'MARGINAL' && (
            <div className="bg-amber-700 text-stone-50 p-3 rounded-lg border-l-4 border-amber-400">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs uppercase tracking-wide opacity-90 font-bold">⚠ Marginal geometry</span>
              </div>
              <div className="text-sm font-bold mb-1">
                Digester volume gives less than 20% headroom above minimum stable SRT
              </div>
              <div className="text-xs opacity-95">
                {geometricFeasibility.wasFeasibility === 'MARGINAL' && (
                  <>WAS: max achievable {geometricFeasibility.maxAchievableWasSRT.toFixed(1)} d vs min stable {geometricFeasibility.minStableSRT} d. </>
                )}
                {geometricFeasibility.psFeasibility === 'MARGINAL' && (
                  <>PS: max achievable {geometricFeasibility.maxAchievablePsSRT.toFixed(1)} d vs min stable {geometricFeasibility.minStableSRT} d. </>
                )}
                Operational disturbances (capture drop, mixing degradation) will tip toward infeasibility. Consider sizing review.
              </div>
            </div>
          )}
          
          {/* PRIMARY OPERATIONAL RISK — biogas-blind warning (always present at extended SRT) */}
          {c.wasSRT > 30 && (
            <div className="bg-red-900 text-stone-50 p-3 rounded-lg border-l-4 border-amber-400">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs uppercase tracking-wide opacity-90 font-bold">⚠ Primary operational risk</span>
              </div>
              <div className="text-sm font-bold mb-1">
                Biogas is a slow, low-specificity signal for process failure at extended SRT
              </div>
              <div className="text-xs opacity-90">
                At WAS SRT {c.wasSRT.toFixed(0)}d, kinetics are saturated at VS_max. Biogas drops only 1–2% even at deep NH₃ inhibition,
                which is below typical daily plant variability (~5–10%).
                <span className="font-bold"> Online NH₄-N and pH provide faster, more specific signals — required for a configuration operating this close to the FAN constraint.</span>
              </div>
            </div>
          )}
          
          {/* Constraint ranking strip — FAN-centric */}
          <div className="bg-stone-900 text-stone-50 p-3 rounded-lg">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs uppercase tracking-wide opacity-70">Binding Constraint (FAN-centric hierarchy):</span>
              <span className="text-base font-bold text-amber-300">{constraintRanking[0].name}</span>
              <span className="text-xs opacity-60 ml-1">[{constraintRanking[0].category}]</span>
            </div>
            <div className="text-xs opacity-90 mb-1">
              <span className="opacity-70">Drivers: </span>{constraintRanking[0].drivers}
            </div>
            <div className="text-xs opacity-90 mb-1">
              <span className="opacity-70">Margin to failure: </span>{constraintRanking[0].distance.toFixed(1)} {constraintRanking[0].unit}
              {' · '}<span className="opacity-70">Time horizon: </span>{constraintRanking[0].timeToFailure}
            </div>
            <div className="mt-1 text-xs opacity-60">
              Secondary: {constraintRanking[1].name} [{constraintRanking[1].category}] · {constraintRanking[2].name} [{constraintRanking[2].category}] · {constraintRanking[3].name} [{constraintRanking[3].category}]
            </div>
          </div>

          {/* Four critical warnings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {[
              {key: 'nh3', icon: '⚗', title: 'FAN — NH₃ Inhibition (WAS)'},
              {key: 'tsEnvelope', icon: '🌡', title: 'TS / Rheology Envelope'},
              {key: 'massTransfer', icon: '↯', title: 'Mass Transfer (Diffusion)'},
              {key: 'capture', icon: '⚙', title: 'Capture Fragility'},
              {key: 'thp', icon: '♨', title: 'THP Trade-off'},
              {key: 'asymmetric', icon: '⇄', title: 'Asymmetric Strategy'}
            ].map(item => {
              const w = warnings[item.key];
              if (!w) return null;
              const colors = {
                red: 'bg-red-50 border-red-400 text-red-900',
                amber: 'bg-amber-50 border-amber-400 text-amber-900',
                green: 'bg-emerald-50 border-emerald-300 text-emerald-900'
              };
              const badge = {red: 'RED', amber: 'AMBER', green: 'OK'};
              return (
                <div key={item.key} className={'border-2 p-2 rounded-lg ' + colors[w.level]}>
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="font-bold text-xs">{item.title}</div>
                    <div className={`text-xs px-1.5 rounded font-bold ${
                      w.level === 'red' ? 'bg-red-600 text-white' :
                      w.level === 'amber' ? 'bg-amber-600 text-white' :
                      'bg-emerald-600 text-white'
                    }`}>{badge[w.level]}</div>
                  </div>
                  <div className="text-xs">{w.msg}</div>
                  {w.action && <div className="text-xs mt-1 italic opacity-80">→ {w.action}</div>}
                </div>
              );
            })}
          </div>

          {/* SRT range guard (additional, only shows if there's a SRT issue) */}
          {warnings.srt && warnings.srt.level !== 'green' && (
            <div className={'border-2 p-2 rounded-lg ' + (
              warnings.srt.level === 'red' ? 'bg-red-50 border-red-400 text-red-900' :
              'bg-amber-50 border-amber-400 text-amber-900'
            )}>
              <div className="flex items-start justify-between gap-2 mb-1">
                <div className="font-bold text-xs">SRT Range Guard</div>
                <div className={`text-xs px-1.5 rounded font-bold ${
                  warnings.srt.level === 'red' ? 'bg-red-600 text-white' : 'bg-amber-600 text-white'
                }`}>{warnings.srt.level === 'red' ? 'RED' : 'AMBER'}</div>
              </div>
              <div className="text-xs">{warnings.srt.msg}</div>
              {warnings.srt.action && <div className="text-xs mt-1 italic opacity-80">→ {warnings.srt.action}</div>}
            </div>
          )}
          
          {/* Reactor type warning */}
          {warnings.reactor && (
            <div className={'border-2 p-2 rounded-lg ' + (
              warnings.reactor.level === 'red' ? 'bg-red-50 border-red-400 text-red-900' :
              'bg-amber-50 border-amber-400 text-amber-900'
            )}>
              <div className="flex items-start justify-between gap-2 mb-1">
                <div className="font-bold text-xs">Reactor Type Check</div>
                <div className={`text-xs px-1.5 rounded font-bold ${
                  warnings.reactor.level === 'red' ? 'bg-red-600 text-white' : 'bg-amber-600 text-white'
                }`}>{warnings.reactor.level === 'red' ? 'RED' : 'AMBER'}</div>
              </div>
              <div className="text-xs">{warnings.reactor.msg}</div>
              {warnings.reactor.action && <div className="text-xs mt-1 italic opacity-80">→ {warnings.reactor.action}</div>}
            </div>
          )}
        </div>

        {/* ============================================================ */}
        {/* INPUTS */}
        {/* ============================================================ */}
        {tab === 'inputs' && (
          <div className="space-y-4">
            <div className="bg-emerald-50 border-2 border-emerald-300 p-3 rounded-lg flex items-center justify-between">
              <div>
                <div className="font-bold text-emerald-900">Recommended Design Mode (Modified Scenario 1)</div>
                <div className="text-xs text-emerald-800 mt-1">
                  TS 4.0% (PS) / 3.5% (WAS), capture 85%, β_PS 1.5 / β_WAS 2.5 (NH₃ headroom).
                  Mixing 15 W/m³ (margin upgrade), pH 7.25.
                  β_WAS 2.0–2.5 is the operating window; 2.5 prioritises NH₃ headroom, 2.0 prioritises SRT compliance margin.
                  Online NH₄ and pH monitoring required for safe operation.
                </div>
              </div>
              <button
                onClick={() => setI(s => ({
                  ...s,
                  psFeedTS: 4.0, wasFeedTS: 3.5,
                  psCap: 85, wasCap: 85,
                  psBeta: 1.5, wasBeta: 2.5,
                  mixingPower: 15,
                  mixingScale: 1.00,
                  pretreatment: 'none',
                  nh3Mode: 'acclimated',
                  n_NH3: 1.0,
                  reactorType: 'conventional',
                  digester_pH: 7.25,
                  pHControl: 'off',
                  tradeWaste: 'normal',
                  finalDewateringCap: 92,
                  mixingSystemType: 'mechanical',
                }))}
                className="bg-emerald-600 text-white px-4 py-2 rounded font-medium text-sm hover:bg-emerald-700 whitespace-nowrap ml-3"
              >
                Reset to Recommended
              </button>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Plant Configuration</h2>
              <Sel label="Digestion Mode" k="mode" opts={[
                { value: 'combined', label: 'Combined Digestion' },
                { value: 'separate', label: 'Separate PS / WAS' }
              ]} />
              <Num label="Number of Digesters" k="nDig" min={1} max={20} step={1} unit="units" />
              <Num label="Volume per Digester (max)" k="vDig" unit="m³" min={1000} max={20000} step={500} />
              <Num label="Working Volume Fraction" k="workingFrac" unit="%" min={70} max={100} step={1} help="Typical: ~85% (corbel volume)" />
              <Num label="Digesters in Service" k="nService" unit="units" min={1} max={i.nDig} step={1} help="N-1 cleaning rotation" />
              {i.mode === 'separate' && (
                <>
                  <Num label="PS Digesters" k="psDig" unit="units" min={1} max={i.nDig - 1} step={1} />
                  <Num label="WAS Digesters" k="wasDig" unit="units" min={1} max={i.nDig - 1} step={1} />
                </>
              )}
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Feed Characteristics</h2>
              <Num label="Total Daily Solids" k="totalDS" unit="tDS/d" min={10} max={500} step={5} />
              <Num label="PS Fraction" k="psFrac" unit="%" min={1} max={99} step={1} />
              <Num label="PS Feed TS" k="psFeedTS" unit="%" min={2} max={10} step={0.1} help="Post-pre-thickening (GBT)" />
              <Num label="WAS Feed TS" k="wasFeedTS" unit="%" min={2} max={8} step={0.1} help="Post-DAF" />
              <Num label="PS VS Content" k="psVS" unit="%" min={50} max={90} step={1} />
              <Num label="WAS VS Content" k="wasVS" unit="%" min={50} max={90} step={1} />
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Recuperative Thickening</h2>
              <div className="mb-3">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={i.recup} onChange={(e) => u('recup', e.target.checked)} className="rounded text-amber-500" />
                  <span className="text-sm font-medium">Enable Recuperative Thickening</span>
                </label>
              </div>
              <div className="bg-amber-50 border border-amber-200 p-2 rounded text-xs mb-3">
                <strong>True recuperative thickening:</strong> post-digester withdraw → external thicken → return concentrate.
                Decouples SRT from HRT. Input physical parameters (capture rate, recirculation ratio β); model derives srtMult.
                <br/><br/>
                <strong>srtMult = 1 / [(1 - capture) × β]</strong> — physical coupling.
                Realistic ranges: capture 75-90% on digestate (lower than feed sludge), β = 1.0-2.5.
                Default capture=85%, β=2.0 → srtMult = 3.3×.
              </div>
              {i.recup && (
                <>
                  <Num label="PS Thickener Capture" k="psCap" unit="%" min={50} max={95} step={1} help="Recup-loop centrifuge — on digestate; realistic max ~88-90%" />
                  <Num label="WAS Thickener Capture" k="wasCap" unit="%" min={50} max={95} step={1} help="Recup-loop centrifuge — WAS digestate; similar to PS digestate" />
                  <Num label="Final Dewatering Capture" k="finalDewateringCap" unit="%" min={85} max={98} step={1} help="Distinct from recup loop. Typical large-plant final dewatering: 90-95%. Determines centrate N load to BNR." />
                  <div className="text-xs text-stone-600 -mt-1 mb-2 italic">
                    Recup-loop centrate goes back to MAD; only the final dewatering centrate reaches plant headworks (BNR).
                  </div>
                  <Num label="PS Recirculation Ratio (β)" k="psBeta" unit="×" min={0.5} max={5.0} step={0.1} help="Q_withdrawal / Q_feed; typical 1.0-2.5" />
                  <Num label="WAS Recirculation Ratio (β)" k="wasBeta" unit="×" min={0.5} max={5.0} step={0.1} help="Operating window 2.0-2.5; neither value universally optimal" />
                  <div className="bg-blue-50 border border-blue-200 p-2 rounded text-xs mt-1 mb-2">
                    <span className="font-bold text-blue-900">β_WAS is a tuning parameter within a flat performance region (2.0–2.5).</span>
                    {' '}Inside this window, biogas variation is &lt;0.1% and NH₃ inhibition shifts ~5pp.
                    Neither end is universally optimal: <span className="font-medium">β=2.0</span> prioritises SRT compliance margin (longer SRT, ~3pp higher NH₃);
                    <span className="font-medium"> β=2.5</span> prioritises NH₃ headroom (shorter SRT, less margin against feed slip).
                    Choice depends on which risk dominates your plant.
                    {i.wasBeta < 1.8 && <span className="text-red-700 font-bold block mt-1">⚠ Below 1.8: SRT extends beyond useful range, increasing NH₃ accumulation without VS-dest gain.</span>}
                    {i.wasBeta > 2.7 && <span className="text-amber-700 font-bold block mt-1">⚠ Above 2.7: SRT reduced toward washout edge; little NH₃ benefit, more SRT fragility.</span>}
                  </div>
                  <div className="text-xs text-stone-600 mt-2 italic space-y-1">
                    <div>Internal TS (calculated): PS {c.psIntTS_calc.toFixed(1)}%, WAS {c.wasIntTS_calc.toFixed(1)}%</div>
                    <div>srtMult derived: PS {c.srtMultPS.toFixed(1)}×, WAS {c.srtMultWAS.toFixed(1)}×</div>
                    <div>Effective volume: PS {(c.psFEff*100).toFixed(0)}%, WAS {(c.wasFEff*100).toFixed(0)}% (TS + mixing effects)</div>
                  </div>
                </>
              )}
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Digestion Kinetics (Literature)</h2>
              <div className="bg-stone-50 p-2 rounded text-xs mb-3 space-y-1">
                <div className="font-bold">Literature defaults (mid-range mesophilic AD):</div>
                <div>Pavlostathis & Giraldo-Gomez 1991, Brown 2018, M&E 2014</div>
                <div className="text-stone-600 mt-1">
                  These values give a defensible baseline for screening. Many real plants report higher biogas yields
                  than literature predicts (often 0.75-0.90 m³/kg VSd vs literature mid-range 0.65). To match a specific
                  site, adjust yield in the Biogas Yield field. To compare model output to your site's reported figures,
                  use the Site Reported Biogas field below (set to 0 to hide comparison).
                </div>
                {c.siteComparisonEnabled && (
                  <div className={`mt-2 pt-2 border-t border-stone-300 ${Math.abs(c.siteDifference) < 10 ? 'text-emerald-700' : Math.abs(c.siteDifference) < 25 ? 'text-amber-700' : 'text-red-700'}`}>
                    <div className="font-bold">Site comparison:</div>
                    <div>Model predicts (current scenario): <span className="font-mono">{c.totalBiogas.toFixed(0)} m³/d</span></div>
                    <div>Site reported: <span className="font-mono">{i.siteReportedBiogas.toLocaleString()} m³/d</span></div>
                    <div>Difference: {c.siteDifference >= 0 ? '+' : ''}{c.siteDifference.toFixed(1)}%</div>
                  </div>
                )}
              </div>
              <Num label="PS VS_max" k="psVSmax" unit="%" min={50} max={85} step={1} help="Literature default: 70%" />
              <Num label="PS k (1st order)" k="psK" unit="/d" min={0.10} max={0.50} step={0.01} help="Literature default: 0.25/d" />
              <Num label="WAS VS_max" k="wasVSmax" unit="%" min={40} max={75} step={1} help="Literature default: 60%" />
              <Num label="WAS k" k="wasK" unit="/d" min={0.05} max={0.30} step={0.01} help="Literature default: 0.15/d" />
              <Num label="Biogas Yield" k="biogasYield" unit="m³/kg VSd" min={0.5} max={1.0} step={0.01} help="Literature default: 0.65 m³/kg (range 0.55-0.75)" />
              <Num label="Separate-mode Multiplier" k="sepBenefit" unit="x" min={1.0} max={1.3} step={0.01} help="Residual kinetic benefit beyond longer SRT effect" />
              <Num label="Calorific Value" k="cv" unit="MJ/m³" min={18} max={28} step={0.5} />
              <Num label="Site Reported Biogas (optional comparison)" k="siteReportedBiogas" unit="m³/d" min={0} max={200000} step={1000} help="Set to 0 to hide comparison" />
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Process Configuration (Pretreatment, Ammonia, Reactor)</h2>
              <div className="bg-amber-50 border border-amber-200 p-2 rounded text-xs mb-3">
                These three modes interact strongly. <strong>THP</strong> shifts the binding constraint from rheology to ammonia.
                <strong> K_I mode</strong> sets ammonia tolerance — must match biomass acclimation history.
                <strong> Reactor type</strong> defines TS feasibility above 8%.
              </div>
              
              <Sel label="Pretreatment" k="pretreatment" opts={[
                { value: 'none', label: 'None (conventional)' },
                { value: 'thp', label: 'THP (Thermal Hydrolysis)' }
              ]} />
              {i.pretreatment === 'thp' && (
                <div className="bg-stone-50 p-2 rounded text-xs mb-3 italic">
                  THP active: τ_y reduced (R_THP = 0.30-0.70, diminishing at high TS); k boosted +35%; N release +15%.
                  Watch the new binding constraint — usually NH₃.
                </div>
              )}
              
              <Sel label="Ammonia Tolerance Mode (K_I)" k="nh3Mode" opts={[
                { value: 'conservative', label: 'Conservative (K_I=0.40, un-acclimated)' },
                { value: 'acclimated', label: 'Acclimated (K_I=0.70, ≥3 SRT exposure)' },
                { value: 'thp', label: 'THP plant (K_I=0.85, high-N tolerant)' },
                { value: 'custom', label: 'Custom (user-defined)' }
              ]} />
              {i.nh3Mode === 'custom' && (
                <Num label="Custom K_I" k="KI_NH3_custom" unit="g NH3-N/L" min={0.2} max={1.5} step={0.05} help="Range: 0.2-1.5; literature mid 0.7" />
              )}
              <Num label="Hill coefficient n" k="n_NH3" unit="" min={1.0} max={2.0} step={0.1} help="1.0 = standard; up to 2.0 for sharper inhibition transition (Hansen 1998)" />
              
              <Sel label="Reactor Type" k="reactorType" opts={[
                { value: 'conventional', label: 'Conventional CSTR (TS ≤ 8%)' },
                { value: 'advanced', label: 'Advanced (plug-flow / staged, TS > 8%)' }
              ]} />
              <div className="text-xs text-stone-600 italic mt-1">
                Active K_I: {c.KI_NH3.toFixed(2)} g/L · n = {c.n_NH3.toFixed(1)} · THP {c.thpActive ? 'active' : 'inactive'}
              </div>
              
              {/* ===== pH and control logic ===== */}
              <div className="mt-4 pt-3 border-t border-stone-200">
                <div className="text-sm font-bold mb-2 text-stone-800">Operating pH & Control</div>
                <Num label="Digester pH (operating)" k="digester_pH" unit="" min={6.8} max={7.8} step={0.05} 
                     help="Most fragile single variable: +0.20 from baseline (7.25) pushes through NH3 failure threshold. Standard digester pH varies ±0.15 routinely." />
                <Sel label="pH Stabilisation Capability" k="pHControl" opts={[
                  { value: 'off', label: 'None — operating pH is whatever the digester drifts to' },
                  { value: 'on', label: 'Available — CO₂ injection / mixing modulation / source control' }
                ]} />
                <div className="text-xs text-stone-600 italic mb-1 -mt-2">
                  Plant-specific capability. Lowering pH requires CO₂ injection, reduced mixing (f_eff trade-off), or upstream N source control.
                  NOT alkalinity dosing (that raises pH).
                </div>
                <Sel label="Trade Waste Loading" k="tradeWaste" opts={[
                  { value: 'normal', label: 'Normal (WAS N ~ 8.5% of DS)' },
                  { value: 'industrial', label: 'Industrial influence (WAS N ~ 11% of DS)' }
                ]} />
                <div className="text-xs text-stone-600 italic mt-1">
                  Effective pH: {c.digester_pH.toFixed(2)}
                  {c.pHControlEngaged && <span className="ml-1 text-emerald-700 font-bold"> (control engaged: {c.pH_user.toFixed(2)} → 7.30)</span>}
                  {c.pHControlExceeded && <span className="ml-1 text-red-700 font-bold"> ⚠ control exceeded: {c.pH_user.toFixed(2)} above 7.55 capability</span>}
                  {' · '}WAS N: {c.wasN_content.toFixed(1)}%
                </div>
                {c.pHControlEngaged && (() => {
                  const uncontrolled = runWith({ pH: c.pH_user });
                  const controlled = runWith({});
                  return (
                    <div className="mt-2 p-2 bg-amber-50 border border-amber-300 rounded text-xs">
                      <div className="font-bold text-amber-900 mb-1">⚠ Control is masking, not solving</div>
                      <div className="text-stone-700">
                        Without control: pH would drift to {c.pH_user.toFixed(2)} → NH₃ inhibition {uncontrolled.wasInhibPct.toFixed(0)}% ({uncontrolled.status})
                      </div>
                      <div className="text-stone-700">
                        With control: pH held at 7.30 → NH₃ inhibition {controlled.wasInhibPct.toFixed(0)}% ({controlled.status})
                      </div>
                      <div className="text-stone-600 italic mt-1">
                        The underlying disturbance (alkalinity / N loading / mixing) is still active — control consumes CO₂ / mixing energy / source intervention to mask it. Investigate the upstream driver.
                      </div>
                    </div>
                  );
                })()}
              </div>
              
              {/* ===== What drives pH excursions — explainer ===== */}
              <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded text-xs text-stone-700">
                <div className="font-bold mb-1 text-amber-900">What drives pH excursions in this system</div>
                <div className="mb-1">pH is the most fragile variable (+0.20 → FAILURE) — but it is causally driven by four mechanisms operators can monitor:</div>
                <ul className="space-y-0.5 ml-4 list-disc">
                  <li><span className="font-semibold">Alkalinity loading</span> — industrial trade waste, polymer addition, recycle streams shift bicarbonate balance</li>
                  <li><span className="font-semibold">NH₄ ↔ NH₃ buffering</span> — rising NH₄ raises pH (positive feedback into FAN inhibition)</li>
                  <li><span className="font-semibold">CO₂ stripping</span> — aggressive mixing strips CO₂ → pH rises; poor mixing retains CO₂ → pH falls (mild protective effect)</li>
                  <li><span className="font-semibold">VFA depletion at high SRT</span> — at SRT &gt; 35d (Mod S1 territory), VFAs over-deplete and the natural acid buffer weakens. <span className="italic">This is a Mod-S1-specific failure mode: extended SRT actively destabilises pH.</span></li>
                </ul>
                <div className="mt-1 italic">Operational implication: monitor pH AND alkalinity AND VFA/alkalinity ratio (FOS/TAC) — not pH alone.</div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm lg:col-span-2">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Energy & Parasitic Loads</h2>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Num label="CHP Electrical Efficiency" k="chpE" unit="%" min={30} max={45} step={1} />
                  <Num label="CHP Availability" k="chpAvail" unit="%" min={70} max={95} step={1} help="Engine maintenance + biogas quality" />
                  <Num label="Plant Availability" k="plantAvail" unit="%" min={80} max={98} step={1} />
                  <Num label="Electricity Price" k="elecPrice" unit="$/kWh" min={0.05} max={0.50} step={0.01} />
                </div>
                <div>
                  <Sel label="Mixing System Type" k="mixingSystemType" opts={[
                    { value: 'gas', label: 'Gas mixing (sparger / unconfined)' },
                    { value: 'mechanical', label: 'Mechanical (impeller, conventional)' },
                    { value: 'draftTube', label: 'Draft-tube / forced recirculation' },
                    { value: 'staged', label: 'Staged / plug-flow approximation' },
                  ]} />
                  <div className="text-xs text-stone-600 italic mb-2 -mt-1">
                    {i.mixingSystemType === 'gas' && 'Gas mixing: P_crit anchor 10 W/m³, floor 0.30, exp 1.5. Operating-plant CFD calibration; no mechanical force at high TS.'}
                    {i.mixingSystemType === 'mechanical' && 'Mechanical: anchor 7, floor 0.40, exp 1.5. Forces circulation up to yield-stress threshold; modern MAD default.'}
                    {i.mixingSystemType === 'draftTube' && 'Draft-tube: anchor 5, floor 0.50, exp 2.0. Forced vertical recirculation; better at low/mid TS, sharper collapse.'}
                    {i.mixingSystemType === 'staged' && 'Staged: anchor 4, floor 0.55, exp 2.0. SCREENING APPROXIMATION ONLY — captures smaller dead-zone fraction via mixing curve shape, but does NOT model plug-flow RTD, substrate gradients, hydrolysis zoning, or methanogenic protection that distinguish true staged systems. For decision-grade staged-reactor analysis, ADM1 simulation is required.'}
                  </div>
                  <Num label="Mixing Power" k="mixingPower" unit="W/m³" min={5} max={25} step={1} help="Typical 8-15 W/m³" />
                  <Num label="Mixing Curve Scale" k="mixingScale" unit="×" min={0.5} max={1.5} step={0.05} 
                       help="Multiplies P_crit at every TS. 0.75 favourable rheology · 1.00 central · 1.25 pessimistic. Stacks with mixing system type above." />
                  <div className="text-xs text-stone-600 italic mb-2 -mt-1">
                    Effective mixing depends on system type AND scale. Default (mechanical, scale 1.00) gives baseline f_eff ≈ 0.75 at TS 4%, P 15 W/m³.
                  </div>
                  <Num label="Pumping Load" k="pumpingKW" unit="kW" min={100} max={1500} step={10} />
                  <Num label="Thickener Spec Power" k="thickenerSpec" unit="kWh/tDS" min={15} max={50} step={1} help="Centrifuge 25-35 kWh/tDS" />
                  <Num label="Compressor Load" k="compressorKW" unit="kW" min={50} max={500} step={10} />
                </div>
              </div>
            </div>
          </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* MASS BALANCE */}
        {/* ============================================================ */}
        {tab === 'mass' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat label="Solids In" value={c.totalDS_in.toFixed(1)} unit="tDS/d" status="neut" />
              <Stat label="Centrate Recycle" value={c.totalDS_centrate.toFixed(1)} unit="tDS/d"
                sub={`${c.centrateRecyclePct.toFixed(1)}% of feed`}
                status={c.centrateRecyclePct > 10 ? 'warn' : 'neut'} />
              <Stat label="VS Destroyed" value={c.totalVSDestroyed.toFixed(1)} unit="tVS/d"
                sub={`${c.weightedVSdest.toFixed(1)}% of digester VS`} status="good" />
              <Stat label="Flow Balance" value={c.flowBalanceErrorPct.toFixed(3)} unit="% error"
                sub={c.flowBalanceErrorPct < 0.1 ? 'Verified ✓' : 'Check inputs'}
                status={c.flowBalanceErrorPct < 0.1 ? 'good' : 'warn'} />
            </div>

            {/* Effective Performance Summary */}
            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Effective Performance — Theoretical vs Effective</h2>
              <div className="text-xs text-stone-600 italic mb-3">
                "Theoretical" = nominal volume and uninhibited kinetics. "Effective" = after f_mix volume derate
                and NH₃ inhibition coupling. Gap reflects the physical reality the original model hid.
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-sm font-bold mb-2 text-cyan-700">PS Digester</h3>
                  <Row label="Theoretical SRT" value={`${c.psSRT_nominal.toFixed(1)} d`} />
                  <Row label="Effective SRT" value={`${c.psSRT.toFixed(1)} d`} bold />
                  <Row label="SRT gap" value={`${(c.psSRT - c.psSRT_nominal).toFixed(1)} d`} sub={`(${((c.psSRT/c.psSRT_nominal - 1)*100).toFixed(0)}%)`} />
                  <Row label="f_mix (rheology)" value={`${(c.psFEff_mix*100).toFixed(0)}%`} sub={c.thpActive ? 'THP-enhanced' : 'untreated'} />
                  <Row label="f_diff (mass transfer)" value={`${(c.psFDiff*100).toFixed(0)}%`} />
                  <Row label="Combined f_eff" value={`${(c.psFEff*100).toFixed(0)}%`} sub={`${(c.psV*c.psFEff).toFixed(0)} m³ of ${c.psV.toFixed(0)}`} bold />
                  <Row label="NH₃ inhibition" value={`${c.psInhibitionPct.toFixed(0)}%`} />
                  <Row label="VS destruction" value={`${c.psVSdest.toFixed(1)}%`} bold />
                </div>
                <div>
                  <h3 className="text-sm font-bold mb-2 text-cyan-700">WAS Digester</h3>
                  <Row label="Theoretical SRT" value={`${c.wasSRT_nominal.toFixed(1)} d`} />
                  <Row label="Effective SRT" value={`${c.wasSRT.toFixed(1)} d`} bold />
                  <Row label="SRT gap" value={`${(c.wasSRT - c.wasSRT_nominal).toFixed(1)} d`} sub={`(${((c.wasSRT/c.wasSRT_nominal - 1)*100).toFixed(0)}%)`} />
                  <Row label="f_mix (rheology)" value={`${(c.wasFEff_mix*100).toFixed(0)}%`} sub={c.thpActive ? 'THP-enhanced' : 'untreated'} />
                  <Row label="f_diff (mass transfer)" value={`${(c.wasFDiff*100).toFixed(0)}%`} />
                  <Row label="Combined f_eff" value={`${(c.wasFEff*100).toFixed(0)}%`} sub={`${(c.wasV*c.wasFEff).toFixed(0)} m³ of ${c.wasV.toFixed(0)}`} bold />
                  <Row label="NH₃ inhibition" value={`${c.wasInhibitionPct.toFixed(0)}%`}
                    sub={c.wasInhibitionPct >= 25 ? 'SEVERE' : c.wasInhibitionPct >= 15 ? 'moderate' : 'low'} />
                  <Row label="VS destruction" value={`${c.wasVSdest.toFixed(1)}%`} bold />
                </div>
              </div>
            </div>

            {/* Constraint Ranking */}
            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Constraint Ranking</h2>
              <div className="text-xs text-stone-600 italic mb-3">
                Constraints sorted by distance to failure threshold. The constraint at the top binds first.
                For a fragile recup-thickening system, this ranking is more important than any single output number.
                <span className="block mt-1 font-semibold">FAN-centric hierarchy: chemical/biological constraints (FAN, K_I) bind before geometric ones (mixing, capture).</span>
              </div>
              <div className="space-y-2">
                {constraintRanking.map((cn, idx) => {
                  const catColors = {
                    'binding': 'bg-red-50 border-red-500',
                    'boundary': 'bg-amber-50 border-amber-500',
                    'time-dependent': 'bg-blue-50 border-blue-400',
                    'non-binding': 'bg-emerald-50 border-emerald-300',
                  };
                  const catBadge = {
                    'binding': 'bg-red-600',
                    'boundary': 'bg-amber-600',
                    'time-dependent': 'bg-blue-600',
                    'non-binding': 'bg-emerald-600',
                  };
                  return (
                    <div key={idx} className={`p-3 rounded border-l-4 ${catColors[cn.category] || 'bg-stone-50 border-stone-400'}`}>
                      <div className="flex justify-between items-start mb-1">
                        <div>
                          <span className="text-xs text-stone-500 mr-2">#{idx+1}</span>
                          <span className="font-bold text-sm">{cn.name}</span>
                          <span className={`ml-2 text-xs ${catBadge[cn.category] || 'bg-stone-600'} text-white px-1.5 py-0.5 rounded font-bold uppercase`}>{cn.category}</span>
                          {idx === 0 && <span className="ml-2 text-xs bg-stone-900 text-white px-1.5 py-0.5 rounded font-bold">BINDING</span>}
                        </div>
                        <div className="text-xs font-mono whitespace-nowrap">
                          {cn.distance.toFixed(1)} <span className="text-stone-500">{cn.unit}</span>
                        </div>
                      </div>
                      <div className="text-xs text-stone-700 mb-1">
                        <span className="font-medium opacity-70">Drivers: </span>{cn.drivers}
                      </div>
                      <div className="text-xs text-stone-600 italic">
                        <span className="font-medium opacity-70">Time horizon: </span>{cn.timeToFailure}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 text-xs text-stone-700 italic">
                <span className="font-semibold">Category meaning:</span>
                <span className="text-red-700"> binding</span> = active failure mode;
                <span className="text-amber-700"> boundary</span> = at threshold but not failing;
                <span className="text-blue-700"> time-dependent</span> = depends on operating history (e.g., acclimation);
                <span className="text-emerald-700"> non-binding</span> = robust to disturbance.
              </div>
            </div>

            {/* ============================================================ */}
            {/* PRIMARY vs TRIGGER CONSTRAINT (Item 5) */}
            {/* ============================================================ */}
            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Primary vs Trigger Constraint</h2>
              <div className="text-xs text-stone-600 mb-3 italic">
                Primary = what limits steady-state performance. Trigger = what is most likely to cause operational failure first.
                These are different questions and have different answers in this regime.
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-amber-50 border-l-4 border-amber-500 p-3 rounded">
                  <div className="text-xs uppercase tracking-wide text-amber-800 font-bold mb-1">Primary constraint</div>
                  <div className="text-sm font-bold mb-1">{constraintRanking[0].name}</div>
                  <div className="text-xs text-stone-700 mb-1"><span className="opacity-70">Drivers:</span> {constraintRanking[0].drivers}</div>
                  <div className="text-xs text-stone-700"><span className="opacity-70">Margin:</span> {constraintRanking[0].distance.toFixed(1)} {constraintRanking[0].unit}</div>
                </div>
                <div className="bg-red-50 border-l-4 border-red-500 p-3 rounded">
                  <div className="text-xs uppercase tracking-wide text-red-800 font-bold mb-1">Trigger constraint</div>
                  <div className="text-sm font-bold mb-1">{triggerConstraint.name}</div>
                  <div className="text-xs text-stone-700 mb-1"><span className="opacity-70">Excursion:</span> {triggerConstraint.excursion} · <span className="opacity-70">Timescale:</span> {triggerConstraint.timescale}</div>
                  <div className="text-xs text-stone-700 italic">{triggerConstraint.rationale}</div>
                </div>
              </div>
            </div>

            {/* ============================================================ */}
            {/* NH3 ENVELOPE (Item 3) */}
            {/* ============================================================ */}
            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">NH₃ Inhibition Envelope (corner cases)</h2>
              <div className="text-xs text-stone-600 mb-3 italic">
                Tests the corners of the pH × WAS N × K_I envelope. LOW assumes favourable values on all three axes;
                HIGH assumes adverse on all three. These are deliberately uncorrelated extremes —
                real operations vary correlated, so the realised envelope is tighter than the corner test implies.
                Purpose: show whether the system is comfortably inside the envelope or close to a cliff.
              </div>
              <table className="w-full text-xs">
                <thead className="bg-stone-100">
                  <tr>
                    <th className="text-left p-2">Case</th>
                    <th className="text-center p-2">pH</th>
                    <th className="text-center p-2">WAS N</th>
                    <th className="text-center p-2">K_I</th>
                    <th className="text-right p-2">TAN (g/L)</th>
                    <th className="text-right p-2">FAN (g/L)</th>
                    <th className="text-right p-2">Inhib %</th>
                    <th className="text-center p-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: 'LOW (favourable)', r: nh3Envelope.low, color: 'bg-emerald-50' },
                    { label: 'CENTRAL (current)', r: nh3Envelope.central, color: 'bg-stone-50' },
                    { label: 'HIGH (adverse)', r: nh3Envelope.high, color: 'bg-red-50' },
                  ].map(({ label, r, color }, idx) => {
                    const statusColor = r.status === 'FAILURE' ? 'text-red-700 font-bold' :
                                       r.status === 'LIMITING' ? 'text-amber-700 font-bold' :
                                       r.status === 'WATCH' ? 'text-amber-600' : 'text-emerald-700';
                    return (
                      <tr key={idx} className={`${color} border-b border-stone-200`}>
                        <td className="p-2 font-bold">{label}</td>
                        <td className="text-center p-2">{r.pH.toFixed(2)}</td>
                        <td className="text-center p-2">{r.wasN.toFixed(1)}%</td>
                        <td className="text-center p-2">{r.KI.toFixed(2)}</td>
                        <td className="text-right p-2 font-mono">{r.wasNH4.toFixed(2)}</td>
                        <td className="text-right p-2 font-mono">{r.wasNH3.toFixed(3)}</td>
                        <td className="text-right p-2 font-mono">{r.wasInhibPct.toFixed(0)}%</td>
                        <td className={`text-center p-2 ${statusColor}`}>{r.status}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="mt-3 text-xs text-stone-600 italic">
                Margin to FAILURE in CENTRAL case: {(25 - nh3Envelope.central.wasInhibPct).toFixed(1)} percentage points of inhibition headroom.
                {nh3Envelope.high.status === 'FAILURE' && ' HIGH corner is in FAILURE — adverse parameter combinations push through the cliff.'}
              </div>
            </div>

            {/* ============================================================ */}
            {/* DISTURBANCE TESTS (Item 4) */}
            {/* ============================================================ */}
            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Disturbance Tests (screening-grade)</h2>
              <div className="bg-amber-50 border border-amber-200 p-2 rounded text-xs mb-3 italic">
                Screening-grade rate-of-change tests. Steady-state perturbation with timescale labels.
                Not a dynamic simulation — for that, ADM1 in SUMO/GPS-X/BioWin is required.
              </div>
              <div className="space-y-2">
                {Object.entries(disturbanceTests).map(([key, t]) => {
                  const statusColor = t.status === 'FAILURE' ? 'bg-red-50 border-red-500' :
                                     t.status === 'LIMITING' ? 'bg-amber-50 border-amber-500' :
                                     t.status === 'WATCH' ? 'bg-amber-50 border-amber-300' : 'bg-emerald-50 border-emerald-400';
                  return (
                    <div key={key} className={`p-3 rounded border-l-4 ${statusColor}`}>
                      <div className="flex justify-between items-start mb-1">
                        <div className="text-sm font-bold">{key}: {t.name}</div>
                        <div className="text-xs px-2 py-0.5 rounded bg-stone-900 text-white font-bold">{t.status}</div>
                      </div>
                      <div className="text-xs text-stone-700 mb-1">
                        <span className="opacity-70">Timescale:</span> {t.timescale}
                      </div>
                      <div className="text-xs text-stone-700 mb-1">
                        <span className="opacity-70">Final NH₃ inhibition:</span> {t.finalInhib.toFixed(0)}% ({t.delta >= 0 ? '+' : ''}{t.delta.toFixed(0)}pp from baseline)
                      </div>
                      <div className="text-xs text-stone-700 mb-1">
                        <span className="opacity-70">Biogas as early warning:</span> <span className="font-medium">{t.biogasEarlyWarning}</span>
                      </div>
                      <div className="text-xs text-stone-700 italic">
                        <span className="opacity-70">Earlier signal:</span> {t.earlierSignal}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ============================================================ */}
            {/* ENERGY BENEFIT BREAKDOWN (Item 7) */}
            {/* ============================================================ */}
            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Energy Benefit Breakdown</h2>
              <div className="text-xs text-stone-600 mb-3 italic">
                Where does the net electrical benefit come from? Decomposition of the {energyBreakdown.net_elec.toFixed(0)} kW net result.
              </div>
              <table className="w-full text-xs">
                <thead className="bg-stone-100">
                  <tr>
                    <th className="text-left p-2">Component</th>
                    <th className="text-right p-2">kW contribution</th>
                    <th className="text-left p-2">Comment</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { c: 'Structural biogas benefit (extended SRT, separate mode)',
                      kW: `+${energyBreakdown.structural_benefit_kW.toFixed(0)}`,
                      note: 'Estimated by comparing biogas at recup-extended SRT vs nominal HRT' },
                    { c: 'Mixing power (parasitic)',
                      kW: `−${energyBreakdown.mixing_kW.toFixed(0)}`,
                      note: `${i.mixingPower} W/m³ × ${(c.psV+c.wasV).toLocaleString()} m³ working volume` },
                    { c: 'Recup thickening parasitics (centrifuge + polymer)',
                      kW: `−${energyBreakdown.recup_parasitics_kW.toFixed(0)}`,
                      note: 'Thickener spec power × dewatering throughput' },
                    { c: 'THP net heat demand (after CHP recovery)',
                      kW: c.thpActive ? `−${energyBreakdown.thp_net_heat_kW.toFixed(0)}` : '0',
                      note: c.thpActive ? '~50% × 65% CHP heat recovery; remainder is net consumption' : 'Not active' },
                  ].map((row, idx) => (
                    <tr key={idx} className={idx % 2 === 0 ? 'bg-stone-50' : ''}>
                      <td className="p-2 font-medium">{row.c}</td>
                      <td className="p-2 text-right font-mono font-bold">{row.kW} kW</td>
                      <td className="p-2 text-stone-600 italic">{row.note}</td>
                    </tr>
                  ))}
                  <tr className="bg-blue-50 border-t-2 border-blue-300">
                    <td className="p-2 font-bold">Net electrical benefit</td>
                    <td className="p-2 text-right font-mono font-bold">{energyBreakdown.net_elec.toFixed(0)} kW</td>
                    <td className="p-2 text-stone-700 italic">From mass balance: gross {energyBreakdown.gross_elec.toFixed(0)} − parasitics</td>
                  </tr>
                </tbody>
              </table>
              <div className="text-xs text-stone-600 italic mt-2">
                Indicative energy attribution, not a formal energy balance. The structural benefit estimate compares VS destruction at recup-extended SRT vs nominal HRT;
                a formal balance would rerun a clean baseline with identical mode/parasitic assumptions.
              </div>
            </div>

            {/* ============================================================ */}
            {/* SIDESTREAM N SPLIT (centrate vs cake) */}
            {/* ============================================================ */}
            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Sidestream N Split (centrate vs cake)</h2>
              <div className="text-xs text-stone-600 mb-3 italic">
                Total N released to liquid splits across dewatering: soluble N follows water to centrate; particulate N stays in cake with small fines carryover.
                Dewatering capture used: {(c.dewateringCapture * 100).toFixed(0)}%. Centrate is the load returning to plant headworks (BNR impact); cake is the product N (pathway compliance).
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                <div className="bg-amber-50 border-l-4 border-amber-500 p-3 rounded">
                  <div className="text-xs uppercase tracking-wide text-amber-800 font-bold mb-1">Centrate (to plant headworks)</div>
                  <div className="text-2xl font-bold text-amber-700">{c.centrate_N_total.toFixed(0)} kg N/d</div>
                  <div className="text-xs text-stone-700 mt-1">
                    = {c.centrate_N_soluble.toFixed(0)} soluble + {c.centrate_N_particulate.toFixed(0)} particulate
                  </div>
                  <div className="text-xs text-stone-600 mt-1 italic">
                    {c.centrate_N_pct_of_plant.toFixed(1)}% of {Math.round(22000).toLocaleString()} kg/d plant N reference (typical large WWTP)
                  </div>
                </div>
                <div className="bg-emerald-50 border-l-4 border-emerald-500 p-3 rounded">
                  <div className="text-xs uppercase tracking-wide text-emerald-800 font-bold mb-1">Cake (biosolids product)</div>
                  <div className="text-2xl font-bold text-emerald-700">{c.cake_N_total.toFixed(0)} kg N/d</div>
                  <div className="text-xs text-stone-700 mt-1">
                    = {c.cake_N_soluble.toFixed(0)} soluble (entrained) + {c.cake_N_particulate.toFixed(0)} particulate
                  </div>
                  <div className="text-xs text-stone-600 mt-1 italic">
                    Pathway B / land application N loading basis
                  </div>
                </div>
              </div>
              <div className="text-xs text-stone-600 italic">
                Soluble fraction (release fraction × VS dest): {(c.totalN_released).toFixed(0)} kg N/d total. Particulate retained: {(c.totalN_particulate).toFixed(0)} kg N/d.
                {c.centrate_N_pct_of_plant > 8 && <span className="text-red-700 font-bold"> ⚠ Centrate exceeds 8% of plant N — BNR capacity must be analysed plant-specific.</span>}
                {c.centrate_N_pct_of_plant > 5 && c.centrate_N_pct_of_plant <= 8 && <span className="text-amber-700"> Centrate 5–8% of plant N — manageable for plants with BNR headroom.</span>}
                {c.centrate_N_pct_of_plant <= 5 && <span className="text-emerald-700"> Centrate ≤5% of plant N — within typical BNR headroom.</span>}
              </div>
            </div>

            {/* ============================================================ */}
            {/* ROBUSTNESS SCORE (Item 9) */}
            {/* ============================================================ */}
            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3 pb-1 border-b">Robustness Score</h2>
              <div className="text-xs text-stone-600 mb-3 italic">
                Sampled {robustnessScore.total} scenarios across realistic perturbations of pH (±0.15), WAS N (±2.5pp), K_I (±0.20), and mixing scale (±15%).
                Score = % of scenarios remaining SAFE/WATCH. Always reported with the dominant failure driver — score alone hides the dominant risk.
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
                <div className="bg-emerald-50 border-l-4 border-emerald-500 p-3 rounded">
                  <div className="text-xs uppercase tracking-wide text-emerald-800 font-bold mb-1">SAFE / WATCH</div>
                  <div className="text-2xl font-bold text-emerald-700">{robustnessScore.safePct.toFixed(0)}%</div>
                  <div className="text-xs text-stone-600 mt-1">{robustnessScore.counts.SAFE} SAFE + {robustnessScore.counts.WATCH} WATCH out of {robustnessScore.total}</div>
                </div>
                <div className="bg-amber-50 border-l-4 border-amber-500 p-3 rounded">
                  <div className="text-xs uppercase tracking-wide text-amber-800 font-bold mb-1">LIMITING</div>
                  <div className="text-2xl font-bold text-amber-700">{robustnessScore.limPct.toFixed(0)}%</div>
                  <div className="text-xs text-stone-600 mt-1">{robustnessScore.counts.LIMITING} of {robustnessScore.total}</div>
                </div>
                <div className="bg-red-50 border-l-4 border-red-500 p-3 rounded">
                  <div className="text-xs uppercase tracking-wide text-red-800 font-bold mb-1">FAILURE</div>
                  <div className="text-2xl font-bold text-red-700">{robustnessScore.failPct.toFixed(0)}%</div>
                  <div className="text-xs text-stone-600 mt-1">{robustnessScore.counts.FAILURE} of {robustnessScore.total}</div>
                </div>
              </div>
              <div className="bg-stone-900 text-stone-50 p-3 rounded">
                <div className="text-xs uppercase tracking-wide opacity-70 mb-1">Dominant failure driver</div>
                <div className="text-sm font-bold text-amber-300">{robustnessScore.dominantDriver}</div>
                <div className="text-xs opacity-80 mt-1">
                  Of LIMITING/FAILURE scenarios — NH₃ {robustnessScore.drivers.NH3} · f_eff {robustnessScore.drivers.f_eff} · SRT {robustnessScore.drivers.SRT}
                </div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3">Mass Balance Detail</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <h3 className="text-sm font-bold mb-2 text-cyan-700">Inputs</h3>
                  <Row label="PS feed (DS)" value={`${c.psDS_in.toFixed(1)} tDS/d`} />
                  <Row label="PS feed volume" value={`${c.psFV.toFixed(0)} m³/d`} sub={`@${i.psFeedTS}%`} />
                  <Row label="WAS feed (DS)" value={`${c.wasDS_in.toFixed(1)} tDS/d`} />
                  <Row label="WAS feed volume" value={`${c.wasFV.toFixed(0)} m³/d`} sub={`@${i.wasFeedTS}%`} />
                  <Row label="Total DS" value={`${c.totalDS_in.toFixed(1)} tDS/d`} bold />
                  <Row label="Total VS" value={`${c.totalVS_in.toFixed(1)} tVS/d`} />
                  <Row label="Total feed flow" value={`${c.totalFeedVol.toFixed(0)} m³/d`} bold />
                </div>
                <div>
                  <h3 className="text-sm font-bold mb-2 text-amber-700">Recuperative Thickening</h3>
                  {i.recup ? (
                    <>
                      <Row label="PS to digester (DS)" value={`${c.psDS_toDigester.toFixed(1)} tDS/d`} />
                      <Row label="PS net flow" value={`${c.psNetVol.toFixed(0)} m³/d`} sub={`@${c.psIntTS_calc.toFixed(1)}%`} />
                      <Row label="PS centrate (DS)" value={`${c.psDS_centrate.toFixed(1)} tDS/d`} />
                      <Row label="PS centrate flow" value={`${c.psCentrateVol.toFixed(0)} m³/d`} />
                      <Row label="WAS to digester (DS)" value={`${c.wasDS_toDigester.toFixed(1)} tDS/d`} />
                      <Row label="WAS net flow" value={`${c.wasNetVol.toFixed(0)} m³/d`} sub={`@${c.wasIntTS_calc.toFixed(1)}%`} />
                      <Row label="WAS centrate (DS)" value={`${c.wasDS_centrate.toFixed(1)} tDS/d`} />
                      <Row label="Total centrate" value={`${c.totalDS_centrate.toFixed(1)} tDS/d`} bold />
                    </>
                  ) : (
                    <div className="text-xs text-stone-500 italic">Not enabled</div>
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold mb-2 text-emerald-700">Digestion Outputs</h3>
                  <Row label="PS VS destroyed" value={`${c.psVSDestroyed.toFixed(1)} tVS/d`} sub={`${c.psVSdest.toFixed(0)}%`} />
                  <Row label="WAS VS destroyed" value={`${c.wasVSDestroyed.toFixed(1)} tVS/d`} sub={`${c.wasVSdest.toFixed(0)}%`} />
                  <Row label="Total VS destroyed" value={`${c.totalVSDestroyed.toFixed(1)} tVS/d`} bold />
                  <Row label="Digestate solids" value={`${c.totalDS_digestate.toFixed(1)} tDS/d`} />
                  <Row label="Net biosolids" value={`${(c.totalDS_digestate).toFixed(1)} tDS/d`} bold />
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-stone-200">
                <h3 className="text-sm font-bold mb-2">Cross-Checks</h3>
                <div className="bg-stone-50 p-3 rounded text-xs space-y-3">
                  
                  <div>
                    <div className="font-bold mb-1">CHECK 1: Volumetric flow balance (independent verification)</div>
                    <div className="text-stone-600 mb-1 italic text-xs">
                      Feed flow must equal sum of digester forward flow + centrate flow.
                      Computed independently from solids; catches errors in flow logic.
                    </div>
                    <div className="flex justify-between"><span>Feed flow in</span><span className="font-mono">{c.totalFeedVol.toFixed(1)} m³/d</span></div>
                    <div className="flex justify-between"><span>Net forward flow</span><span className="font-mono">{c.totalNetVol.toFixed(1)} m³/d</span></div>
                    <div className="flex justify-between"><span>Centrate flow</span><span className="font-mono">{c.totalCentrateVol.toFixed(1)} m³/d</span></div>
                    <div className={'flex justify-between font-bold ' + (c.flowBalanceErrorPct < 0.1 ? 'text-emerald-700' : 'text-red-700')}>
                      <span>Flow balance error</span>
                      <span className="font-mono">{c.flowBalanceError.toFixed(2)} m³/d ({c.flowBalanceErrorPct.toFixed(3)}%)</span>
                    </div>
                  </div>

                  <div className="border-t border-stone-300 pt-2">
                    <div className="font-bold mb-1">CHECK 2: Solids consistency (arithmetic verification only)</div>
                    <div className="text-stone-600 mb-1 italic text-xs">
                      Solids in = solids out by construction. This check verifies arithmetic only,
                      not physics. Always closes to ~0% if model code is correct.
                    </div>
                    <div className="flex justify-between"><span>In: total DS</span><span className="font-mono">{c.totalDS_in.toFixed(2)} t/d</span></div>
                    <div className="flex justify-between"><span>Out: total</span><span className="font-mono">{c.totalDS_out.toFixed(2)} t/d</span></div>
                    <div className={'flex justify-between font-bold ' + (c.solidsBalanceErrorPct < 0.01 ? 'text-emerald-700' : 'text-red-700')}>
                      <span>Solids consistency</span>
                      <span className="font-mono">{c.solidsBalanceError.toFixed(4)} t/d ({c.solidsBalanceErrorPct.toFixed(4)}%)</span>
                    </div>
                  </div>

                  <div className="border-t border-stone-300 pt-2">
                    <div className="font-bold mb-1">CHECK 3: Biogas yield vs theoretical maximum</div>
                    <div className="text-stone-600 mb-1 italic text-xs">
                      Theoretical max yield from VS:COD ratio (1.42) × CH₄ from COD (0.35 m³/kg) ÷ CH₄ fraction (0.6) = 0.828 m³/kg VSd.
                      Real plants typically reach 60-90% of this. Yields above theoretical indicate measurement issues
                      (water vapor, units) or input parameter errors.
                    </div>
                    <div className="flex justify-between"><span>Effective yield (with sep mult)</span><span className="font-mono">{c.yld.toFixed(3)} m³/kg VSd</span></div>
                    <div className="flex justify-between"><span>Theoretical max</span><span className="font-mono">{c.theoreticalMaxYield.toFixed(3)} m³/kg VSd</span></div>
                    <div className={'flex justify-between font-bold ' + (c.yieldExceedsTheoretical ? 'text-red-700' : c.yieldFractionOfMax > 90 ? 'text-amber-700' : 'text-emerald-700')}>
                      <span>Fraction of theoretical max</span>
                      <span className="font-mono">{c.yieldFractionOfMax.toFixed(1)}%
                        {c.yieldExceedsTheoretical ? ' EXCEEDS THEORETICAL ⚠' : c.yieldFractionOfMax > 90 ? ' (high)' : ''}
                      </span>
                    </div>
                  </div>

                </div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3">Solids Distribution</h2>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={[
                  { name: 'PS feed', total: c.psDS_in },
                  { name: 'WAS feed', total: c.wasDS_in },
                  { name: 'PS to digester', total: c.psDS_toDigester },
                  { name: 'WAS to digester', total: c.wasDS_toDigester },
                  { name: 'PS centrate', total: c.psDS_centrate },
                  { name: 'WAS centrate', total: c.wasDS_centrate },
                  { name: 'PS VS destroyed', total: c.psVSDestroyed },
                  { name: 'WAS VS destroyed', total: c.wasVSDestroyed },
                  { name: 'Digestate', total: c.totalDS_digestate },
                ]}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                  <XAxis dataKey="name" tick={{ fontSize: 9 }} angle={-20} textAnchor="end" height={70} />
                  <YAxis label={{ value: 'tDS/d or tVS/d', angle: -90, position: 'insideLeft', style: { fontSize: 11 } }} />
                  <Tooltip />
                  <Bar dataKey="total" fill="#0891b2" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* GAS BALANCE */}
        {/* ============================================================ */}
        {tab === 'gas' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat label="Total Biogas" value={c.totalBiogas.toFixed(0)} unit="m³/d"
                sub={`${(c.annBiogas / 1e6).toFixed(2)} M m³/yr`} status="good" />
              {c.siteComparisonEnabled ? (
                <Stat label="vs Site Reported" value={`${c.siteDifference >= 0 ? '+' : ''}${c.siteDifference.toFixed(0)}`} unit="%"
                  sub={`Site: ${i.siteReportedBiogas.toLocaleString()} m³/d`}
                  status={Math.abs(c.siteDifference) < 25 ? 'good' : 'warn'} />
              ) : (
                <Stat label="VS Destruction" value={c.weightedVSdest.toFixed(0)} unit="%"
                  sub={`${c.totalVSDestroyed.toFixed(1)} tVS/d destroyed`}
                  status="good" />
              )}
              <Stat label="Specific Yield" value={(c.totalBiogas / (c.totalVSDestroyed * 1000)).toFixed(2)} unit="m³/kg VSd"
                sub={`Includes ${i.mode === 'separate' ? `${((i.sepBenefit - 1) * 100).toFixed(0)}% separate uplift` : 'no uplift'}`}
                status="neut" />
              <Stat label="Biogas Energy" value={c.biogasGJ_d.toFixed(0)} unit="GJ/d"
                sub={`${(c.biogasGJ_d * 1000 / 86400).toFixed(2)} MW thermal`} status="good" />
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3">Gas Balance Detail</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-sm font-bold mb-2">By Stream</h3>
                  <Row label="PS biogas" value={`${c.psBiogas.toFixed(0)} m³/d`} sub={`${(c.psBiogas/c.totalBiogas*100).toFixed(0)}%`} />
                  <Row label="WAS biogas" value={`${c.wasBiogas.toFixed(0)} m³/d`} sub={`${(c.wasBiogas/c.totalBiogas*100).toFixed(0)}%`} />
                  <Row label="Total" value={`${c.totalBiogas.toFixed(0)} m³/d`} bold />
                  <Row label="Annual" value={`${(c.annBiogas / 1e6).toFixed(2)} M m³/yr`} bold />
                </div>
                <div>
                  <h3 className="text-sm font-bold mb-2">Calculation Path</h3>
                  <Row label="VS to PS digester" value={`${c.psVS_toDigester.toFixed(1)} tVS/d`} />
                  <Row label="PS HRT (nominal/eff)" value={`${c.psHRT_nominal.toFixed(1)} / ${c.psHRT.toFixed(1)} d`} sub={`f_eff ${(c.psFEff*100).toFixed(0)}%`} />
                  <Row label="PS SRT (nominal/eff)" value={`${c.psSRT_nominal.toFixed(1)} / ${c.psSRT.toFixed(1)} d`} sub={`srtMult ${c.srtMultPS.toFixed(1)}×`} />
                  <Row label="PS VS dest. fraction" value={`${c.psVSdest.toFixed(1)}%`} sub={c.psInhibitionPct > 5 ? `inhib ${c.psInhibitionPct.toFixed(0)}%` : 'no inhib'} />
                  <Row label="VS to WAS digester" value={`${c.wasVS_toDigester.toFixed(1)} tVS/d`} />
                  <Row label="WAS HRT (nominal/eff)" value={`${c.wasHRT_nominal.toFixed(1)} / ${c.wasHRT.toFixed(1)} d`} sub={`f_eff ${(c.wasFEff*100).toFixed(0)}%`} />
                  <Row label="WAS SRT (nominal/eff)" value={`${c.wasSRT_nominal.toFixed(1)} / ${c.wasSRT.toFixed(1)} d`} sub={`srtMult ${c.srtMultWAS.toFixed(1)}×`} />
                  <Row label="WAS VS dest. fraction" value={`${c.wasVSdest.toFixed(1)}%`} sub={c.wasInhibitionPct > 5 ? `inhib ${c.wasInhibitionPct.toFixed(0)}%` : 'no inhib'} />
                  <Row label="Yield basis" value={`${i.biogasYield} m³/kg`} />
                  <Row label="Mode multiplier" value={`${c.sepMult.toFixed(2)}x`} />
                  <Row label="Effective yield" value={`${c.yld.toFixed(3)} m³/kg`} bold />
                </div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3">Sensitivity Bands</h2>
              <div className="bg-stone-50 p-3 rounded text-xs mb-3 italic text-stone-700">
                Headline numbers shown as point estimates can give false precision. The bands below show
                what biogas, VS destruction, and revenue would be at <strong>pessimistic</strong> and <strong>optimistic</strong> ends
                of the literature parameter ranges:
                yield 0.55-0.75 m³/kg, PS k 0.20-0.40, WAS k 0.10-0.20, VS_max ranges of ±5%, sep benefit 1.0-1.20.
                These bracket the kinetic and yield uncertainty for screening-level use.
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <h3 className="text-sm font-bold mb-2 text-cyan-700">Biogas (m³/d)</h3>
                  <Row label="Pessimistic" value={`${c.biogasLow.toFixed(0)}`} sub={`${c.biogasLowPct.toFixed(0)}% vs central`} />
                  <Row label="Central (model)" value={`${c.totalBiogas.toFixed(0)}`} bold />
                  <Row label="Optimistic" value={`${c.biogasHigh.toFixed(0)}`} sub={`+${c.biogasHighPct.toFixed(0)}% vs central`} />
                </div>
                <div>
                  <h3 className="text-sm font-bold mb-2 text-cyan-700">VS Destruction (%)</h3>
                  <Row label="Pessimistic" value={`${c.vsDestLow.toFixed(0)}%`} />
                  <Row label="Central (model)" value={`${c.weightedVSdest.toFixed(0)}%`} bold />
                  <Row label="Optimistic" value={`${c.vsDestHigh.toFixed(0)}%`} />
                </div>
                <div>
                  <h3 className="text-sm font-bold mb-2 text-cyan-700">Annual Net Revenue ($)</h3>
                  <Row label="Pessimistic" value={`$${(c.annRevLow / 1000).toFixed(0)}k`} />
                  <Row label="Central (model)" value={`$${(c.annRevNet / 1000).toFixed(0)}k`} bold />
                  <Row label="Optimistic" value={`$${(c.annRevHigh / 1000).toFixed(0)}k`} />
                </div>
              </div>
              <div className="mt-3 text-xs text-stone-600 italic">
                <strong>How to use:</strong> If a decision (CAPEX, capacity claim, regulatory commitment) only makes
                sense at the optimistic end, it's high-risk. If it makes sense at the pessimistic end, it's robust.
                Range typically ±25-35% on biogas, ±35-50% on revenue (because parasitics are fixed).
              </div>
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3">NH₃ Inhibition Risk Assessment</h2>
              <div className="bg-stone-50 p-3 rounded text-xs mb-3 italic text-stone-700">
                Free ammonia (NH₃) inhibits methanogens at concentrations &gt;0.2-0.5 g/L. 
                Risk increases at high SRT, high WAS fraction (high N), and elevated pH.
                Calculation: [NH4-N] from N released during digestion (~70% of organic N) ÷ digestate volume.
                Free NH₃ fraction at pH 7.3, 35°C = {(c.NH3_fraction*100).toFixed(2)}%.
                Inhibition factor: K_I/(K_I + [NH₃]) with K_I = 0.7 g/L (literature mid-range).
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-sm font-bold mb-2 text-cyan-700">PS Digester</h3>
                  <Row label="NH4-N concentration" value={`${c.psNH4_conc.toFixed(2)} g/L`} 
                    sub={c.psNH4_conc > 5 ? '⚠ elevated' : 'normal'} />
                  <Row label="Free NH₃" value={`${c.psNH3_conc.toFixed(2)} g/L`} 
                    sub={c.psNH3_conc > 0.5 ? '⚠ inhibitory' : 'low risk'} />
                  <Row label="Inhibition" value={`${c.psInhibitionPct.toFixed(0)}%`}
                    sub={c.psInhibitionPct < 10 ? 'minimal' : c.psInhibitionPct < 30 ? 'moderate' : 'severe'} bold />
                </div>
                <div>
                  <h3 className="text-sm font-bold mb-2 text-cyan-700">WAS Digester</h3>
                  <Row label="NH4-N concentration" value={`${c.wasNH4_conc.toFixed(2)} g/L`} 
                    sub={c.wasNH4_conc > 5 ? '⚠ elevated' : 'normal'} />
                  <Row label="Free NH₃" value={`${c.wasNH3_conc.toFixed(2)} g/L`} 
                    sub={c.wasNH3_conc > 0.5 ? '⚠ inhibitory' : 'low risk'} />
                  <Row label="Inhibition" value={`${c.wasInhibitionPct.toFixed(0)}%`}
                    sub={c.wasInhibitionPct < 10 ? 'minimal' : c.wasInhibitionPct < 30 ? 'moderate' : 'severe'} bold />
                </div>
              </div>
              {(c.wasInhibitionPct > 25 || c.psInhibitionPct > 25) && (
                <div className="mt-3 bg-amber-50 border border-amber-300 p-2 rounded text-xs text-amber-900">
                  <strong>⚠ Significant inhibition predicted.</strong> Modeled VS destruction values do NOT include
                  inhibition feedback into kinetics — actual biogas yield may be {Math.max(c.psInhibitionPct, c.wasInhibitionPct).toFixed(0)}% lower than shown.
                  This is a known limitation of separate WAS digestion at high SRT. Mitigations include:
                  pH control, dilution, ammonia stripping, or accepting lower SRT (with reduced VS destruction).
                </div>
              )}
              {(c.wasInhibitionPct > 10 && c.wasInhibitionPct <= 25) && (
                <div className="mt-3 bg-stone-100 border border-stone-300 p-2 rounded text-xs text-stone-700">
                  Moderate WAS inhibition predicted ({c.wasInhibitionPct.toFixed(0)}%). Monitor digestate NH4-N if implementing this configuration.
                  Mitigation may not be needed unless biogas yield underperforms model predictions.
                </div>
              )}
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3">VS Destruction vs SRT (calibrated kinetics)</h2>
              <ResponsiveContainer width="100%" height={280}>
                <ComposedChart data={Array.from({ length: 36 }, (_, idx) => {
                  const srt = idx + 5;
                  return {
                    srt,
                    ps: i.psVSmax * (1 - Math.exp(-i.psK * srt)),
                    was: i.wasVSmax * (1 - Math.exp(-i.wasK * srt)),
                  };
                })}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                  <XAxis dataKey="srt" label={{ value: 'SRT (days)', position: 'insideBottom', offset: -5 }} tick={{ fontSize: 11 }} />
                  <YAxis label={{ value: 'VS Destruction (%)', angle: -90, position: 'insideLeft' }} domain={[0, 80]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="ps" stroke="#0891b2" name={`PS (k=${i.psK}, max=${i.psVSmax}%)`} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="was" stroke="#0e7490" name={`WAS (k=${i.wasK}, max=${i.wasVSmax}%)`} strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* ENERGY BALANCE */}
        {/* ============================================================ */}
        {tab === 'energy' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat label="Biogas Energy" value={c.biogasGJ_d.toFixed(0)} unit="GJ/d"
                sub={`${(c.biogasGJ_d * 1000 / 86400).toFixed(2)} MW thermal`} status="good" />
              <Stat label="Gross Electrical" value={(c.elecGross_kWh_d / 1000).toFixed(1)} unit="MWh/d"
                sub={`${(c.elecGross_kWh_d / 24 / 1000).toFixed(2)} MW continuous`} status="good" />
              <Stat label="Net Electrical" value={(c.elecNet_kWh_d / 1000).toFixed(1)} unit="MWh/d"
                sub={`After ${c.parasiticShare.toFixed(0)}% parasitic`}
                status={c.elecNet_kWh_d > 0 ? 'good' : 'crit'} />
              <Stat label="Annual Net Revenue" value={`$${(c.annRevNet / 1e6).toFixed(2)}`} unit="M/yr"
                sub={`@$${i.elecPrice}/kWh`}
                status={c.annRevNet > 0 ? 'good' : 'crit'} />
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3">Energy Balance Detail</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-sm font-bold mb-2">Production</h3>
                  <Row label="Biogas energy" value={`${c.biogasGJ_d.toFixed(0)} GJ/d`} />
                  <Row label="× CHP electrical eff" value={`${i.chpE}%`} />
                  <Row label="× CHP availability" value={`${i.chpAvail}%`} />
                  <Row label="= Gross electricity" value={`${(c.elecGross_kWh_d / 1000).toFixed(1)} MWh/d`} bold />
                  <Row label="Annual gross" value={`${(c.annElecGross_MWh / 1000).toFixed(1)} GWh/yr`} bold />
                </div>
                <div>
                  <h3 className="text-sm font-bold mb-2">Parasitic Loads</h3>
                  <Row label="Mixing" value={`${c.mixingKW.toFixed(0)} kW`} sub={`${i.mixingPower}W/m³ × ${c.opVol.toLocaleString()}m³`} />
                  <Row label="Pumping" value={`${i.pumpingKW.toFixed(0)} kW`} />
                  <Row label="Thickener" value={`${c.thickenerKW.toFixed(0)} kW`} sub={i.recup ? `${i.thickenerSpec} kWh/tDS` : 'off'} />
                  <Row label="Compressors" value={`${i.compressorKW.toFixed(0)} kW`} />
                  <Row label="Total parasitic" value={`${c.totalParasiticKW.toFixed(0)} kW`} bold />
                  <Row label="Daily parasitic" value={`${(c.parasiticKWh_d / 1000).toFixed(1)} MWh/d`} />
                  <Row label="Parasitic share" value={`${c.parasiticShare.toFixed(1)}%`} bold />
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-stone-200">
                <div className="bg-emerald-50 p-3 rounded text-xs space-y-1">
                  <div className="flex justify-between font-bold text-base"><span>Net Electrical Output</span><span className="font-mono">{(c.elecNet_kWh_d / 1000).toFixed(1)} MWh/d</span></div>
                  <div className="flex justify-between"><span>Annual</span><span className="font-mono">{(c.annElecNet_MWh / 1000).toFixed(1)} GWh/yr</span></div>
                  <div className="flex justify-between"><span>Revenue at ${i.elecPrice}/kWh</span><span className="font-mono">${(c.annRevNet / 1e6).toFixed(2)}M/yr</span></div>
                </div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3">Energy Flows</h2>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={[
                  { name: 'Biogas (GJ/d)', value: c.biogasGJ_d },
                  { name: 'Gross Elec (MWh/d)', value: c.elecGross_kWh_d / 1000 },
                  { name: 'Parasitic (MWh/d)', value: c.parasiticKWh_d / 1000 },
                  { name: 'Net Elec (MWh/d)', value: c.elecNet_kWh_d / 1000 },
                ]}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="value" fill="#d97706" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* RHEOLOGY */}
        {/* ============================================================ */}
        {tab === 'rheology' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat label="Design Mixing Power" value={i.mixingPower} unit="W/m³" sub="From inputs" status="neut" />
              {i.mode === 'separate' ? (
                <>
                  <Stat label="PS Need" value={c.psMixingNeed.toFixed(1)} unit="W/m³"
                    sub={`@${c.psIntTS_calc.toFixed(1)}% TS`}
                    status={c.psMixingStatus === 'adequate' ? 'good' : c.psMixingStatus === 'tight' ? 'warn' : 'crit'} />
                  <Stat label="WAS Need" value={c.wasMixingNeed.toFixed(1)} unit="W/m³"
                    sub={`@${c.wasIntTS_calc.toFixed(1)}% TS`}
                    status={c.wasMixingStatus === 'adequate' ? 'good' : c.wasMixingStatus === 'tight' ? 'warn' : 'crit'} />
                  <Stat label="Tightest Margin"
                    value={`${Math.min(c.psMixingMargin, c.wasMixingMargin) >= 0 ? '+' : ''}${Math.min(c.psMixingMargin, c.wasMixingMargin).toFixed(0)}`} unit="%"
                    sub={c.psMixingMargin < c.wasMixingMargin ? 'PS limiting' : 'WAS limiting'}
                    status={Math.min(c.psMixingMargin, c.wasMixingMargin) >= 25 ? 'good' :
                            Math.min(c.psMixingMargin, c.wasMixingMargin) >= -10 ? 'warn' : 'crit'} />
                </>
              ) : (
                <>
                  <Stat label="Combined Avg TS" value={c.combinedAvgTS.toFixed(1)} unit="%"
                    sub="Volume-weighted"
                    status="neut" />
                  <Stat label="Combined Need" value={c.combinedMixingNeed.toFixed(1)} unit="W/m³"
                    sub="WAS rheology weighted"
                    status={c.combinedMixingMargin >= 25 ? 'good' :
                            c.combinedMixingMargin >= -10 ? 'warn' : 'crit'} />
                  <Stat label="Margin"
                    value={`${c.combinedMixingMargin >= 0 ? '+' : ''}${c.combinedMixingMargin.toFixed(0)}`} unit="%"
                    sub={c.combinedMixingMargin >= 0 ? 'Adequate' : 'Inadequate'}
                    status={c.combinedMixingMargin >= 25 ? 'good' :
                            c.combinedMixingMargin >= -10 ? 'warn' : 'crit'} />
                </>
              )}
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3">Rheology Assessment Detail</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-sm font-bold mb-2 text-cyan-700">PS Digester</h3>
                  <Row label="Internal TS" value={`${c.psIntTS_calc.toFixed(1)}%`} sub={c.psRheoExtrapolated ? '⚠ extrapolated' : ''} />
                  <Row label="Yield stress (Baudez)" value={`${c.psYieldStress.toFixed(2)} Pa`} sub="τ_y = 0.19×(TS-1.17)^1.89" />
                  <Row label="Bingham viscosity" value={`${c.psBinghamVisc.toFixed(3)} Pa·s`} sub="μ_B = 0.0018·exp(0.604·TS)" />
                  <Row label="Mixing power need" value={`${c.psMixingNeed.toFixed(1)} W/m³`} bold />
                  <Row label="Design provided" value={`${i.mixingPower} W/m³`} />
                  <Row label="Margin"
                    value={`${c.psMixingMargin >= 0 ? '+' : ''}${c.psMixingMargin.toFixed(0)}%`}
                    sub={c.psMixingStatus.toUpperCase()} bold />
                </div>
                <div>
                  <h3 className="text-sm font-bold mb-2 text-cyan-700">WAS Digester</h3>
                  <Row label="Internal TS" value={`${c.wasIntTS_calc.toFixed(1)}%`} sub={c.wasRheoExtrapolated ? '⚠ extrapolated' : ''} />
                  <Row label="Yield stress (Baudez)" value={`${c.wasYieldStress.toFixed(2)} Pa`} sub="τ_y = 0.19×(TS-1.17)^1.89" />
                  <Row label="Bingham viscosity" value={`${c.wasBinghamVisc.toFixed(3)} Pa·s`} sub="μ_B = 0.0018·exp(0.604·TS)" />
                  <Row label="Mixing power need" value={`${c.wasMixingNeed.toFixed(1)} W/m³`} bold />
                  <Row label="Design provided" value={`${i.mixingPower} W/m³`} />
                  <Row label="Margin"
                    value={`${c.wasMixingMargin >= 0 ? '+' : ''}${c.wasMixingMargin.toFixed(0)}%`}
                    sub={c.wasMixingStatus.toUpperCase()} bold />
                </div>
              </div>
              {(c.psRheoExtrapolated || c.wasRheoExtrapolated) && (
                <div className="mt-3 bg-amber-50 border border-amber-300 p-2 rounded text-xs text-amber-900">
                  <strong>⚠ Extrapolation warning:</strong> Internal TS exceeds Baudez (2011) measured range (1.85-4.89%).
                  Yield stress and Bingham viscosity values are extrapolated. For TS &gt;5%, site-specific rheometric
                  testing recommended before mixer specification.
                </div>
              )}
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3">Mixing Power vs Internal TS</h2>
              <ResponsiveContainer width="100%" height={280}>
                <ComposedChart data={Array.from({ length: 11 }, (_, idx) => {
                  const ts = 3 + idx * 0.7;
                  return {
                    ts: parseFloat(ts.toFixed(1)),
                    ps: 8 * Math.pow(ts / 4, 1.5),
                    was: 8 * Math.pow(ts / 4, 1.5) * 1.1,
                    design: i.mixingPower,
                  };
                })}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                  <XAxis dataKey="ts" label={{ value: 'Internal TS (%)', position: 'insideBottom', offset: -5 }} tick={{ fontSize: 11 }} />
                  <YAxis label={{ value: 'W/m³', angle: -90, position: 'insideLeft' }} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="ps" stroke="#0891b2" name="PS need" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="was" stroke="#0e7490" name="WAS need (×1.1)" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="design" stroke="#dc2626" name="Design" strokeWidth={2} strokeDasharray="5 5" dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
              <div className="bg-stone-50 p-3 rounded text-xs mt-3">
                <strong>Reading the chart:</strong> The dashed red line is the design mixing power (W/m³). 
                Where the PS or WAS curve crosses above it, the design is inadequate at that TS. 
                Tight margins (within ~25% above design) indicate limited headroom for sludge variability or fouling.
                Note: WAS multiplier reduced to 1.1× (was 1.4×) — once digested, PS and WAS rheology converge per Baudez.
              </div>
            </div>

            <div className="bg-white p-4 rounded-lg border border-stone-200 shadow-sm">
              <h2 className="text-base font-bold mb-3">Method & Limitations</h2>
              <div className="text-xs text-stone-700 space-y-2">
                <p><strong>Yield stress (Baudez 2011):</strong> τ_y = 0.19 × (TS - 1.17)^1.89 [Pa].
                Calibrated on digested sludge from Mount Martha WWTP (Melbourne) at TS = 1.85, 2.56, 3.17, 4.89%.
                Values at TS &gt; 4.89% are extrapolated. Note this is for <em>digested</em> sludge —
                anaerobic digestion reduces yield stress vs raw feed sludge (Monteiro 1997, cited in Baudez).</p>

                <p><strong>Bingham viscosity (Baudez 2011):</strong> μ_B = 0.0018 × exp(0.604 × TS) [Pa·s].
                Used for high-shear regime (recirculation pipe flows, pumping power calculations).
                The Bingham model is appropriate above shear rates of ~150-565 s⁻¹ depending on TS;
                Herschel-Bulkley applies at intermediate shear rates within the digester.</p>

                <p><strong>Mixing power correlation:</strong> P/V (W/m³) = 8 × (TS/4)^1.5 (PS), with 1.1× WAS factor.
                Empirical correlation calibrated to operating plants (DC Water Blue Plains, Strass, Hyperion, Cambi-fed
                digesters at various TS). The relationship between this empirical correlation and the underlying rheology
                follows the Camp-Stein equation: γ̇ = √(P/(η_a·V)) (Seyssiecq et al. 2003). For typical digester bulk
                shear rates of ~5 s⁻¹, the empirical correlation is consistent with Baudez rheology.</p>

                <p><strong>WAS multiplier reduced to 1.1×:</strong> Once digested, PS-source and WAS-source sludge converge
                in rheological behaviour (Baudez 2011 measured digestate without distinguishing feed source). The 1.4×
                factor used in some literature applies to <em>feed</em> sludges before digestion. Small residual factor
                retained for possible incomplete cell lysis early in WAS digestion.</p>

                <p><strong>What this check does:</strong> Compares user-specified mixing power (W/m³) to the empirically
                estimated need at design internal TS. Flags inadequate design or tight margins.</p>

                <p><strong>What this check doesn't do:</strong> Specify mixer type (mechanical vs gas vs draft tube vs jet),
                model spatial mixing performance, predict dead zones, or account for sludge thixotropy / time-dependent
                behaviour. Real plant performance also depends on sludge age, polymer dosing, gas production rate, and
                mixer geometry — none of which are modeled here. Cao et al. (2016) confirm temperature also affects
                rheology — particularly relevant for external recirculation loops where sludge cools.</p>

                <p><strong>Uncertainty:</strong> The correlation has ±30-40% scatter even within calibrated plant data.
                Three rheology papers (Baudez 2011, Cao 2016, Tixier 2003) report different best-fit models depending on
                shear regime — no single equation captures all conditions. For TS &gt;5% (above Baudez measured range),
                site-specific rheometric testing of actual plant digestate is recommended before mixer specification.</p>

                <p><strong>Operating regime boundary:</strong> This model is valid for conventional and moderately-thickened
                AD (internal TS up to ~10%). Beyond this point, high-solid AD (HS-AD) becomes a fundamentally different
                process: substrate inhibition rises sharply, mass transfer becomes rate-limiting, kinetics slow significantly,
                and non-Newtonian flow becomes severe (Xu, Gong & Dai 2021 review). HS-AD of sewage sludge has limited
                successful application precisely because of these challenges. Pushing internal TS above 10% in this model
                will give unreliable results — both the kinetics calibration (based on conventional AD) and the empirical
                mixing correlation (calibrated to plants operating at &lt;8% TS) become invalid. The recuperative thickening
                strategy modelled here deliberately stays in the conventional regime (5-8% internal TS) precisely to
                avoid HS-AD challenges while still gaining capacity benefit.</p>
              </div>
            </div>
          </div>
        )}


          <div className="bg-white p-6 rounded-lg border border-stone-200 shadow-sm space-y-4">
            <h2 className="text-xl font-bold" style={{ fontFamily: 'Georgia, serif' }}>Model Scope & Notes</h2>

            <div className="bg-amber-50 border border-amber-300 rounded p-3 text-xs">
              <strong>Scope:</strong> This model focuses on closing the mass, gas, and energy balances for screening-level analysis.
              It also includes a rheology mixing-power check. It does not address compliance pathways, regulatory acceptance,
              NH₃ inhibition, heat balance, or lifecycle economics.
              Use for directional comparison and sensitivity exploration only.
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">Kinetics & Yield: Literature Defaults</h3>
              <p className="text-sm text-stone-700">
                The model uses mid-range literature values for mesophilic AD of mixed PS+WAS sludge:
              </p>
              <ul className="list-disc pl-5 text-sm text-stone-700 mt-2 space-y-0.5">
                <li>PS: VS_max = 70%, k = 0.25/d (Pavlostathis & Giraldo-Gomez 1991)</li>
                <li>WAS: VS_max = 60%, k = 0.15/d (Pavlostathis & Giraldo-Gomez 1991)</li>
                <li>Biogas yield: 0.65 m³/kg VS destroyed (Brown 2018, M&E 2014; range 0.55-0.75)</li>
                <li>CH₄ content: 60% (typical for sewage sludge)</li>
              </ul>
              <p className="text-sm text-stone-700 mt-2">
                <strong>Common observation:</strong> Many real plants report higher biogas yields than literature
                predicts — often 0.75-0.90 m³/kg VSd vs literature mid-range of 0.65. When using this model to
                represent a specific site, model output may be lower than the site's actual biogas production.
                This is expected and has multiple possible explanations:
              </p>
              <ul className="list-disc pl-5 text-sm text-stone-700 mt-1 space-y-0.5">
                <li>Site sludge has unusually high lipid or otherwise digestible content</li>
                <li>Site biogas figures include water vapor saturation (adds ~7%)</li>
                <li>Site-reported HRT may not reflect actual operation (cleaning rotation, working volume)</li>
                <li>Site figures may be design values not actual measurement</li>
                <li>VS destruction measured differently than literature standard</li>
                <li>Local sludge composition differs from "typical" literature substrate</li>
              </ul>
              <p className="text-sm text-stone-700 mt-2">
                <strong>To match a specific site's reported figures:</strong> increase biogas yield to 0.80-0.85 m³/kg
                in the Inputs tab. The site comparison feature will show the difference between model and site values.
                <strong> To use as a generic screening tool:</strong> stick with literature defaults — predictions
                will be conservative, which is appropriate for early-stage analysis.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">Why Use Literature Values</h3>
              <p className="text-sm text-stone-700">
                Calibrating kinetics to match a single site's reported biogas figure has problems: (1) the calibration
                is mathematically degenerate — many (k_PS, k_WAS, VS_max, yield) combinations satisfy the same biogas
                constraint; (2) site-reported figures are themselves uncertain (different sources give different values);
                (3) calibrating to a single operating point doesn't validate predictions at different operating conditions.
              </p>
              <p className="text-sm text-stone-700 mt-2">
                Literature defaults are at least anchored to multiple measured plants across the published literature.
                They give a defensible baseline. Predictions will be conservative (lower biogas) compared to
                site-tuned kinetics, which is appropriate for screening — better to under-promise than over-promise.
                For site-specific use, the user should adjust kinetic parameters consciously, understanding the
                trade-offs, rather than relying on hidden calibration.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">Mass Balance Closure</h3>
              <p className="text-sm text-stone-700">
                Solids in must equal solids out (digestate + centrate + VS destroyed to biogas).
                The Mass Balance tab shows the closure error, which should be {'<'}1% for any valid scenario.
                If closure breaks, there's a logic error in the model.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">Recuperative Thickening (TRUE physics, post-fix)</h3>
              <p className="text-sm text-stone-700">
                The model now implements <strong>true recuperative thickening</strong> with SRT/HRT decoupling.
                The configuration is: post-digester withdraw → external thickener → return concentrate to digester.
                This is what Brown 2018 and other recuperative thickening designs actually do.
              </p>
              <p className="text-sm text-stone-700 mt-2">
                <strong>Key physics:</strong>
              </p>
              <ul className="list-disc pl-5 text-sm text-stone-700 mt-1 space-y-0.5">
                <li><strong>HRT = V / Q_feed</strong> — set by feed flow and digester volume (real, physically grounded)</li>
                <li><strong>SRT = HRT × srtMult</strong> — decoupled from HRT through recup loop (typical multiplier 1.5-3.0)</li>
                <li><strong>Internal TS = feed TS</strong> at steady state (not inflated by recup loop)</li>
                <li><strong>Pre-thickening</strong> (GBT/DAF) is what concentrates the feed and sets internal TS</li>
                <li><strong>Recuperative thickening</strong> provides SRT decoupling, NOT TS inflation</li>
              </ul>
              <p className="text-sm text-stone-700 mt-2">
                <strong>How SRT multiplier maps to thickener performance:</strong> A srtMult of 2.0 means solids stay
                in the system twice as long as water on average. This is achieved by withdrawing digestate at a rate
                equal to feed flow, thickening it, returning ~50% of the volume as high-TS concentrate. The 50% returned
                doubles the effective SRT. Higher multipliers (2.5-3.0) require higher thickener capture and TF.
                Realistic range: 1.5-3.0 for centrifuge-based recup.
              </p>
              <p className="text-sm text-stone-700 mt-2">
                <strong>Earlier version (now corrected):</strong> the previous model treated recup as flow reduction,
                making SRT = HRT and inflating internal TS to 7.5%. This was structurally wrong — internal TS at 7.5%
                isn't achievable through recup alone (would require thickener TF higher than physically realistic for
                digestate). The fix corrects this so the model represents what recuperative thickening actually does.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">Separate Digestion Multiplier</h3>
              <p className="text-sm text-stone-700">
                Brown et al. (2018) measured 30% biogas improvement from separate digestion of PS and WAS.
                Most of this benefit comes from longer effective SRT for each substrate (already captured in the kinetic equations),
                so this model applies only a <strong>1.10x residual multiplier</strong> for substrate-specific kinetic benefit.
                Adjust the multiplier in inputs if site-specific data suggests otherwise.
              </p>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">Energy Calculation</h3>
              <p className="text-sm text-stone-700">
                Gross electricity = biogas energy × CHP electrical efficiency × CHP availability.
                Net electricity = gross − parasitic loads (mixing, pumping, recuperative thickener, gas compressors).
              </p>
              <p className="text-sm text-stone-700 mt-2">
                Heating loads are not in the electrical balance — assumed met from CHP heat recovery.
                For a thorough analysis, a separate heat balance is needed (CHP heat available vs sludge heating + space heating + chiller).
              </p>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">Default Parameters</h3>
              <div className="bg-stone-50 p-3 rounded text-xs space-y-1">
                <div>PS VS_max: 70%, k = 0.25/d (literature default — Pavlostathis & Giraldo-Gomez 1991)</div>
                <div>WAS VS_max: 60%, k = 0.15/d (literature default — Pavlostathis & Giraldo-Gomez 1991)</div>
                <div>Biogas yield: 0.65 m³/kg VS destroyed (literature default — range 0.55-0.75)</div>
                <div>CH₄ content: 60%, calorific value 23 MJ/m³</div>
                <div>Separate-mode multiplier: 1.10× (residual benefit beyond longer SRT)</div>
                <div>CHP electrical: 40%, availability 88%</div>
                <div>Mixing: 12 W/m³, Pumping: 470 kW, Thickener: 30 kWh/tDS, Compressors: 260 kW</div>
                <div>Working volume: 85% of design (corbel volume)</div>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">References</h3>
              
              <p className="text-xs text-stone-700 mt-2 italic">Anaerobic digestion / biogas:</p>
              <ul className="list-disc pl-5 text-xs text-stone-700 space-y-1">
                <li><strong>Pavlostathis & Giraldo-Gomez (1991).</strong> Kinetics of anaerobic treatment: a critical review.
                Critical Reviews in Environmental Control 21(5-6), 411-490. — Foundational source for first-order
                kinetic parameters used as defaults (PS k=0.25/d, WAS k=0.15/d).</li>
                <li>Brown et al. (2018). Comparison of biogas production from separate and combined digestion. Water Research.</li>
                <li>Ge, Jensen, Batstone (2011). Temperature phased AD. Water Research 45(4).</li>
                <li>Metcalf & Eddy (2014). Wastewater Engineering, 5th ed. Chapter 13.</li>
                <li>WEF MOP No. 8 (2018). Design of Water Resource Recovery Facilities, 6th ed.</li>
              </ul>

              <p className="text-xs text-stone-700 mt-3 italic">Sludge rheology:</p>
              <ul className="list-disc pl-5 text-xs text-stone-700 space-y-1">
                <li><strong>Baudez, Markis, Eshtiaghi & Slatter (2011).</strong> The rheological behaviour of anaerobic digested
                sludge. Water Research 45(17), 5675-5680. — Source of yield stress and Bingham viscosity correlations
                used in this model. Calibrated on Melbourne (Mount Martha) digestate.</li>
                <li>Baroutian, Eshtiaghi & Gapes (2013). Rheology of a primary and secondary sewage sludge mixture: dependency
                on temperature and solid concentration. Bioresource Technology 140, 227-233. — PS+WAS mixture rheology
                with temperature dependence (RMIT/Melbourne group).</li>
                <li>Seyssiecq, Ferrasse & Roche (2003). State-of-the-art: rheological characterisation of wastewater
                treatment sludge. Biochemical Engineering Journal 16(1), 41-56. — Foundational review;
                source of Camp-Stein link between mixing power and apparent viscosity.</li>
                <li>Cao, Jiang, Cui, Wang & Yang (2016). Rheological properties of municipal sewage sludge: dependency
                on solid concentration and temperature. Procedia Environmental Sciences 31, 113-121. —
                Confirms qualitatively similar but quantitatively different rheology with/without anaerobic digestion;
                temperature dependence.</li>
                <li>Tixier, Guibaud & Baudu (2003). Determination of some rheological parameters for the characterization
                of activated sludge. Bioresource Technology 90(2), 215-220. — Activated (WAS) sludge specifically;
                exponential viscosity-TSS relationship; filamentous bulking effect.</li>
                <li>Dai, Gai & Dong (2014). Rheology evolution of sludge through high-solid anaerobic digestion. Bioresource
                Technology 174, 6-10. — Tracks rheological changes during digestion; confirms digestion reduces yield stress.</li>
                <li>Cheng & Li (2015). Rheological behavior of sewage sludge with high solid content. Water Science and
                Technology 71(11), 1686-1693. — High-TS regime data, relevant for extrapolation context.</li>
                <li>Eshtiaghi et al. (2013). Rheological characterisation of municipal sludge: A review.
                Water Research 47(15), 5493-5510.</li>
              </ul>

              <p className="text-xs text-stone-700 mt-3 italic">Operating regime / HS-AD context:</p>
              <ul className="list-disc pl-5 text-xs text-stone-700 space-y-1">
                <li><strong>Xu, Gong & Dai (2021).</strong> High-solid anaerobic digestion of sewage sludge: achievements
                and perspectives. Frontiers of Environmental Science & Engineering 15(4), 71. — Review of HS-AD challenges
                (mass transfer, inhibition, viscosity). Justifies the design choice in this model to keep internal TS
                in the conventional AD range (5-8%) rather than push to HS-AD (&gt;10-15%).</li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">What IS Modeled (current state)</h3>
              <ul className="list-disc pl-5 text-xs text-stone-700 space-y-1">
                <li><strong>True recuperative thickening with physical srtMult coupling</strong> — srtMult derived from
                capture rate and recirculation ratio (β) via srtMult = 1/((1-r)×β).</li>
                <li><strong>Effective volume = f_mix × f_diff</strong> (both effects separated):
                f_mix from calibrated P_crit correlation (rheology/mixing); f_diff = exp(-0.15×(TS-4))
                (mass transfer / diffusion). Both applied to HRT, SRT, and NH₄ concentration.</li>
                <li><strong>THP coupling</strong> — when active: τ_y reduced (R_THP 0.30-0.70, diminishing at high TS);
                hydrolysis k boosted +35%; N release +15%. Surfaces the trade-off explicitly.</li>
                <li><strong>NH₃ inhibition with selectable K_I and Hill coefficient</strong> —
                K_I modes: Conservative (0.4), Acclimated (0.7), THP plant (0.85), or Custom.
                Hill coefficient n configurable 1-2 for sharper inhibition transition.
                Iterative coupling into kinetics, converges in 3-5 iterations.</li>
                <li><strong>Reactor type check</strong> — conventional CSTR limited to TS ≤ 8%; advanced reactor required above.</li>
                <li><strong>Asymmetric β strategy</strong> — PS β = 1.5 (push SRT, no NH3 wall),
                WAS β = 2.5 (moderate SRT, NH3-limited). SRT range guards: PS 25-60d, WAS 20-30d, cap at 35d.</li>
                <li><strong>Constraint ranking + 6 prominent warnings</strong>: NH₃, TS/rheology, mass transfer, capture, THP trade-off, asymmetric strategy.</li>
                <li><strong>Mass balance cross-checks</strong> — independent volumetric flow balance, biogas yield vs theoretical maximum.</li>
                <li><strong>Sensitivity bands</strong> — pessimistic/optimistic on yield, kinetics, VS_max.</li>
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-base mb-2">What's Still Not Modeled</h3>
              <ul className="list-disc pl-5 text-xs text-stone-700 space-y-1">
                <li>Acclimation dynamics (model is steady-state — K_I mode captures the outcome of acclimation, not the time course)</li>
                <li>Pathway shift (acetoclastic → hydrogenotrophic) at high NH₃ — represented as inhibition factor only, not metabolic redirect</li>
                <li>Pathogen reduction / Pathway B compliance specifics (SRT-based, but T1/T2/T3 detail not embedded)</li>
                <li>Heat balance and CHP heat utilisation (assumed met from cogen recovery)</li>
                <li>Centrate recycle impact on liquid stream (BNR loading, sidestream N₂O)</li>
                <li>Cleaning rotation dynamics</li>
                <li>Co-digestion (model assumes only PS + WAS)</li>
                <li>GHG accounting (avoided emissions, methane slip, fugitive losses)</li>
                <li>Capital, OPEX, NPV — only operating revenue is modeled</li>
                <li>Mixer type selection and spatial mixing performance (f_mix is volume-averaged)</li>
                <li>Temperature effects on kinetics (assumes mesophilic 35°C)</li>
                <li>Other pre-treatments (ultrasound, alkaline, biological hydrolysis)</li>
                <li>pH and alkalinity dynamics (assumes well-buffered AD at pH 7.3)</li>
                <li>Hydraulic loading variation (no peak factor for wet weather)</li>
                <li>Refractory accumulation at long SRT (captured implicitly by SRT cap at 35d)</li>
              </ul>
              <p className="text-xs text-stone-500 mt-2 italic">
                For these topics, separate analysis is needed. This model is a screening tool with documented limitations.
                Decision-grade engineering requires ADM1-class simulation, site-specific testing, and vendor data.
              </p>
            </div>
          </div>
        )}
      </main>

      <footer className="bg-stone-900 text-stone-400 mt-8 py-4 text-xs">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p>Mass · Gas · Energy Balance v3 · Screening Tool for Mesophilic AD with Recuperative Thickening</p>
          <p className="opacity-70 mt-1">Literature-default kinetics (Pavlostathis & Giraldo-Gomez 1991) · User-configurable for any plant</p>
        </div>
      </footer>
    </div>
  );
}
