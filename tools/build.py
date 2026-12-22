"""Build the shareable page using only Python's standard library."""
from pathlib import Path
from html import escape
import json
import shutil

ROOT = Path(__file__).resolve().parents[1]
template = (ROOT / 'src/page-template.html').read_text(encoding='utf-8')
fragment = (ROOT / 'src/app.html').read_text(encoding='utf-8')
theme = (ROOT / 'src/theme.css').read_text(encoding='utf-8')
if fragment.count('__SURFACE_THEME_CSS__') != 1:
    raise ValueError('Expected exactly one application theme placeholder')
fragment = fragment.replace('__SURFACE_THEME_CSS__', theme)
inventory = json.loads((ROOT / 'data/literature-seed.json').read_text(encoding='utf-8'))
source_marker = '__LITERATURE_SOURCES_JSON__'
if fragment.count(source_marker) != 1:
    raise ValueError('Expected exactly one literature sources placeholder')
fragment = fragment.replace(source_marker, json.dumps(inventory['sources'], ensure_ascii=False).replace('</', '<\\/'))
viewer_marker = '__STRUCTURE_VIEWER_JS__'
if fragment.count(viewer_marker) != 1:
    raise ValueError('Expected exactly one structure viewer placeholder')
viewer = (ROOT / 'src/structure-viewer.js').read_text(encoding='utf-8')
fragment = fragment.replace(viewer_marker, viewer.replace('</script', '<\\/script'))
demo_lifecycle_marker = '__DEMO_JOB_LIFECYCLE_JS__'
if fragment.count(demo_lifecycle_marker) != 1:
    raise ValueError('Expected exactly one demo job lifecycle placeholder')
