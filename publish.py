"""Signs the templates in shops/ as one set, in originals.json. GitHub runs this after a change on main: see publish.yml.

    python3 publish.py LAST NEW

LAST is the set that is out now, if there is one, and NEW is where the new one goes. If nothing changed, NEW isn't written.
The private key comes from TEMPLATE_KEY. This uses nothing beyond Python and OpenSSL 3.5 or newer, so that no downloaded
package runs beside the key. Everybody can read what it prints, so it never prints the key."""
import base64
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import check

KEYS = [check.HERE / "keys" / name for name in ("main.pub.pem", "spare.pub.pem")]
PURPOSE = "mewant-originals"  # part of the signature. MeWant's own sites sign with another word


class Stop(Exception):
    """Something the publisher has to know. Nothing is published."""


def pkeyutl(*args, private=None):
    """Runs openssl, which reads the private key from a pipe, so that it never lies in a file."""
    read_end = None
    try:
        if private:
            read_end, write_end = os.pipe()
            os.write(write_end, private.encode())
            os.close(write_end)
            args = "-sign", "-inkey", f"/dev/fd/{read_end}", *args
        return subprocess.run(["openssl", "pkeyutl", *map(str, args), "-rawin", "-pkeyopt", f"context-string:{PURPOSE}"],
                              pass_fds=[read_end] if private else [], capture_output=True)
    finally:
        if private:
            os.close(read_end)


def signer(payload, signature, folder):
    """Which of our public keys made this signature, or None."""
    (folder / "payload").write_bytes(payload)
    (folder / "signature").write_bytes(signature)
    for key in KEYS:
        if key.exists() and not pkeyutl("-verify", "-pubin", "-inkey", key, "-in", folder / "payload", "-sigfile", folder / "signature").returncode:
            return key
    return None


def sign(payload, folder):
    private = os.environ.get("TEMPLATE_KEY", "").replace("\r", "").strip()
    if not private:
        raise Stop("The secret TEMPLATE_KEY is missing. It belongs in this repository's environment \"publish\".")
    (folder / "payload").write_bytes(payload)
    done = pkeyutl("-in", folder / "payload", private=private + "\n")
    if done.returncode:
        raise Stop("TEMPLATE_KEY can't be used. It has to be the whole private key, with its BEGIN and END lines.")
    key = signer(payload, done.stdout, folder)
    if not key:
        raise Stop("TEMPLATE_KEY doesn't belong to a public key in keys/, so every site would refuse the set.")
    return done.stdout, key


def main(last, new):
    found, wrong = check.shops()
    if wrong:
        raise Stop("\n".join(wrong))
    with tempfile.TemporaryDirectory() as folder:
        folder = Path(folder)
        number, before = 0, None
        if last.exists():
            sent = json.loads(last.read_text(encoding="utf-8"))
            old = json.loads(sent["payload"])
            number = old["number"]
            before = old["shops"], signer(sent["payload"].encode(), base64.b64decode(sent["signature"]), folder)
        # The number only goes up, so that nobody can bring back an old set. It's also the time of signing.
        payload = json.dumps({"number": max(number + 1, int(time.time())), "shops": found}, ensure_ascii=False)
        signature, key = sign(payload.encode(), folder)
        if before == (found, key):
            print("Nothing changed, so the set that is out stays.")
            return
    new.write_text(json.dumps({"payload": payload, "signature": base64.b64encode(signature).decode()}, indent=2) + "\n",
                   encoding="utf-8", newline="\n")
    print(f"Signed {len(found)} shop{'s' * (len(found) != 1)} with keys/{key.name}: {', '.join(one['shop'] for one in found)}.")


if __name__ == "__main__":
    try:
        main(*map(Path, sys.argv[1:]))
    except Stop as stop:
        print(f"Nothing was published. {stop}")
        sys.exit(1)
