"""Signale les variables ou parametres portant le nom d'un membre d'une classe Unreal parente."""
import re, sys
from pathlib import Path

MEMBERS = """Layers Tags Children Owner Instigator Role RemoteRole RootComponent InputComponent Pawn Character
PlayerState Player ControlRotation StateName StartSpot MyHUD PlayerCameraManager RotationInput PlayerInput
HiddenActors CheatManager SpectatorPawn AcknowledgedPawn Cursor Clipping ToolTip RenderOpacity Canvas
InitialLifeSpan CustomTimeDilation DataLayers Visibility RenderTransform EnabledState""".split()
# Membres de notre propre classe : une variable locale de meme nom est aussi refusee.
header = Path(__file__).parents[1] / "Source/AnatomiaMD/AnatomiaController.h"
if header.exists():
    body = header.read_text(encoding="utf-8-sig").split("class AAnatomiaController", 1)[1]
    MEMBERS += re.findall(r"^\t(?:UPROPERTY\(\) )?[\w:<>\*, ]+[ \*&](\w+)(?: = [^;]+| ?\[\w+\] = \{\})?;", body, re.M)
    MEMBERS += re.findall(r"^\t(?:virtual )?[\w:<>]+ (\w+)\(", body, re.M)
    MEMBERS = sorted(set(MEMBERS) - {"const"})
# Declaration : un type suivi du nom, puis = ; , ) { ou :
DECL = re.compile(r"(?:\b(?!return\b|delete\b|new\b|else\b)[A-Za-z_][\w:]*(?:<[^;()]*>)?[&*]?\s+[&*]?)(%s)\s*(?=[=;,){:])"
                  % "|".join(MEMBERS))
found = []
for path in Path(__file__).parents[1].joinpath("Source").rglob("*.cpp"):
    for number, line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), 1):
        code = re.sub(r'"(\\.|[^"\\])*"|//.*', "", line)
        for match in DECL.finditer(code):
            found.append("{}:{} {}".format(path.name, number, match.group(1)))
print("Masquages probables :", found or "aucun")
sys.exit(bool(found))
