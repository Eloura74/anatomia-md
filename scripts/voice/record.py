"""Enregistre les textes de l'atlas avec une voix francaise de synthese (Kokoro-82M, voix ff_siwis).

    pip install kokoro-onnx soundfile          # et ffmpeg
    node scripts/voice/collect.mjs textes.json
    python scripts/voice/record.py textes.json --models <dossier> --out assets/voice --groups guide
    python scripts/voice/record.py textes.json --models <dossier> --out dist/voice --skip assets/voice

<dossier> contient kokoro-v1.0.onnx et voices-v1.0.bin (github.com/thewh1teagle/kokoro-onnx, version
model-files-v1.0). Un son n'est refait que si
son texte, sa prononciation (content/lexique/prononciation_fr.tsv), la voix ou la vitesse ont change ; une
generation interrompue reprend ou elle en etait. espeak-ng ne sert qu'ici, pour la prononciation :
il n'est pas distribue avec l'application.
"""
import argparse
import hashlib
import json
import os
import re
import subprocess
import time
from pathlib import Path

VOICE, SPEED, MODEL = "ff_siwis", 0.96, "kokoro-v1.0"
LEXICON = Path(__file__).resolve().parents[2] / "content" / "lexique" / "prononciation_fr.tsv"
SAY = [line.split("\t") for line in LEXICON.read_text(encoding="utf-8").splitlines() if line and not line.startswith("#")]
ROMAN = {"I": "un", "II": "deux", "III": "trois", "IV": "quatre", "V": "cinq", "VI": "six", "VII": "sept",
         "VIII": "huit", "IX": "neuf", "X": "dix", "XI": "onze", "XII": "douze"}


def pronounce(text):
    for pattern, replacement in SAY:
        text = re.sub(pattern, replacement, text, flags=re.IGNORECASE)
    # Chiffres romains des nerfs craniens.
    return re.sub(r"(?<=nerf )(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\b", lambda m: ROMAN[m.group(1)], text)


def sentence(text):
    """Ce que la voix lit vraiment."""
    text = pronounce(text)
    return text if re.search(r"[.!?…:;]$", text) else text + "."


def recipe(text):
    """Empreinte de tout ce qui determine le son : si elle change, et seulement alors, il est refait."""
    return hashlib.sha1(f"{MODEL}|{VOICE}|{SPEED}|{sentence(text)}".encode()).hexdigest()[:12]


def recipes(folder):
    """Recettes deja enregistrees dans un dossier (la derniere ligne l'emporte)."""
    file = folder / "recettes.tsv"
    lines = file.read_text(encoding="utf-8").splitlines() if file.exists() else []
    return {key: made for key, made in (line.split("\t") for line in lines) if (folder / f"{key}.opus").exists()}


def main():
    args = argparse.ArgumentParser()
    args.add_argument("list")
    args.add_argument("--models", required=True)
    args.add_argument("--out", required=True)
    args.add_argument("--groups", default="guide,muscles,fiches,noms")
    args.add_argument("--skip", help="dossier de textes deja enregistres a ne pas refaire")
    args.add_argument("--part", default="1/1", help="pour repartir le travail : 1/2 et 2/2 en meme temps")
    options = args.parse_args()

    import numpy as np
    import onnxruntime
    from kokoro_onnx import Kokoro

    models, out = Path(options.models), Path(options.out)
    out.mkdir(parents=True, exist_ok=True)
    wanted = options.groups.split(",")
    items = [i for i in json.loads(Path(options.list).read_text(encoding="utf-8")) if i["group"] in wanted]
    items.sort(key=lambda i: wanted.index(i["group"]))
    done = {**recipes(Path(options.skip or out)), **recipes(out)}
    number, count = map(int, options.part.split("/"))
    todo = [i for i in items if done.get(i["key"]) != recipe(i["text"])][number - 1::count]
    print(f"{len(todo)} textes a enregistrer sur {len(items)}", flush=True)
    settings = onnxruntime.SessionOptions()
    if count > 1:
        settings.intra_op_num_threads = max(1, (os.cpu_count() or 2) // count)
    session = onnxruntime.InferenceSession(str(models / "kokoro-v1.0.onnx"), settings, providers=["CPUExecutionProvider"])
    voice = Kokoro.from_session(session, str(models / "voices-v1.0.bin"))
    start = time.time()
    for n, item in enumerate(todo, 1):
        text = sentence(item["text"])
        samples, rate = voice.create(text, voice=VOICE, speed=SPEED, lang="fr-fr")
        temporary = out / f"{item['key']}.part"
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "pipe:0",
             "-af", "loudnorm=I=-18:TP=-2", "-ar", "24000", "-c:a", "libopus", "-b:a", "28k", "-f", "ogg", str(temporary)],
            input=np.asarray(samples, dtype=np.float32).tobytes(), check=True)
        temporary.replace(out / f"{item['key']}.opus")
        with (out / "recettes.tsv").open("a", encoding="utf-8") as log:
            log.write(f"{item['key']}\t{recipe(item['text'])}\n")
        if n % 100 == 0 or n == len(todo):
            print(f"{n}/{len(todo)} en {(time.time() - start) / 60:.0f} min", flush=True)


if __name__ == "__main__":
    main()
