# Local POTCAR builder

The helper reads the element symbols and species order from a VASP 5 `POSCAR` or `CONTCAR`, then concatenates matching `POTCAR` datasets from a local VASP PAW library. It can be used on Windows, macOS, and Linux with Python 3.10 or newer.

The helper does not contain or upload VASP datasets. Keep the generated `POTCAR` on your own system and follow your VASP license.

## Windows PowerShell

```powershell
python .\tools\build_potcar.py .\POSCAR `
  --potcar-root "D:\VASP\potpaw_PBE.64" `
  --output-dir .\dos
```

Supported layouts are `C/POTCAR`, `C/POTCAR.gz`, `POTCAR.C`, and `POTCAR.C.gz` (including nested folders). Gzip files are decompressed directly in Python; `zcat` is not required. Use one library root per calculation and the functional and PAW release that match your calculation. Multiple matches stop the build rather than silently choosing a release.

## Your MY_PSP libraries

For the supplied Windows paths, run from the project directory:

```powershell
python .\tools\build_potcar.py "C:\path\to\calculation\POSCAR" `
  --potcar-root "C:\Users\DELL\Desktop\Server_installation\MY_PSP\MY_PSP\POT_GGA_PAW_PBE_54" `
  --output-dir "C:\path\to\calculation"
```

To use the other release, change the root to `C:\Users\DELL\Desktop\Server_installation\MY_PSP\MY_PSP\POT_GGA_PAW_PBE`.

If `python` is not installed on PATH, this computer also has a bundled interpreter. Replace `python` above with:

```powershell
& "C:\Users\DELL\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
```

For a POSCAR with `Si C H` and counts `8 2 4`, the helper decompresses and concatenates `POTCAR.Si.gz`, `POTCAR.C.gz`, then `POTCAR.H.gz`. Each species block contributes one potential dataset, regardless of the atom count. Repeated species blocks are preserved. `TITEL` and `VRHFIN` are checked against the requested dataset and element before writing. These checks establish identity, not suitability or convergence for a scientific problem.

No atom-symbol line (VASP 4) means the species cannot be inferred reliably; supply `--species` as documented below.

## macOS / Linux

```bash
python3 tools/build_potcar.py POSCAR \
  --potcar-root /path/to/potpaw_PBE.64 \
  --output-dir dos
```

## Potential variants

The default is an element folder matching the `POSCAR` symbol, for example `C/POTCAR`. To select a variant such as `C_h`, name the library folder explicitly:

```powershell
python .\tools\build_potcar.py .\POSCAR `
  --potcar-root "D:\VASP\potpaw_PBE.64" `
  --output-dir .\dos `
  --map C=C_h
```

Repeat `--map`, for example `--map C=C_h --map N=N --map H=H`, when more than one species needs an explicit selection. If multiple datasets match, the helper stops and asks for a more specific library root instead of choosing one silently.

For POSCAR files that list the same element in more than one species block, use the one-based block number to select a variant for only that block, for example `--map 2=C_h`.

## VASP 4 POSCAR files

If the POSCAR has no element-symbol line, pass symbols in the exact order of its count line:

```powershell
python .\tools\build_potcar.py .\POSCAR `
  --potcar-root "D:\VASP\potpaw_PBE.64" `
  --output-dir .\dos `
  --species C N H
```

The helper writes `POTCAR` and `POTCAR.manifest.json` to the output directory. The manifest records the detected species/count order, selected dataset folders, and SHA-256 checksums. Review it and verify the choice of PAW datasets before submitting VASP. Existing output is protected; use `--force` only when you intend to replace both generated files.
