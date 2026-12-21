# Scientific problem parser

The Problem & Conditions screen includes a deterministic first-pass parser for English and Vietnamese research descriptions. It extracts only named facts with text evidence, separates those facts from workflow relationships and recommendations, and lists unresolved decisions that change the physical model.

The JSON contract is available at [`schemas/scientific-problem-v1.json`](./schemas/scientific-problem-v1.json). Parser validation checks the document shape, dependency ordering and the rule that all proposed jobs remain blocked. It does not establish that a model is scientifically correct.

For reaction pathways, the draft workflow calls for reviewed initial and final structures, atom mapping, NEB, transition-state refinement and vibrational checks. Those are planning requirements; the parser creates no coordinates and executes no solver. Adsorption-energy drafts identify the clean surface, isolated adsorbate and combined system references.

## Current boundary

The GitHub Pages application is a static client. It can save or export reviewed drafts and local input files. It has no verified connection to a VASP host or scheduler. Real execution needs a separately deployed authenticated backend, a user-authorized compute profile, and a restricted job API. Licensed PAW data must stay on the user's authorized machine. Convergence, magnetic states, slab models, reaction paths and all numerical results require scientific review and actual calculations.

No real VASP calculations or jobs were submitted as part of this parser implementation.
