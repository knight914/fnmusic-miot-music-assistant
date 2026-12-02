ARG BUILD_FROM=node:22-alpine
FROM ${BUILD_FROM} AS builder
WORKDIR /build
COPY app/package.json app/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY app/ ./
RUN npm run build

FROM ${BUILD_FROM}
WORKDIR /app
COPY app/package.json app/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY --from=builder /build/bundle ./bundle
COPY app/host ./host
COPY LICENSE* NOTICE.md ./
# Supervisor provides an independent /data mount. No ports, host network or API privilege.
ENV NODE_ENV=production
CMD ["node", "host/ha-addon.mjs"]
