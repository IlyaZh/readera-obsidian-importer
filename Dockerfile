FROM node:22-alpine

WORKDIR /app

# Ensure /app is owned by the non-root 'node' user (UID 1000)
RUN chown node:node /app

USER node

COPY --chown=node:node package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
