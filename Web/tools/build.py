#!/usr/bin/env python3
"""Assemble le site (Vercel) et la version hors ligne.

usage : build.py <donnees du corps> <donnees des organes> <dossier node_modules>
  public/   : site statique deploye (donnees binaires, script regroupe, service worker)
  private/  : organes de l'offre payante, servis uniquement par la fonction api/
  dist/offline/ : un seul fichier HTML autonome, utilise par l'installateur Windows
"""
import base64
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SRC = ROOT / "Web" / "src"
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


def correct(meta, catalog):
    """Applique les corrections documentees des noms de la source (Content/Lexique/corrections_source.json)."""
    rules = json.loads((ROOT / "Content/Lexique/corrections_source.json").read_text(encoding="utf-8"))
    sets = {o["id"]: o["parts"] for o in catalog["organs"]} | {"corps": meta["parts"]}
    opposite = {"left": "right", "right": "left", "L": "R", "R": "L"}
    for rule in rules["inverser_cotes"]:
        parts = sets[rule["organe"]]
        key, pattern = ("noms", "en") if "noms" in rule else ("ids", "id")
        matched = {p[pattern]: p for p in parts if re.search(rule[key], p[pattern])}
        assert matched, f"correction sans objet : {rule[key]}"
        names = {k: (p["fr"], p["en"]) for k, p in matched.items()}
        for k, p in matched.items():
            twin = re.sub(r"(?<![a-zA-Z])(left|right|L|R)(?![a-zA-Z])", lambda m: opposite[m[0]], k)
            assert twin != k and twin in names, f"pas de symetrique pour {k}"
            p["fr"], p["en"] = names[twin]
    for rule in rules["noms_a_verifier"]:
        matched = [p for p in sets[rule["organe"]] if re.search(rule["ids"], p["id"])]
        assert matched, f"correction sans objet : {rule['ids']}"
        for p in matched:
            side = "côté droit" if "(right)" in p["en"] else "côté gauche"
            p["origin"] = p["en"].rsplit(" (", 1)[0]
            p["fr"] = f"aire corticale à vérifier {rule['repere']} ({side})"
            p["en"] = f"unverified cortical area {rule['repere']} ({'right' if side == 'côté droit' else 'left'})"
            p["unverified"] = True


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
        "couleurs et grain de surface illustratifs, noms francais ajoutes, noms errones de la source corriges",
        "(cotes gauche/droite inverses, trois aires corticales marquees a verifier).",
    ]
    for name, file in (("three", "LICENSE"), ("three-mesh-bvh", "LICENSE"), ("meshoptimizer", "LICENSE.md"), ("qrcode-generator", "LICENSE")):
        source = modules / name / file
        text = source.read_text(encoding="utf-8") if source.exists() else "Licence MIT, (c) Kazuhiko Arase. https://github.com/kazuhikoarase/qrcode-generator"
        parts += ["", "=" * 70, name, "=" * 70, text]
    return "\n".join(parts) + "\n"


def bundle(modules, work, build):
    target = work / "app.js"
    subprocess.run([str(modules / ".bin" / "esbuild"), str(SRC / "app.js"), "--bundle", "--format=iife", "--target=es2022",
                    "--minify", "--legal-comments=inline", f'--define:BUILD="{build}"', f"--outfile={target}"],
                   check=True, env={"NODE_PATH": str(modules), "PATH": "/usr/bin:/bin:/opt/node22/bin"})
    script = target.read_text(encoding="utf-8")
    target.unlink()
    return script


