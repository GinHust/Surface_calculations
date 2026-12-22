# KICETIC-surface · Surface Compute Lab

The paper workspace now coordinates four server-side agents for evidence extraction, cited-method reconstruction, calculation planning and scientific critique. It accepts local PDF/text and exports VASP/QE draft TAR packages with provenance and explicit blockers. See the [Vietnamese workflow guide](docs/multi-agent-research.vi.md). Build with `node tools/build.mjs` when Python is unavailable.

An English-language interface mockup for a small diamond-growth research group: literature data → problem definition → DFT input drafts → simulated cluster jobs → results → kinetics / COMSOL transfer.

The periodic structure editor supports POSCAR-synchronized atom edits and minimum-image distance, bond-angle, and signed dihedral measurements. The periodic measurements use a reduced lattice basis and a bounded exhaustive search, including skew cells.

[한국어 안내](docs/SHARING.ko.md) · [Research survey and module notes](docs/research-and-modules.ko.md)

## Preview locally

Open `site/index.html` in a current browser. A server, Python, and a DFT installation are not needed to view the prebuilt page. Internet access is needed for the exported viewer's external runtime assets. The interface uses English, including for previously saved language preferences. Preferences are saved in this browser when storage is available; there is no shared backend.

## Publish with GitHub Pages

1. Create an empty GitHub repository, for example `surface-compute-lab`.
2. Upload this folder's **contents**, preserving `src`, `tools`, `site`, `data`, `docs`, and `.github/workflows/pages.yml`. Do not upload the ZIP file itself or nest the whole folder inside another folder.
3. Commit to `main`.
4. In **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**.
5. In **Actions → Deploy Surface Compute Lab**, run the workflow if necessary. The successful deployment provides the shareable URL.

