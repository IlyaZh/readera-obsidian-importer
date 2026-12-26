FROM node:22-alpine

WORKDIR /app

# Ensure /app is owned by the non-root 'node' user (UID 1000)
RUN chown node:node /app

USER node

COPY --chown=node:node package.json ./
RUN npm install --no-audit --no-fund
