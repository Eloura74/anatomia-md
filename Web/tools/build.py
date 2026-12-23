#!/usr/bin/env python3
"""Assemble la version web et la version hors ligne.

usage : build.py <donnees du corps> <donnees des organes> <dossier node_modules> <dossier sortie>
  web/      : page publiee, bibliotheques chargees depuis jsDelivr, donnees a cote
  offline/  : un seul fichier HTML autonome (esbuild), utilise par l'installateur
"""
import base64
import json
import pathlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SRC = ROOT / "Web" / "src"
THREE = "0.170.0"
IMPORTS = {
    "three": f"https://cdn.jsdelivr.net/npm/three@{THREE}/build/three.module.js",
    "three/addons/": f"https://cdn.jsdelivr.net/npm/three@{THREE}/examples/jsm/",
    "three-mesh-bvh": "https://cdn.jsdelivr.net/npm/three-mesh-bvh@0.8.3/build/index.module.js",
    "meshoptimizer/decoder": "https://cdn.jsdelivr.net/npm/meshoptimizer@1.3.0/meshopt_decoder_reference.js",
}
# Ensembles de la source dont la geometrie est incomplete ou incoherente (par exemple "right atrium"
# ne contient que la valve tricuspide) : ils ne sont pas proposes.
INCOMPLETE = {"right atrium", "left atrium", "right ventricle", "left ventricle", "myocardium"}
NO_CHAMBER = "Les parois des cavités ne sont pas séparées dans ce modèle : la paroi du cœur est montrée"
# Intitules des visites absents de la version 3.0 du jeu : equivalent disponible et avertissement.
FALLBACK = {
    "right atrium": ("wall of heart", NO_CHAMBER),
    "left atrium": ("wall of heart", NO_CHAMBER),
    "right ventricle": ("wall of heart", NO_CHAMBER),
    "left ventricle": ("wall of heart", NO_CHAMBER),
    "pulmonary trunk": ("pulmonary artery", "Le modèle regroupe les artères pulmonaires"),
    "right superior pulmonary vein": ("pulmonary vein", "Le modèle regroupe les veines pulmonaires"),
    "cecum": ("colon", "Le modèle présente le côlon d'un seul bloc"),
    "ascending colon": ("colon", "Le modèle présente le côlon d'un seul bloc"),
    "transverse colon": ("colon", "Le modèle présente le côlon d'un seul bloc"),
    "descending colon": ("colon", "Le modèle présente le côlon d'un seul bloc"),
    "right main bronchus": ("bronchus", "Le modèle présente les bronches d'un seul bloc"),
    "right bronchial tree": ("bronchus", "Le modèle présente les bronches d'un seul bloc"),
}


def cards():
    out, key = {}, None
    for line in (ROOT / "Content/Lexique/fiches_fr.txt").read_text(encoding="utf-8").splitlines():
        if line.startswith(";"):
            continue
        if line.startswith("@"):
            key = line[1:].strip()
            out[key] = []
        elif key and line.strip():
            out[key].append(line)
    return {k: "\n".join(v) for k, v in out.items()}


def tours(names):
    out = []
    for line in (ROOT / "Content/Lexique/visites_fr.txt").read_text(encoding="utf-8").splitlines():
        if line.startswith(";"):
            continue
        if line.startswith("@"):
            out.append({"title": line[1:].strip(), "source": "", "steps": []})
        elif line.startswith("="):
            out[-1]["source"] = line[1:].strip()
        elif "|" in line:
            wanted, text = (part.strip() for part in line.split("|", 1))
            # La bouche de la source est un ensemble de muscles de la face : montrer les dents et gencives.
            if wanted == "mouth":
                wanted = ";".join(sorted(n for n in names if n.endswith(" tooth")) + ["gingiva"])
            found = [n for n in wanted.split(";") if n in names]
            note = ""
            if not found:
                first = wanted.split(";")[0]
                other, note = FALLBACK.get(first, ("", "Structure absente de ce modèle"))
                found = [other] if other in names else []
            out[-1]["steps"].append({"names": found, "text": text, "note": note})
    return out


