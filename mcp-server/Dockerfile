FROM node:22-alpine
WORKDIR /app
COPY deployments ./deployments
COPY mcp-server/package*.json ./mcp-server/
RUN cd mcp-server && npm ci --omit=dev
COPY mcp-server/tsconfig.json ./mcp-server/
COPY mcp-server/src ./mcp-server/src
RUN cd mcp-server && npm install --no-save typescript @types/node && npm run build
ENV AGENTFLOW_NETWORK=inkMainnet
ENTRYPOINT ["node", "mcp-server/dist/index.js"]
