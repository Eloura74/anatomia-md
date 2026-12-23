"""Refuse toute ressource sans provenance, licence admise ou empreinte conforme."""
import hashlib, json, sys
from pathlib import Path

ALLOWED = {"CC0-1.0", "CC-BY-4.0"}  # partage a l'identique : decision juridique prealable
REQUIRED = ("id", "file", "sha256", "source", "license", "version", "reviewed",
            "category", "status", "changes", "limitations")
STATES = {"non_verifie", "source_identifiee", "verification_technique",
          "relecture_anatomique", "validation_specialisee"}

def validate(assets, root):
    errors, seen, root = [], set(), Path(root).resolve()
    for a in assets:
        name = a.get("id", "?")
        missing = [k for k in REQUIRED if not a.get(k)]
        if missing:
            errors.append(f"{name}: champs manquants {missing}")
            continue
        if name in seen: errors.append(f"{name}: identifiant en double")
        seen.add(name)
        if a["license"] not in ALLOWED: errors.append(f"{name}: licence non admise")
        if a["status"] not in STATES - {"non_verifie"}: errors.append(f"{name}: statut refuse")
        path = (root / a["file"]).resolve()
        if root not in path.parents or not path.is_file():
            errors.append(f"{name}: fichier absent ou hors du dossier")
        elif hashlib.sha256(path.read_bytes()).hexdigest() != a["sha256"]:
            errors.append(f"{name}: empreinte differente")
    return errors

if __name__ == "__main__":
    manifest = Path(sys.argv[1])
    found = validate(json.loads(manifest.read_text(encoding="utf-8"))["assets"], manifest.parent)
    print("\n".join(found) or "Manifeste conforme")
    sys.exit(bool(found))
