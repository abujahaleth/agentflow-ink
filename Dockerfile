# Multi-stage build for AgentFlow Ink L2 MCP Server (Glama & Docker compatible)
FROM node:22-slim AS builder

WORKDIR /app

COPY deployments ./deployments
COPY mcp-server/package.json mcp-server/package-lock.json ./mcp-server/
RUN cd mcp-server && npm ci

COPY mcp-server/tsconfig.json ./mcp-server/
COPY mcp-server/src ./mcp-server/src
RUN cd mcp-server && npm run build

# --- Runtime stage ---
FROM node:22-slim AS runtime

ENV NODE_ENV=production \
    AGENTFLOW_NETWORK=inkMainnet

WORKDIR /app

COPY deployments ./deployments
COPY mcp-server/package.json mcp-server/package-lock.json ./mcp-server/
RUN cd mcp-server && npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=builder /app/mcp-server/dist ./mcp-server/dist

USER node

# Use CMD (not ENTRYPOINT) so MCP hosts such as Glama (mcp-proxy) can wrap stdio cleanly
CMD ["node", "/app/mcp-server/dist/index.js"]
