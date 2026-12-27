# From the repository root, using Docker Desktop in Linux container mode:
# docker build --platform linux/amd64 -f scripts/linux.Dockerfile --output type=local,dest=dist .
# The final stage exports the portable archive and Debian package.
FROM rust:1.95-slim-bookworm@sha256:d7482085ff5b415f84dba5647ae71606650bdef00db7aeb69f4b3d170c3e4082 AS source

RUN apt-get update -o Acquire::Retries=3 && \
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        git python3 build-essential dpkg-dev desktop-file-utils pkg-config libssl-dev libwebkit2gtk-4.1-dev \
        libayatana-appindicator3-dev librsvg2-dev patchelf
WORKDIR /egit
RUN pkg-config --exists dbus-1 || (apt-get update && apt-get install -y --no-install-recommends libdbus-1-dev)
ARG EGIT_RELEASE_VERSION
ARG EGIT_DEFAULT_FORGEJO_URL
ARG EGIT_DEFAULT_FORGEJO_CLIENT_ID
COPY Cargo.toml Cargo.lock README.md LICENSE ./
COPY tools/third_party.py tools/
COPY licenses/ licenses/
COPY crates/ crates/
COPY scripts/package.sh scripts/nautilus.sh scripts/egit-desktop scripts/test-linux.py scripts/linux-deb.sh scripts/terminal-deb.sh scripts/
COPY scripts/menu-icons/*.svg scripts/menu-icons/
COPY docs/build.md docs/native.md docs/linux.md docs/linux-install.md docs/
COPY scripts/linux-build.sh scripts/

ARG BUILD_UID=0
RUN chown -R "$BUILD_UID" /egit

FROM source AS build
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/egit/target,sharing=locked \
    sh scripts/linux-build.sh

FROM scratch AS archive
COPY --from=build /egit/dist/EGit-*.tar.gz /
COPY --from=build /egit/dist/THIRD_PARTY_NOTICES.txt /
COPY --from=build /egit/dist/egit*.deb /
