#!/bin/sh
set -eu
cargo test --workspace --locked --release
sh scripts/linux-deb.sh
tar -tzf dist/EGit-*.tar.gz
