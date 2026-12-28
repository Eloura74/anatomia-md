#!/bin/sh
# Signe le paquet Android sorti de GitHub. Demande apksigner et zipalign (Android SDK, ou apt install apksigner zipalign).
# usage : CLE=anatomia-md-android.p12 MOTDEPASSE=motdepasse.txt sh signer.sh entree.apk sortie.apk
# La cle ne va jamais dans le depot. Sans elle, une nouvelle version ne peut plus remplacer l'ancienne sur les telephones.
set -e
: "${CLE:?chemin de la cle}" "${MOTDEPASSE:?fichier du mot de passe}"
zipalign -f -P 16 4 "$1" "$2.tmp" 2>/dev/null || zipalign -f 4 "$1" "$2.tmp"
apksigner sign --ks "$CLE" --ks-key-alias anatomia --ks-pass "file:$MOTDEPASSE" --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --v4-signing-enabled false --out "$2" "$2.tmp"
rm -f "$2.tmp"
apksigner verify --min-sdk-version 26 --print-certs "$2"