The workflow follows [GitHub's custom Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). Repository-plan and organization settings determine whether Pages is available.

If browser upload omits the hidden `.github` folder, use the simpler alternative: **Settings → Pages → Deploy from a branch → main → /docs**. A prebuilt copy is included at `docs/index.html`. After future changes, run the build script to update both page copies.

## Update the mockup

- Edit `src/app.html`: interface, translations, example data, and demo logic.
- Run `python tools/build.py` (Python 3, no third-party packages).
- Open `site/index.html` to review, then commit changed files.
- `src/page-template.html` contains the exported viewer shell; normally leave it unchanged.
- `data/literature-seed.json` is the initial research inventory. The build embeds its source records into the application and generates the selected nitrogen-incorporation references on Literature Search. Rebuild after updating this JSON.

## What works

The independent AI backend is deployed on [Vercel](https://surface-paper-analysis.vercel.app/health) with AI Gateway OIDC authentication. Live AI calls currently require the account owner to satisfy the Gateway's payment-card requirement for free credits; backend readiness is separate from AI availability. See the [Vercel guide and actual verification status](docs/vercel-backend.vi.md). The previous [Render setup](docs/paper-reading.vi.md#thiết-lập-nhanh-với-render) remains an optional alternative.

- **Paper → evidence → questions → problem**: search results now have **Read & define problem** to transfer paper metadata and abstract into Problem & Conditions. Add local PDF/text sections with page/section locations, connect an independently hosted analysis service, review cited findings, answer clarification questions, re-analyze, then create a reviewed Planner model. The adsorption plan now requires separate relaxation and matched static-energy steps for the clean slab, isolated adsorbate and combined system before evaluating `E_ads`; a relaxation energy cannot substitute for one of those static references. The server rejects quotes absent from the supplied text; that check does not establish scientific correctness. The frontend explicitly shows when AI is not connected. Backend implementation and deployment requirements: [Vietnamese guide](docs/paper-reading.vi.md). The backend is not deployed or configured by the static Pages build.
- **Question suggestions & research synthesis** in Problem & Conditions: enter an objective, research gap, hypothesis and model scope; select evidence; compare four transparent question templates. The brief summarizes evidence and caveats, target quantities, decision criteria, controls and missing inputs. The problem parser shows user-defined, physically derived, recommended and missing parameters with their evidence or rationale before the user approves handoff. Create an editable model plan in Research Planner, or export the brief as JSON. Uses local rules, with browser persistence through the existing state bridge; no AI service or API key is required. See the [Vietnamese guide](docs/research-assistant.vi.md).
- **Research Planner**: source-linked questions, multiple material configurations, provenance/assumptions, attached coordinate files, matched comparison groups, and dependency-aware calculation plans. Available as an optional Advanced comparison planning button inside Problem & Conditions. Includes adsorption/NEB planning templates, browser persistence and JSON import/export. See the [Vietnamese guide](docs/research-planner.vi.md).
- **L01 computational-problem definition**: puts the paper's claim, control/treatment systems, path-specific activation-barrier equations, required state coordinates, and shared VASP/PBE evidence ahead of structure generation. It can save two model definitions before coordinates exist; the planner then marks missing structures as blockers. Optional slab generation/3D preview and a VASP draft bundle follow the definition. Reaction endpoints/images are not fabricated and the package is not runnable until coordinates, licensed PAW files, and convergence/cluster settings are supplied. This is paper-specific and does not run DFT.
- **CH3 adsorption comparison draft**: from a loaded H-terminated slab, explicitly selects a bonded surface C–H pair and builds clean-slab, slab + CH3, and isolated-CH3 POSCAR drafts for preview. Its ZIP now lays out three relaxation jobs, three matched static-energy drafts, and an `E_ads` extraction node in a blocked `workflow.json` DAG. This open-shell CH3 workflow requires shared `ISPIN=2`; initial moments and plausible converged magnetic states still need researcher review. Static steps require their matching reviewed `CONTCAR` copied to `POSCAR`; all geometries, PAW, and convergence settings remain review items. It does not submit jobs or run VASP.
- **VASP DOS template**: `INCAR.DOS.draft` follows the supplied DOS settings and is included in each model's downloadable calculation bundle. It is a static post-processing step (`NSW = 0`, `ICHARG = 11`) and requires the matching converged SCF `CHGCAR`, structure, pseudopotentials, spin setup, and a k-point mesh converged for the DOS. It is a draft and does not run VASP.
- **Editable k-point meshes in Input Builder**: surface relaxation defaults to a user-editable `3 3 1` Monkhorst-Pack mesh; VASP DOS defaults to an editable `21 21 1` Gamma-centered mesh from the supplied example. The generated `KPOINTS` preview and download reflect the displayed values. Both are starting values that need convergence checks for the actual cell.
- **Task-specific VASP INCAR profiles**: surface relaxation, fixed-geometry static SCF, and NEB now receive different ionic tags and visible rationales; the separate DOS template is preserved. The same profile module also provides reviewed starting templates for bulk relaxation, isolated molecules, and finite-difference frequencies for future UI selection. HSE06 emits the documented `LHFCALC`, `GGA`, and `HFSCREEN` settings. All remain drafts requiring structure, PAW, k-point, spin, dipole, VASP-version and convergence review. See the [VASP hybrid-functional settings](https://vasp.at/wiki/List_of_hybrid_functionals).
- **Local POTCAR helper**: `tools/build_potcar.py` reads species and order from POSCAR/CONTCAR and assembles matching dataset files from a user-selected local VASP library. The Input Builder links to the helper and its instructions. It never uploads or redistributes licensed POTCAR content; review the generated manifest and potential choices before a run.
- **Browser POTCAR builder** in Input Builder (VASP): automatically reads the active POSCAR's species order/counts, then accepts a local licensed potential folder and lets you review dataset variants. It builds POTCAR in memory, offers POTCAR and manifest downloads, and passes the bytes only to the in-page structural order checker. The checker confirms POTCAR VRHFIN identities and manifest sequence against the generated input POSCAR; it does not check dataset suitability or convergence. Supports `POTCAR.C.gz`, `C/POTCAR.gz` and uncompressed equivalents using browser-native gzip decompression. Choose `POT_GGA_PAW_PBE` or `POT_GGA_PAW_PBE_54`; both releases may be selected via their parent folder. Potential bytes stay in tab memory and are never uploaded, persisted or included in draft packages. Local directory access requires explicit selection and must be renewed after page reload. Missing, ambiguous, corrupt or mismatched potentials block generation. Requires a browser supporting directory selection and `DecompressionStream`.
- **Browser result extraction**: import OUTCAR, OSZICAR, `vasprun.xml`, and POSCAR files to extract energy markers, reported relaxation convergence, maximum force, NEB path estimates, and adsorption energy. Adsorption references use `adsorption/clean`, `adsorption/adsorbate`, and `adsorption/combined` folders; the parser checks atom balance, matching slab cells, electronic `aborting loop because EDIFF is reached` markers, shared OUTCAR method tags and matching `TITEL` strings for shared elements before applying `E_ads = E(combined) − E(clean slab) − E(isolated adsorbate)`. Results retain file/line provenance. It does not verify POTCAR checksums, k-point or supercell convergence, run provenance, scientific validity, or transition-state identity.
- **VASP / QE draft package**: download generated text inputs, job-script drafts and the blocked run manifest together as a USTAR archive. After research-parser handoff, the manifest carries the target observable and full dependency graph; changing the manual task selector clears the selected-step mapping. When present, the archive also creates `workflow/jobs/<id>-<task>/calculation.json` records with parents, required inputs, expected outputs, blockers and task-specific convergence decisions left for review. Licensed potential files, credentials and result files are excluded. The archive is a transfer aid, not a runnable calculation or a job submission.
- English-only interface with shared screen and calculation state.
- Embedded [3Dmol.js](https://3dmol.org/) structure viewer/editor in **Problem & Conditions**: open POSCAR / CONTCAR (with element names), `.vasp`, `.cif`, or `.xyz`; switch between orthographic XY / XZ / YZ views and free rotation, toggle the unit cell and inferred bonds, zoom, and save PNG images. For VASP structures, click an atom or enter its index, edit Direct coordinates and selective-dynamics flags, explicitly add/delete atoms, and measure periodic minimum-image distances or three-atom angles; edits regenerate the POSCAR and reload the 3D model. Undo/redo and POSCAR text editing are available. A new element appends a POSCAR species block, and composition changes invalidate local POTCAR review. Measurements are geometric outputs and do not establish chemical validity.
- **Hydrogenated diamond surface builder** in Problem & Conditions: generate symmetric diamond (100)-(2×1) geometric starting slabs with adjustable in-plane repeats, carbon-plane count, vacuum, assumed C–C/C–H lengths, and fully fixed bottom carbon planes. The generated POSCAR is unrelaxed and must be reviewed and converged.
- **NEB starting-path builder** in Problem & Conditions: upload relaxed IS/FS POSCARs, confirm index-by-index atom mapping, and generate the endpoints plus five default intermediate image folders using periodic fractional-coordinate interpolation. It rejects mismatched cells, species order/counts, or selective flags. The ZIP contains draft NEB INCAR/KPOINTS files and a blocker manifest; it does not discover reaction chemistry, validate a transition state, include licensed POTCAR, or submit VASP.
- **Hydrogen-abstraction endpoint constructor** in Problem & Conditions: from the active slab POSCAR, choose a surface H and enter Cartesian positions for the initial H atom and final H2 center/orientation. It preserves stoichiometry and POSCAR atom mapping, records the nearest C association and geometry assumptions, and exports separate IS/FS POSCAR drafts plus a blocked `workflow.json` DAG for endpoint relaxations, mapping review, NEB, TS verification and later vibrational/rate work. Both endpoints are unrelaxed and must be reviewed and relaxed consistently before use in the NEB builder; no reaction coordinates are inferred.
- Literature search, source links, and seed-data download.
- **Find papers online** opens paper search inside the website from Literature, using the current keywords. **Find related papers** in Problem & Conditions uses the current research question. Closing the search returns to the same calculation screen; unchanged searches retain their results. The full search page remains available.
- Problem and condition editing; VASP / Quantum ESPRESSO **draft** input generation.
- Slurm / PBS job-script drafts and simulated job-state progression.
- Synthetic result plots and an adjustable TST demonstration.
- Example JSON / CSV downloads for kinetics integration.

## Scope and data

The VASP input preflight parser honors POSCAR scalar, negative target-volume, and component-wise scaling, converts Cartesian positions to fractional coordinates, validates selective-dynamics flags, and reports the cell volume and a periodic minimum pair distance. Distances below 0.35 Å are flagged as likely overlaps and those below 0.65 Å as close pairs for review. These fixed thresholds are only geometry screens: they do not establish bonding, chemistry, a valid slab, or scientific suitability. Structures above 300 atoms skip the pair screen.

No real SSH, server uploads, scheduler submissions, VASP / QE calculations, or COMSOL execution are performed. Result extraction runs only in the browser on files selected by the user. The structure viewer reads local files in browser memory; reopen the file after a page refresh. Viewing does not validate the structure for computation or populate generated input drafts. Generated drafts have unresolved structure and pseudopotential requirements and are not runnable input packages. POTCAR / UPF files and credentials are not included.

The viewer loads 3Dmol.js **2.5.5** from jsDelivr on first use and requires internet access and WebGL. It accepts up to 5 MB / 10,000 displayed atoms and shows the first XYZ frame. XYZ cell metadata is not interpreted; CIF symmetry handling is provided by 3Dmol. POSCAR scalar, negative-volume, and three-component scaling are normalized before rendering. Cartesian view axes are not necessarily crystallographic planes for tilted cells. Bonds are inferred from distances. The built-in diamond example is an ideal unit cell, not a reconstructed surface slab or a calculation result. The L01 builder's generated slab coordinates use stated, adjustable bond-length assumptions and require geometry relaxation and independent structural review. They are not author coordinates; reaction geometries and transition states are not inferred from paper figures. QE `.in` files must be converted to a supported format first.

The result reader extracts VASP OUTCAR `f=` / `f/i=` vibrational frequency rows and their file/line locations. It reports a one-half sum of listed real-mode energies as a review-only ZPE estimate only when no imaginary mode is present; an imaginary mode suppresses that estimate. The reader does not verify the mobile-atom scope or mode completeness, and an imaginary-mode count alone does not establish a transition state. These records follow VASP's [finite-difference phonon output format](https://vasp.at/wiki/Phonons_from_finite_differences).

Results and example free-energy barriers are synthetic. Quantitative literature barriers remain `null` pending primary-source verification. Twelve source records and five reaction candidates are included. Source links and verification limits are documented in the research notes. This is a static prototype, not a shared research database or a restricted-access collaboration service.

## Repository structure

```text
src/app.html                  Editable bilingual application fragment
src/structure-viewer.js       Embedded structure viewer and format validation
src/research-planner.js       Research plans, configuration records and comparison checks
src/paper-model.js            Paper-grounded L01 model construction and POSCAR drafts
data/l01-model.json           Reported L01 settings, source locations and explicit assumptions
src/page-template.html        Exported viewer shell
tools/build.py                Rebuild standalone pages
site/index.html               GitHub Actions deployment target
docs/index.html               Optional branch-based Pages target
data/literature-seed.json     Initial source and reaction inventory
docs/SHARING.ko.md            Korean upload instructions
docs/research-and-modules.ko.md  Research scope and module plan
.github/workflows/pages.yml   Pages build and deployment
```

Run `node --test tests/*.test.cjs` to check coordinate normalization, malformed-file handling, scientific planning checks, JSON round-trips and Literature → Planner → draft-manifest integration. `tests/fixtures/` includes small POSCAR, CIF and XYZ files for browser checks. Rebuild with `python tools/build.py` after changing application source files.

Research plans are not solver submissions. Attached coordinates persist in browser state when storage is available and are included in plan JSON exports; generated DFT input packages remain drafts without automatic coordinate/pseudopotential insertion. A complete planning record does not establish physical validity. Composition/cell checks require POSCAR; CIF remains a preview and XYZ lacks a periodic cell. Limits: eight problems, forty configurations/groups per problem, 200 KiB per coordinate file, 1 MiB per planning document. The standalone shell permits up to 2 MiB of widget state to accommodate the planning document and current draft context.

The viewer was exported from the visualization used during design. External runtime resources remain referenced in the exported shell. No project-wide license is assigned in this package; choose one before licensing or redistributing the project more broadly. Referenced publications and software retain their respective rights and licenses.
