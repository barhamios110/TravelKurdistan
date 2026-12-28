#!/usr/bin/env bash
# Makes the key that signs the Android app. Run ONCE on your own computer:  bash make-key.sh
# Keep the folder it makes in a safe place, and never send it to anyone.
set -euo pipefail; umask 077
D="$HOME/malakam-android-key"; [ ! -e "$D" ] || { echo "You already have a key in $D. I will not replace it."; exit 1; }
mkdir "$D"; cd "$D"; P=$(openssl rand -hex 16)
openssl req -x509 -newkey rsa:4096 -sha256 -days 10950 -nodes -keyout k.pem -out c.pem -subj "/CN=Malakam" 2>/dev/null
openssl pkcs12 -export -inkey k.pem -in c.pem -name malakam -out malakam-upload.p12 -passout "pass:$P"; rm -f k.pem c.pem
printf '%s' "$P" > ANDROID_KEY_PASSWORD.txt; base64 < malakam-upload.p12 | tr -d '\n' > ANDROID_KEY.txt
echo "Done. The key is in $D"; echo "Copy each .txt file into a GitHub secret with the same name."
