#!/bin/bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y docker.io docker-compose-v2 unattended-upgrades curl gnupg unzip
systemctl enable --now docker
docker compose version

# Ubuntu 24.04 lacks an awscli candidate. Snap cannot run under NoNewPrivileges.
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
export GNUPGHOME="$work/gnupg"
mkdir -m 700 "$GNUPGHOME"
fingerprint=FB5DB77FD5C118B80511ADA8A6310ACC4672475C
curl -fsS --retry 3 https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html -o docs.html
awk '/-----BEGIN PGP PUBLIC KEY BLOCK-----/ {sub(/^.*-----BEGIN/, "-----BEGIN"); keep=1}
     /-----END PGP PUBLIC KEY BLOCK-----/ {print "-----END PGP PUBLIC KEY BLOCK-----"; exit}
     keep {print}' docs.html > aws.asc
gpg --batch --import aws.asc
test "$(gpg --batch --with-colons --fingerprint | awk -F: '$1=="pub"{next_is_primary=1} $1=="fpr" && next_is_primary {print $10; next_is_primary=0}')" = "$fingerprint"
url=https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip
curl -fsS --retry 3 "$url" -o aws.zip
curl -fsS --retry 3 "$url.sig" -o aws.zip.sig
gpg --batch --verify aws.zip.sig aws.zip
unzip -q aws.zip
./aws/install --update
/usr/local/bin/aws --version
