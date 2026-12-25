# Build context: repository root (.)
# docker build -f nginx/Dockerfile .

# ---- Stage 1: Build React (Vite) SPA with relative /api URLs ----
FROM node:20-alpine AS client-builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

# --ignore-scripts skips server's prisma generate postinstall
RUN npm ci --workspace=client --include-workspace-root --ignore-scripts

COPY client ./client/

# Leave VITE_API_URL empty so apiClient uses relative /api and
# socketService uses window.location.origin through Nginx (same origin).
ENV VITE_API_URL=""
RUN npm run build --workspace=client

# ---- Stage 2: Serve static SPA + reverse proxy with Nginx ----
FROM nginx:alpine AS runner

RUN rm -f /etc/nginx/conf.d/default.conf
COPY --from=client-builder /app/client/dist /usr/share/nginx/html
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80 443

CMD ["nginx", "-g", "daemon off;"]
