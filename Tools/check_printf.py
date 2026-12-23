"""Signale les FString::Printf dont le format n'est pas un litteral (refuse par Unreal)."""
import re, sys
from pathlib import Path

bad, total = [], 0
for path in Path(__file__).parents[1].joinpath("Source").rglob("*.cpp"):
    text = path.read_text(encoding="utf-8-sig")
    for match in re.finditer(r"Printf\s*\(\s*", text):
        total += 1
        rest = text[match.end():]
        literal = re.match(r'(TEXT\("(\\.|[^"\\])*"\)\s*)+[,)]', rest)
        if not literal:
            bad.append("{}:{}".format(path.name, text.count("\n", 0, match.start()) + 1))
print("Printf verifies :", total, "| non litteraux :", bad or "aucun")
sys.exit(bool(bad))
