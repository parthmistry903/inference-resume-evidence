# One image for the API, the parser and the worker. Docker Compose picks which one to start.
FROM node:26.15.0-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace backend --include-workspace-root --omit=dev && npm cache clean --force
COPY shared shared
COPY backend/src backend/src
WORKDIR /app/backend
USER node
CMD ["node", "src/api.ts"]
