# Horizon — Azure VM + Docker + Nginx + DuckDNS Deployment Guide

Minimum-cost setup using **Azure for Students** + free **DuckDNS** subdomain + free **Let's Encrypt** SSL.

---

## 1. Create Azure Resources (Region: `Central India`)

1. **Resource Group:** `horizon-rg` (`Central India`).
2. **PostgreSQL Flexible Server (Free 12 months):**
   - Tier: **Burstable → `Standard_B1ms`**, Storage: **32 GB**.
   - Confirm estimated cost says **Free**.
   - Under **Networking**, check **Allow public access from any Azure service** and add your VM's IP once created.
   - Create a database named `horizon` (or use `postgres`).
3. **Linux VM (`Standard_B2ats_v2` — AMD x64, Free 12 months):**
   - Click **Create** directly from the **Free services → Linux Virtual Machine** card.
   - Image: **Ubuntu 22.04 LTS** or **24.04 LTS** (x64)
   - Size: **`Standard_B2ats_v2`** (2 vCPU AMD, 1 GiB RAM — **choose AMD over ARM `B2pts_v2`** for best Docker/Prisma/npm compatibility!)
   - OS Disk: **P6 (64 GiB) Premium SSD** (covered in free tier)
   - Under **Networking (NSG)**, open inbound ports: **`22`** (SSH), **`80`** (HTTP), **`443`** (HTTPS).
   - **Do NOT open** `3000`, `5432`, or `6379` to the internet.

> **Cost Alert:** Set a budget alert under *Cost Management → Budgets* (10% / 25% / 50%).

---

## 2. Point DuckDNS to Your VM

1. Go to [duckdns.org](https://www.duckdns.org/) and sign in with GitHub/Google.
2. Create a free subdomain (e.g. `horizon-app` → `horizon-app.duckdns.org`).
3. Paste your Azure VM's **Public IP** and click **update ip**.

---

## 3. Prepare the Azure VM (One-Time Setup)

SSH into your VM and run:

```bash
# Add 2 GB swap (prevents OOM during npm/Docker builds on 1 GB RAM B1s)
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Install Docker + Compose plugin + Git
sudo apt-get update && sudo apt-get install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
```

---

## 4. Clone Repo & Configure Environment

```bash
git clone <YOUR_REPO_URL> horizon
cd horizon

# Replace placeholder domain in both Nginx configs
DOMAIN="horizon-app.duckdns.org"
sed -i "s/yourname.duckdns.org/$DOMAIN/g" nginx/nginx.conf nginx/nginx.ssl.conf

# Create production env file
cp .env.prod.example .env.prod
nano .env.prod
```

Generate two random JWT secrets:
```bash
openssl rand -hex 32
openssl rand -hex 32
```

---

## 5. Push Prisma Schema & Start Stack (HTTP First)

```bash
# Build and start server + nginx
docker compose -f docker-compose.prod.yml up -d --build

# Push Prisma schema to Azure PostgreSQL (runs once)
docker compose -f docker-compose.prod.yml exec server npx prisma db push

# Restart server so auto-seed runs if database is empty
docker compose -f docker-compose.prod.yml restart server
```

Confirm HTTP works at `http://horizon-app.duckdns.org/health`.

---

## 6. Enable Free HTTPS with Certbot

```bash
DOMAIN="horizon-app.duckdns.org"
EMAIL="your-email@example.com"

# Issue certificate using HTTP-01 webroot challenge
docker compose -f docker-compose.prod.yml run --rm certbot certonly \
  --webroot --webroot-path /var/www/certbot \
  -d "$DOMAIN" --email "$EMAIL" --agree-tos --no-eff-email

# Switch Nginx to the HTTPS config and restart container
cp nginx/nginx.ssl.conf nginx/nginx.conf
docker compose -f docker-compose.prod.yml restart nginx
```

Visit **`https://horizon-app.duckdns.org`** — HTTP redirects to HTTPS, Socket.IO upgrades over `wss://`, and `HttpOnly` refresh cookies work seamlessly.

---

## 7. Auto-Renew Certificate (Cron Job)

```bash
crontab -e
```

Add this line (runs twice daily; reloads Nginx only when renewed):
```cron
0 3,15 * * * cd /home/$USER/horizon && docker compose -f docker-compose.prod.yml run --rm certbot renew --quiet && docker compose -f docker-compose.prod.yml exec -T nginx nginx -s reload
```

---

## Useful Commands

```bash
# View logs
docker compose -f docker-compose.prod.yml logs -f

# Rebuild & redeploy after git pull
git pull && docker compose -f docker-compose.prod.yml up -d --build

# Check running containers
docker compose -f docker-compose.prod.yml ps
```

> **Note:** If you stop using the VM, always click **Stop (Deallocate)** in the Azure Portal — running `sudo shutdown` inside SSH still keeps compute metered.
