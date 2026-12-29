# Note: Build from repository root: docker build -f mcp-server/Dockerfile .
# Or simply use the root Dockerfile: docker build .
FROM node:22-slim AS builder

WORKDIR /app

COPY deployments ./deployments
COPY mcp-server/package.json mcp-server/package-lock.json ./mcp-server/
RUN cd mcp-server && npm ci

COPY mcp-server/tsconfig.json ./mcp-server/
COPY mcp-server/src ./mcp-server/src
RUN cd mcp-server && npm run build

FROM node:22-slim AS runtime

ENV NODE_ENV=production \
    AGENTFLOW_NETWORK=inkMainnet

WORKDIR /app

COPY deployments ./deployments
COPY mcp-server/package.json mcp-server/package-lock.json ./mcp-server/
RUN cd mcp-server && npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=builder /app/mcp-server/dist ./mcp-server/dist

USER node

CMD ["node", "/app/mcp-server/dist/index.js"]
