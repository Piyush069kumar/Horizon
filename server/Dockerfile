# Build context: repository root (.)
# docker build -f server/Dockerfile .

# ---- Stage 1: Install dependencies & compile TypeScript ----
FROM node:20-alpine AS builder

RUN apk add --no-cache openssl
WORKDIR /app

# Copy workspace manifests + Prisma schema before installing
COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/
COPY server/prisma ./server/prisma/

# Install server workspace dependencies (postinstall runs prisma generate)
RUN npm ci --workspace=server --include-workspace-root

# Copy server source & build
COPY server/tsconfig.json ./server/
COPY server/src ./server/src/
RUN npm run build --workspace=server

# Keep only production dependencies & ensure server/node_modules exists
RUN npm prune --omit=dev && mkdir -p /app/server/node_modules

# ---- Stage 2: Minimal production runtime ----
FROM node:20-alpine AS runner

RUN apk add --no-cache openssl
WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/server/package.json ./server/package.json
COPY --from=builder /app/server/node_modules ./server/node_modules
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/prisma ./server/prisma

WORKDIR /app/server
EXPOSE 3000

CMD ["node", "dist/server.js"]