def licences(modules):
    parts = [
        "ANATOMIA MD - composants tiers",
        "",
        "Modeles anatomiques : BodyParts3D version 3.0, (C) The Database Center for Life Science,",
        "licence Creative Commons Attribution - Partage dans les memes conditions 2.1 Japon (CC BY-SA 2.1 JP)",
        "https://creativecommons.org/licenses/by-sa/2.1/jp/",
        "Copie obtenue via https://github.com/Kevin-Mattheus-Moerman/BodyParts3D",
        "Modifications : surfaces simplifiees et quantifiees. Les modeles derives restent sous la meme licence.",
        "",
        "Organes detailles : Human Reference Atlas (HuBMAP, NIH), corps masculin v2.0, https://humanatlas.io",
        "licence Creative Commons Attribution 4.0 International (CC BY 4.0)",
        "https://creativecommons.org/licenses/by/4.0/",
        "Construit a partir du Visible Human (National Library of Medicine) et de l'atlas cerebral Allen.",
        "Modifications : quantification, triangles redondants retires (0,01 mm), gros vaisseaux recoupes pres du coeur,",
        "couleurs et grain de surface illustratifs, noms francais ajoutes.",
    ]
    for name, file in (("three", "LICENSE"), ("three-mesh-bvh", "LICENSE"), ("meshoptimizer", "LICENSE.md")):
        parts += ["", "=" * 70, name, "=" * 70, (modules / name / file).read_text(encoding="utf-8")]
    return "\n".join(parts) + "\n"


def main():
    data, organs, modules, out = (pathlib.Path(a).resolve() for a in sys.argv[1:5])
    meta = json.loads((data / "atlas.json").read_text(encoding="utf-8"))
    meta["groups"] = [g for g in meta["groups"] if g["en"] not in INCOMPLETE]
    names = {p["en"] for p in meta["parts"]} | {g["en"] for g in meta["groups"]}
    meta["cards"] = cards()
    meta["tours"] = tours(names)
    blobs = {"atlas": json.dumps(meta, ensure_ascii=False, separators=(",", ":"))}
    for layer, info in meta["files"].items():
        packed = base64.b64encode((data / info["name"]).read_bytes()).decode()
        blobs[f"layer{layer}"] = json.dumps({"b64": packed})

    catalog = json.loads((organs / "organs.json").read_text(encoding="utf-8"))
    for organ in catalog["organs"]:
        packed = base64.b64encode((organs / f"organ_{organ['id']}.bin").read_bytes()).decode()
        blobs[f"organ_{organ['id']}"] = json.dumps({"b64": packed})
        thumb = organs / "thumbs" / f"{organ['id']}.jpg"
        if thumb.exists():
            organ["thumb"] = "data:image/jpeg;base64," + base64.b64encode(thumb.read_bytes()).decode()
    blobs["organs"] = json.dumps(catalog, ensure_ascii=False, separators=(",", ":"))

    page = (SRC / "index.html").read_text(encoding="utf-8")
    web = out / "web"
    shutil.rmtree(web, ignore_errors=True)
    (web / "data").mkdir(parents=True)
    for name in ("style.css", "app.js", "viewer.js", "layout.js", "studio.js"):
        shutil.copy(SRC / name, web / name)
    for name, text in blobs.items():
        (web / "data" / f"{name}.json").write_text(text, encoding="utf-8")
    import_map = '<script type="importmap">' + json.dumps({"imports": IMPORTS}) + "</script>"
    (web / "index.html").write_text(
        page.replace("<!-- import-map -->", import_map)
            .replace("<!-- app -->", '<script type="module" src="app.js"></script>'), encoding="utf-8")

    offline = out / "offline"
    offline.mkdir(parents=True, exist_ok=True)
    bundle = offline / "bundle.js"
    subprocess.run([str(modules / ".bin" / "esbuild"), str(SRC / "app.js"), "--bundle", "--format=iife",
                    "--minify", "--legal-comments=inline", f"--outfile={bundle}",
                    f"--alias:meshoptimizer/decoder={modules / 'meshoptimizer' / 'meshopt_decoder_reference.js'}"],
                   check=True, env={"NODE_PATH": str(modules), "PATH": "/usr/bin:/bin:/opt/node22/bin"})
    script = bundle.read_text(encoding="utf-8").replace("</script", "<\\/script")
    bundle.unlink()
    embedded = "".join(
        f'<script type="application/json" id="data-{name}">' + text.replace("</", "<\\/") + "</script>\n"
        for name, text in blobs.items())
    html = (page.replace('<link rel="stylesheet" href="style.css">',
                         "<style>\n" + (SRC / "style.css").read_text(encoding="utf-8") + "</style>")
                .replace("<!-- import-map -->", "")
                .replace("<!-- app -->", embedded + "<script>\n" + script + "</script>"))
    (offline / "AnatomiaMD.html").write_text(html, encoding="utf-8")
    (offline / "LICENCES.txt").write_text(licences(modules), encoding="utf-8-sig", newline="\r\n")
    print("web :", sum(f.stat().st_size for f in web.rglob("*") if f.is_file()) // 1024, "Ko")
    print("hors ligne :", (offline / "AnatomiaMD.html").stat().st_size // 1024, "Ko")


if __name__ == "__main__":
    main()
