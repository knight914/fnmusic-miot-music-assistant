ARG NODE_IMAGE=node:22-alpine
FROM ${NODE_IMAGE}
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=optional --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY host ./host
COPY bundle/main.js ./bundle/main.js
ENV MUSIC_BACKEND=ma MIOT_HOST=127.0.0.1 MIOT_PORT=8776 MIOT_DATA_DIR=/data/ma MA_TAKEOVER_MODE=none
USER node
# Deliberately no EXPOSE, no published port and no playback health probe.
CMD ["node", "host/ma.mjs"]
