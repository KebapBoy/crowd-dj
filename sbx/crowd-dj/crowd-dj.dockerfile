# syntax=docker/dockerfile:1
# Content of the crowd-dj mixin for Docker Sandboxes (crowd-dj.yaml): the Node of the Dockerfile's
# base stage (the same image and version), with npm, in /usr/local. /usr/local/bin comes before
# the Node of the sandbox image in PATH. Node also needs libatomic, which the sandbox image lacks.
FROM node:26.13.1-trixie-slim AS node
RUN mkdir -p /out/usr/local/bin /out/usr/local/lib \
    && lib=$(dirname "$(readlink -f "$(ldconfig -p | awk '/libatomic\.so\.1 /{print $NF; exit}')")") \
    && mkdir -p "/out$lib" \
    && cp -a "$lib"/libatomic.so.1* "/out$lib/" \
    && cp -a /usr/local/bin/node /out/usr/local/bin/ \
    && cp -a /usr/local/lib/node_modules /out/usr/local/lib/ \
    && ln -s ../lib/node_modules/npm/bin/npm-cli.js /out/usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /out/usr/local/bin/npx

FROM scratch
COPY --from=node /out /