def compact(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def main():
    data, organs, modules = (pathlib.Path(a).resolve() for a in sys.argv[1:4])
    plans = json.loads((ROOT / "server/plans.json").read_text(encoding="utf-8"))
    meta = json.loads((data / "atlas.json").read_text(encoding="utf-8"))
    meta["groups"] = [g for g in meta["groups"] if g["en"] not in INCOMPLETE]
    names = {p["en"] for p in meta["parts"]} | {g["en"] for g in meta["groups"]}
    meta["cards"] = cards()
    meta["tours"] = tours(names)
    catalog = json.loads((organs / "organs.json").read_text(encoding="utf-8"))
    for organ in catalog["organs"]:
        organ["premium"] = organ["id"] not in plans["free_organs"]
    correct(meta, catalog)
    unknown = set(plans["free_organs"]) - {o["id"] for o in catalog["organs"]}
    assert not unknown, f"server/plans.json : organes inconnus {unknown}"

    # L'empreinte des sources et des donnees sert de numero de version au cache.
    digest = hashlib.sha256()
    for f in sorted(p for p in SRC.rglob("*") if p.is_file()) + [data / i["name"] for i in meta["files"].values()] + sorted(organs.glob("organ_*.bin")):
        digest.update(f.read_bytes())
    digest.update((compact(meta) + compact(catalog)).encode())
    build = digest.hexdigest()[:10]

    public, private, offline = ROOT / "public", ROOT / "private", ROOT / "dist" / "offline"
    shutil.rmtree(public, ignore_errors=True)
    shutil.rmtree(private, ignore_errors=True)
    for folder in (public / "data" / "thumbs", private / "organs", offline):
        folder.mkdir(parents=True, exist_ok=True)
    script = bundle(modules, offline, build)
    page = (SRC / "index.html").read_text(encoding="utf-8")

    # ---- site
    (public / "data" / "atlas.json").write_text(compact(meta), encoding="utf-8")
    for layer, info in meta["files"].items():
        shutil.copy(data / info["name"], public / "data" / f"layer{layer}.bin")
    web_catalog = json.loads(compact(catalog))
    for organ in web_catalog["organs"]:
        name = f"organ_{organ['id']}.bin"
        shutil.copy(organs / name, (private / "organs" if organ["premium"] else public / "data") / name)
        thumb = organs / "thumbs" / f"{organ['id']}.jpg"
        if thumb.exists():
            shutil.copy(thumb, public / "data" / "thumbs" / thumb.name)
            organ["thumb"] = f"data/thumbs/{thumb.name}?v={build}"
    (public / "data" / "organs.json").write_text(compact(web_catalog), encoding="utf-8")
    head = (f'<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icons/icon-192.png">\n'
            f'<script src="boot.js?v={build}"></script>\n<link rel="stylesheet" href="style.css?v={build}">')
    (public / "index.html").write_text(
        page.replace("<!-- head -->", head).replace("<!-- app -->", f'<script src="app.js?v={build}"></script>'), encoding="utf-8")
    (public / "app.js").write_text(script, encoding="utf-8")
    for name in ("style.css", "boot.js"):
        shutil.copy(SRC / name, public / name)
    (public / "sw.js").write_text((SRC / "sw.js").read_text(encoding="utf-8").replace("__BUILD__", build), encoding="utf-8")
    for f in (SRC / "site").iterdir():
        shutil.copytree(f, public / f.name) if f.is_dir() else shutil.copy(f, public / f.name)
    (public / "licences.txt").write_text(licences(modules), encoding="utf-8")

    # ---- version hors ligne
    blobs = {"atlas": compact(meta)}
    for layer, info in meta["files"].items():
        blobs[f"layer{layer}"] = json.dumps({"b64": base64.b64encode((data / info["name"]).read_bytes()).decode()})
    for organ in catalog["organs"]:
        organ["premium"] = False
        blobs[f"organ_{organ['id']}"] = json.dumps({"b64": base64.b64encode((organs / f"organ_{organ['id']}.bin").read_bytes()).decode()})
        thumb = organs / "thumbs" / f"{organ['id']}.jpg"
        if thumb.exists():
            organ["thumb"] = "data:image/jpeg;base64," + base64.b64encode(thumb.read_bytes()).decode()
    blobs["organs"] = compact(catalog)
    embedded = "".join(
        f'<script type="application/json" id="data-{name}">' + text.replace("</", "<\\/") + "</script>\n"
        for name, text in blobs.items())
    inline = lambda text: text.replace("</script", "<\\/script")
    offline_head = ("<script>" + inline((SRC / "boot.js").read_text(encoding="utf-8")) + "</script>\n<style>\n"
                    + (SRC / "style.css").read_text(encoding="utf-8") + "</style>")
    html = (page.replace("<!-- head -->", offline_head)
                .replace('<a href="confidentialite.html" target="_blank" rel="noopener">Confidentialité</a> · <a href="mentions.html" target="_blank" rel="noopener">Mentions légales</a>', "")
                .replace("<!-- app -->", embedded + "<script>\n" + inline(script) + "</script>"))
    (offline / "AnatomiaMD.html").write_text(html, encoding="utf-8")
    (offline / "LICENCES.txt").write_text(licences(modules), encoding="utf-8-sig", newline="\r\n")

    size = lambda folder: sum(f.stat().st_size for f in folder.rglob("*") if f.is_file()) // 1024
    print("version", build)
    print("public :", size(public), "Ko · private :", size(private), "Ko")
    print("hors ligne :", (offline / "AnatomiaMD.html").stat().st_size // 1024, "Ko")


if __name__ == "__main__":
    main()
