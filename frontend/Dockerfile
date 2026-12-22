# The Vite development server.
FROM node:26.15.0-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace frontend --include-workspace-root && npm cache clean --force
COPY shared shared
COPY frontend frontend
WORKDIR /app/frontend
CMD ["npm", "run", "dev"]
