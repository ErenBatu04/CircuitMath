# CircuitMath

**An educational, browser-based electronic circuit simulator that shows the mathematics behind every result.**

CircuitMath is a university-level teaching tool. You draw a circuit, run a DC or transient analysis, probe it with a multi-channel oscilloscope, and then open the exact equations, matrices and source code the solver used to produce those numbers. Everything runs locally in the browser; there is no backend.

> CircuitMath is a learning and portfolio project. It is **not** a replacement for professional SPICE tools (ngspice, LTspice, PSpice, …). Its device models are deliberately simplified for teaching; see [Known Limitations](#known-limitations).

**Version:** 1.0.0 · **UI language:** Turkish · **License:** [MIT](LICENSE)

---

## Türkçe kısa açıklama

CircuitMath, üniversite düzeyinde eğitim amaçlı, tarayıcıda çalışan bir elektronik devre simülatörüdür. Devreyi çizip DC veya transient analiz çalıştırabilir, bağımsız diferansiyel problu çok kanallı osiloskopla ölçebilir ve sonucu üreten gerçek denklemleri, MNA matrislerini ve kaynak kodu inceleyebilirsiniz. Bütün devreler aynı genel MNA motorundan geçer; hazır devrelere özel hesap yoktur. Kayıt, JSON içe/dışa aktarma, PNG/SVG/CSV dışa aktarma ve 15 bölümlü akademik rapor desteklenir. Arayüz Türkçedir. Profesyonel SPICE yazılımlarının birebir alternatifi değildir; modeller eğitim amaçlı sadeleştirilmiştir.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Features](#features)
- [Supported Components](#supported-components)
- [Circuit Analysis Methods](#circuit-analysis-methods)
- [Mathematical Explanation](#mathematical-explanation)
- [Oscilloscope](#oscilloscope)
- [Circuit Library](#circuit-library)
- [Save, Import and Export](#save-import-and-export)
- [Academic Report Generation](#academic-report-generation)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Local Installation](#local-installation)
- [Usage](#usage)
- [Testing](#testing)
- [Known Limitations](#known-limitations)
- [Roadmap](#roadmap)
- [Live Demo](#live-demo)
- [License](#license)

---

## Project Overview

Most circuit simulators hide their numerics. CircuitMath is built the other way round: the solver records what it does, and the UI exposes it.

- Every circuit, whether drawn from scratch or opened from the library, goes through **one general-purpose Modified Nodal Analysis (MNA) engine**. There are no per-circuit formulas or precomputed results.
- DC operating points, transient simulation, Newton–Raphson iteration, Backward Euler and trapezoidal integration are computed with real matrix assembly and linear solves.
- The **Mathematics** panel is generated from the actual netlist and solver trace; the **Code** panel shows the actual TypeScript modules bundled into the same build.

## Features

- **Schematic editor:** drag and drop, pin-to-pin wiring with waypoints, junction nodes, rotation, multi-select, copy/paste, undo/redo, zoom/pan, keyboard shortcuts and contextual property dialogs with units.
- **DC and transient analysis** on a shared MNA core, with Newton–Raphson for nonlinear devices.
- **Dynamic oscilloscope** with any number of channels, each measuring an independent differential voltage V(+) − V(−).
- **Mathematics panel:** topology, KCL/KVL, component equations, MNA matrix A·x = b, DAE system, stored time steps and analytic comparison where a closed form exists.
- **Code panel:** the real solver source used by the running build.
- **Circuit library:** 80 editable ready-made circuits in 11 categories.
- **Persistence:** named saves and autosave in browser storage, JSON import/export.
- **Export:** schematic PNG/SVG, oscilloscope PNG/SVG, raw CSV time series.
- **Academic report:** a printable report generated from the current simulation result.
- **Light and dark themes.**

## Supported Components

26 component types, each with stable pin IDs, editable parameters with units and an explicit model:

| Group | Components |
| --- | --- |
| Passive | Resistor, capacitor, polarized capacitor, inductor, potentiometer, lamp (fixed resistance) |
| Sources | DC voltage source, DC current source, AC voltage source (sine/square/triangle), time-dependent current source |
| Diodes | Silicon, germanium, Schottky, Zener, LED (educational model or Shockley equation) |
| Transistors | NPN, PNP (Ebers–Moll), NMOS, PMOS (long-channel Shichman–Hodges) |
| Analog / other | Operational amplifier (finite gain, Rin/Rout, rail limits), ideal transformer, relay (RL coil + SPST contact with hysteresis), switch |
| Measurement | Ideal voltmeter, ideal ammeter, ground |

## Circuit Analysis Methods

**Modified Nodal Analysis (MNA).** The compiler turns the drawn schematic into an electrical netlist (connected pins and wires become nodes; ground is the reference). Each component *stamps* its contribution into a matrix equation **A·x = b**, where **x** holds node voltages plus the branch currents of voltage sources and other current-defined elements. The system is solved with scaled partial-pivoting Gaussian elimination. Residuals, KCL balance and power balance are checked after the solve.

**Newton–Raphson (NR).** Diodes, BJTs, MOSFETs, the op-amp rail limiter and the relay are nonlinear. At each iteration they are linearised around the current guess using their analytic Jacobian (companion conductance + equivalent current source), the linear MNA system is solved, and the process repeats until voltage, current and relative tolerances are met (defaults: 1e−8 V, 1e−10 A, 1e−7 relative; 80 iterations by default, max 200).

**Backward Euler (BE).** For transient analysis, capacitors and inductors are replaced at each time step *h* by companion models derived from i = C·dv/dt and v = L·di/dt using the first-order implicit approximation dx/dt ≈ (xₙ − xₙ₋₁)/h. BE is L-stable and damps numerical oscillation.

**Trapezoidal rule.** The second-order alternative uses dx/dt ≈ the average of the derivatives at both ends of the step, giving higher accuracy for smooth waveforms. Users can switch between BE and trapezoidal and compare against a smaller step size.

Each transient step solves the (possibly nonlinear) MNA system with NR, so the same engine handles RC/RL/RLC, rectifiers, clippers, transistor and op-amp circuits.

## Mathematical Explanation

The Mathematics tab is built from the actual solution, not from templates:

1. Circuit topology: node mapping from the real netlist.
2. KCL and KVL equations.
3. Component equations with the values used.
4. The MNA matrix, right-hand side and solution vector (symbolic or numeric view).
5. The DAE system for dynamic circuits.
6. The numerical method and selected stored time step.
7. A closed-form analytic reference **only** for verified topologies (series/parallel resistors, RC, RL, sourced/source-free RLC). Other circuits show the coupled DAE instead of a made-up formula.
8. An analytic vs. numerical error comparison.

The Code tab shows the bundled source of the netlist compiler, component models, MNA assembly, linear solver, BE/trapezoidal companions, NR loop, nonlinear device models, waveform sources and probe measurement.

## Oscilloscope

- Two default channels (CH1, CH2); add more channels with persistent IDs.
- Each channel has an independent red (+) and black (−) probe; the black probe does **not** have to be on ground. Note that a real oscilloscope usually shares a common ground between channels.
- Probes can be attached from a dropdown or by clicking a pin, wire or node on the canvas.
- Per-channel V/div, vertical offset, colour, line style and visibility; shared Time/div; zoom and pan.
- Cursors A/B and automatic measurements (RMS, mean, min, max, Vpp, frequency/period when reliably detectable) computed from raw solver samples, not from the decimated plot.

## Circuit Library

80 editable circuits in 11 categories: basic circuits, clippers, clampers, rectifiers, dynamic (RC/RL/RLC) circuits, filters, BJT, MOSFET, op-amp, transformer, and measurement circuits. Opening a library circuit creates an editable copy with fresh IDs; the original stays immutable. Theoretical catalog notes are labelled separately from the actual simulation.

## Save, Import and Export

- **Save / Save as / Open:** named circuits in the browser's `localStorage`.
- **Autosave:** the current circuit is restored after a page reload.
- **JSON import/export:** a versioned CircuitMath file format with validation. Invalid or foreign files are rejected with a message and the current circuit is left unchanged. Simulation results are not stored in files; press Run again after import.
- **Schematic export:** PNG (2× resolution) or SVG, white or transparent background, optional probe labels. The whole circuit is exported, not just the visible area.
- **Oscilloscope export:** PNG/SVG plot or CSV with all accepted solver samples (no decimation).

Data lives only in your browser. Clearing site data deletes saved circuits; there is no cloud sync or URL sharing.

## Academic Report Generation

From a valid, up-to-date simulation result CircuitMath builds a report with up to 15 parts: title, schematic, components and values, analysis parameters, Kirchhoff equations, component equations, MNA matrix and solution, DAE system, numerical method, analytic solution, analytic vs. numerical comparison, oscilloscope plots, automatic measurements, model assumptions and limitations, and (optional) the real algorithm source code. PDF output uses the browser's print dialog ("Print / Save as PDF").

## Technology Stack

- [React 19](https://react.dev/) and [TypeScript 5.9](https://www.typescriptlang.org/)
- [Vite 7](https://vite.dev/) build tooling
- [Tailwind CSS 4](https://tailwindcss.com/) plus project CSS design tokens
- [Vitest 4](https://vitest.dev/), [Testing Library](https://testing-library.com/) and jsdom for tests
- No runtime dependencies besides React; no backend, no external API.

## Architecture

```
src/
  domain/       Circuit document, pin/parameter catalog, pure editing operations
  compiler/     Schematic → electrical netlist, pre-checks
  engine/       MNA stamps, linear solver, DC, transient (BE/trapezoidal), Newton–Raphson,
                nonlinear and multi-terminal device models (UI-independent)
  instruments/  Differential probe views, raw-data measurements, plot decimation
  explanation/  Mathematics panel model and bundled source registry
  components/   SVG symbols, palette, unit-aware property forms
  editor/       SVG canvas and pointer/keyboard interaction
  state/        Command history (undo/redo), editor controller, persistence hooks
  library/      Ready-made circuit templates
  persistence/  File format, validation, browser storage
  export/       Schematic, oscilloscope and CSV export
  report/       Academic report
  ui/           Shell, panels, themes, dialogs
tests/          Vitest unit, integration and UI tests
```

The engine does not depend on the UI, persistence, export or report layers. Detailed design documents: [ARCHITECTURE.md](ARCHITECTURE.md), [DESIGN.md](DESIGN.md), [COMPONENTS.md](COMPONENTS.md), [CIRCUITS.md](CIRCUITS.md), [TESTING.md](TESTING.md), [DECISIONS.md](DECISIONS.md), [ROADMAP.md](ROADMAP.md) (project documents are in Turkish).

## Local Installation

Requirements: Node.js 22.12 or newer and npm.

```bash
git clone https://github.com/ErenBatu04/CircuitMath.git
cd CircuitMath
npm ci
npm run dev
```

Open http://127.0.0.1:5173/ . On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`.

Production build and local preview (served under `/CircuitMath/`, like GitHub Pages):

```bash
npm run build
npm run preview
```

Then open http://127.0.0.1:4173/CircuitMath/ .

## Usage

1. Click or drag a component from the left panel onto the canvas. Click it to edit its parameters.
2. Click pins one after another to draw a wire; click empty space to add a waypoint; double-click a wire to add a junction.
3. Add a ground. Choose **DC** or **Transient** in the analysis settings (transient is needed for C/L, AC sources and diodes in dynamic circuits).
4. Press **Başlat** (Run). Results appear in the **Ölçümler** (Measurements) tab.
5. Attach oscilloscope probes in the **Osiloskop** tab, then inspect **Matematik** (Mathematics) and **Kod** (Code).
6. Use the **Devreler** menu to open library circuits, save, import/export and generate the report.

Shortcuts: `R` rotate, `Delete` remove, arrow keys move, `Ctrl+C/V` copy/paste, `Ctrl+Z` undo, `Ctrl+Y` / `Ctrl+Shift+Z` redo, `Ctrl+S` save, `Esc` cancel.

## Testing

```bash
npm test            # Vitest suite
npm run typecheck   # tsc --noEmit
npm run build       # type-check + production build
```

The suite covers the MNA engine against analytic references (resistor networks, RC/RL/RLC, diode and transistor operating points, finite-difference Jacobian checks, KCL and power balance), the editor, the oscilloscope, the mathematics/code panels, the circuit library, persistence, export and the report. Current results are recorded in [TESTING.md](TESTING.md) and [PROGRESS.md](PROGRESS.md).

## Known Limitations

CircuitMath models are educational simplifications:

- **Diodes:** educational model (finite Ron, leakage) or Shockley equation; not tied to a specific commercial part's datasheet. No junction capacitance or reverse recovery.
- **BJT:** Ebers–Moll; no Early effect, breakdown or charge storage.
- **MOSFET:** three-terminal long-channel model; no body diode, body effect or parasitic capacitances.
- **Op-amp:** finite gain, Rin/Rout and rail limits; no bandwidth, slew rate or output current limit.
- **Transformer:** ideal algebraic model; no magnetising inductance, finite coupling or core effects; no physical DC magnetic behaviour.
- **Relay:** RL coil and SPST contact with hysteresis; no mechanical delay, bounce or arcing. Switching time resolution equals the time step *h*.
- **Lamp:** fixed resistance. **Meters:** ideal.
- No AC small-signal (frequency sweep) analysis, noise analysis or temperature effects.
- Fixed time step (no adaptive step control). Dense solver size limits: 128 unknowns for nonlinear/transient analysis, 512 for purely linear DC; transient runs are limited to 20,001 samples.
- Ideal voltage-source/switch loops can produce a singular matrix; the app reports this rather than guessing currents.
- Pause and single-step are not available in this version.
- Vertical component labels can overlap wires in the schematic and in exports.
- Desktop browsers are the primary target; mobile editing is not optimised.

## Roadmap

- **Phase 8B (optional, deferred by decision):** current-flow animation and voltage colouring driven by real simulation data.
- Possible future work: adaptive time stepping, AC small-signal analysis, richer device models, English UI.

## Live Demo

Planned address after the first GitHub Pages deployment: `https://erenbatu04.github.io/CircuitMath/`

**Not published yet.** The deployment workflow ([.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)) is prepared but has not run.

## License

CircuitMath is released under the [MIT License](LICENSE). Third-party dependencies keep their own licenses (the runtime bundle includes React, React DOM and Scheduler, all MIT-licensed).