fragment = fragment.replace(demo_lifecycle_marker, (ROOT / 'src/demo-job-lifecycle.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
structure_configuration_marker = '__STRUCTURE_CONFIGURATION_JS__'
if fragment.count(structure_configuration_marker) != 1:
    raise ValueError('Expected exactly one structure configuration placeholder')
fragment = fragment.replace(structure_configuration_marker, (ROOT / 'src/structure-configuration.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
diamond_slab_marker = '__DIAMOND_SLAB_BUILDER_JS__'
if fragment.count(diamond_slab_marker) != 1:
    raise ValueError('Expected exactly one diamond slab builder placeholder')
fragment = fragment.replace(diamond_slab_marker, (ROOT / 'src/diamond-slab-builder.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
potcar_marker = '__POTCAR_BUILDER_JS__'
if fragment.count(potcar_marker) != 1:
    raise ValueError('Expected exactly one POTCAR builder placeholder')
fragment = fragment.replace(potcar_marker, (ROOT / 'src/potcar-builder.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
neb_path_marker = '__NEB_PATH_BUILDER_JS__'
if fragment.count(neb_path_marker) != 1:
    raise ValueError('Expected exactly one NEB path builder placeholder')
fragment = fragment.replace(neb_path_marker, (ROOT / 'src/neb-path-builder.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
hydrogen_abstraction_marker = '__HYDROGEN_ABSTRACTION_BUILDER_JS__'
if fragment.count(hydrogen_abstraction_marker) != 1:
    raise ValueError('Expected exactly one hydrogen abstraction builder placeholder')
fragment = fragment.replace(hydrogen_abstraction_marker, (ROOT / 'src/hydrogen-abstraction-builder.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
fragment = fragment.replace('__ADSORPTION_STRUCTURE_BUILDER_JS__', (ROOT / 'src/adsorption-structure-builder.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
planner_marker = '__RESEARCH_PLANNER_JS__'
if fragment.count(planner_marker) != 1:
    raise ValueError('Expected exactly one research planner placeholder')
planner = (ROOT / 'src/research-planner.js').read_text(encoding='utf-8')
fragment = fragment.replace(planner_marker, planner.replace('</script', '<\\/script'))
assistant_marker = '__RESEARCH_ASSISTANT_JS__'
if fragment.count(assistant_marker) != 1:
    raise ValueError('Expected exactly one research assistant placeholder')
assistant = (ROOT / 'src/research-assistant.js').read_text(encoding='utf-8')
fragment = fragment.replace(assistant_marker, assistant.replace('</script', '<\\/script'))
reading_marker = '__PAPER_READING_JS__'
if fragment.count(reading_marker) != 1:
    raise ValueError('Expected exactly one paper reading placeholder')
reading = (ROOT / 'src/paper-reading.js').read_text(encoding='utf-8')
fragment = fragment.replace(reading_marker, reading.replace('</script', '<\\/script'))
workflow_marker = '__PAPER_WORKFLOW_JS__'
if fragment.count(workflow_marker) != 1:
    raise ValueError('Expected exactly one multi-agent workflow placeholder')
fragment = fragment.replace(workflow_marker, (ROOT / 'src/paper-workflow.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
evidence_marker = '__PAPER_EVIDENCE_JS__'
if fragment.count(evidence_marker) != 1:
    raise ValueError('Expected exactly one paper evidence placeholder')
fragment = fragment.replace(evidence_marker, (ROOT / 'src/paper-evidence.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
paper_model_marker = '__PAPER_MODEL_JS__'
if fragment.count(paper_model_marker) != 1:
    raise ValueError('Expected exactly one paper model placeholder')
paper_model = (ROOT / 'src/paper-model.js').read_text(encoding='utf-8')
fragment = fragment.replace(paper_model_marker, paper_model.replace('</script', '<\\/script'))
l01_handoff_marker = '__L01_MODEL_HANDOFF_JS__'
if fragment.count(l01_handoff_marker) != 1:
    raise ValueError('Expected exactly one L01 model handoff placeholder')
l01_handoff = (ROOT / 'src/l01-model-handoff.js').read_text(encoding='utf-8')
fragment = fragment.replace(l01_handoff_marker, l01_handoff.replace('</script', '<\\/script'))
hydrogenated_builder_marker = '__HYDROGENATED_SURFACE_BUILDER_JS__'
if fragment.count(hydrogenated_builder_marker) != 1:
    raise ValueError('Expected exactly one hydrogenated surface builder placeholder')
fragment = fragment.replace(hydrogenated_builder_marker, (ROOT / 'src/hydrogenated-surface-builder.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
problem_parser_marker = '__SCIENTIFIC_PROBLEM_PARSER_JS__'
if fragment.count(problem_parser_marker) != 1:
    raise ValueError('Expected exactly one scientific problem parser placeholder')
problem_parser = (ROOT / 'src/scientific-problem-parser.js').read_text(encoding='utf-8')
fragment = fragment.replace(problem_parser_marker, problem_parser.replace('</script', '<\\/script'))
vasp_validator_marker = '__VASP_INPUT_VALIDATOR_JS__'
if fragment.count(vasp_validator_marker) != 1:
    raise ValueError('Expected exactly one VASP input validator placeholder')
fragment = fragment.replace(vasp_validator_marker, (ROOT / 'src/vasp-input-validator.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
vasp_incar_marker = '__VASP_INCAR_PROFILES_JS__'
if fragment.count(vasp_incar_marker) != 1:
    raise ValueError('Expected exactly one VASP INCAR profiles placeholder')
fragment = fragment.replace(vasp_incar_marker, (ROOT / 'src/vasp-incar-profiles.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
vasp_result_marker = '__VASP_RESULT_PARSER_JS__'
if fragment.count(vasp_result_marker) != 1:
    raise ValueError('Expected exactly one VASP result parser placeholder')
fragment = fragment.replace(vasp_result_marker, (ROOT / 'src/vasp-result-parser.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
input_package_marker = '__INPUT_DRAFT_PACKAGE_JS__'
if fragment.count(input_package_marker) != 1:
    raise ValueError('Expected exactly one input draft package placeholder')
fragment = fragment.replace(input_package_marker, (ROOT / 'src/input-draft-package.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
workflow_package_marker = '__WORKFLOW_DRAFT_PACKAGE_JS__'
if fragment.count(workflow_package_marker) != 1:
    raise ValueError('Expected exactly one workflow draft package placeholder')
fragment = fragment.replace(workflow_package_marker, (ROOT / 'src/workflow-draft-package.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
demo_project_marker = '__DEMO_PROJECT_JS__'
if fragment.count(demo_project_marker) != 1:
    raise ValueError('Expected exactly one demo project placeholder')
fragment = fragment.replace(demo_project_marker, (ROOT / 'src/demo-project.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
profile = json.loads((ROOT / 'data/l01-model.json').read_text(encoding='utf-8'))
if fragment.count('__L01_PROFILE_JSON__') != 1:
    raise ValueError('Expected exactly one L01 model profile placeholder')
fragment = fragment.replace('__L01_PROFILE_JSON__', json.dumps(profile, ensure_ascii=False).replace('</', '<\\/'))
marker = '__SURFACE_APP_ESCAPED__'
if template.count(marker) != 1:
    raise ValueError('Expected exactly one application placeholder')
page = template.replace(marker, escape(fragment))
page = page.replace('</head>', '<style>\n' + theme + '\n</style>\n</head>', 1)
dialog = (ROOT / 'src/paper-search-dialog.html').read_text(encoding='utf-8')
bridge = (ROOT / 'src/paper-search-bridge.js').read_text(encoding='utf-8')
if dialog.count('__PAPER_SEARCH_BRIDGE_JS__') != 1:
    raise ValueError('Expected exactly one paper search bridge placeholder')
dialog = dialog.replace('__PAPER_SEARCH_BRIDGE_JS__', bridge.replace('</script', '<\\/script'))
page = page.replace('</body>', dialog + '\n</body>', 1)
# Top-level navigation (outside the sandboxed application iframe).
literature_nav = (
    '<div id="surface-utility-bar"><span>DIAMOND SURFACE RESEARCH</span>'
    '<a href="./literature-search.html">Explore scientific literature ↗</a></div>'
)
page = page.replace('<body>', '<body class="surface-host">\n' + literature_nav, 1)
out = ROOT / 'site/index.html'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(page, encoding='utf-8')
docs_page = ROOT / 'docs/index.html'
docs_page.parent.mkdir(parents=True, exist_ok=True)
docs_page.write_text(page, encoding='utf-8')
literature = (ROOT / 'src/literature-search.html').read_text(encoding='utf-8')
if literature.count('__SURFACE_THEME_CSS__') != 1:
    raise ValueError('Expected exactly one literature theme placeholder')
literature = literature.replace('__SURFACE_THEME_CSS__', theme)
curated_marker = '__NITROGEN_LATTICE_REFERENCES__'
if literature.count(curated_marker) != 1:
    raise ValueError('Expected exactly one nitrogen literature placeholder')
curated = []
for source in inventory['sources']:
    if source['id'] not in {'L01', 'L05', 'L06', 'L07', 'L08', 'L09'}:
        continue
    curated.append(
        '<article class="panel"><p class="meta">'
        + escape(source['id'] + ' · ' + source['year']) + '</p><h3>'
        + escape(source['title']) + '</h3><p class="muted">'
        + escape(source['authors']) + '</p><div class="actions"><a href="'
        + escape(source['url'], quote=True)
        + '" target="_blank" rel="noopener noreferrer">DOI ↗</a><a href="'
        + escape(source['open'], quote=True)
        + '" target="_blank" rel="noopener noreferrer" data-i18n="curatedSource">Publisher / preprint ↗</a></div></article>'
    )
literature = literature.replace(curated_marker, '\n'.join(curated))
for destination in [ROOT / 'literature-search.html',
                    ROOT / 'site/literature-search.html',
                    ROOT / 'docs/literature-search.html']:
    destination.write_text(literature, encoding='utf-8')
(ROOT / 'index.html').write_text(page, encoding='utf-8')
for directory in [ROOT, ROOT / 'site', ROOT / 'docs']:
    (directory / '.nojekyll').write_text('', encoding='utf-8')
for directory in [ROOT / 'site', ROOT / 'docs']:
    helper_dir = directory / 'tools'
    helper_dir.mkdir(parents=True, exist_ok=True)
    for helper_name in ['build_potcar.py', 'POTCAR_BUILDER.md']:
        shutil.copy2(ROOT / 'tools' / helper_name, helper_dir / helper_name)
    schema_dir = directory / 'schemas'
    schema_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / 'data/scientific-problem.schema.json', schema_dir / 'scientific-problem-v1.json')
print('Built main page and literature search for root, site and docs')
