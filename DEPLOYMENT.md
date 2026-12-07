# DevConnect — Full AWS Deployment Guide

This document is the **complete, reproducible deployment process** for DevConnect
(`BaatCheet`), including:

- The full architecture and every technology used
- Step-by-step first-time deployment and the day-to-day **redeploy** flow
- What **every command does** and why
- Deep dives into **PM2**, **Nginx**, **SSL**, and the AWS services
  (**EC2, Security Groups, Elastic IP, S3, IAM**)

Live app: `https://baatcheet.duckdns.org`

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [AWS Services Used](#2-aws-services-used)
3. [Tech Stack and Server Software](#3-tech-stack-and-server-software)
4. [Prerequisites](#4-prerequisites)
5. [First-Time Deployment (from scratch)](#5-first-time-deployment-from-scratch)
6. [Redeploy / Update Process (day-to-day)](#6-redeploy--update-process-day-to-day)
7. [PM2 Deep Dive](#7-pm2-deep-dive)
8. [Nginx Deep Dive](#8-nginx-deep-dive)
9. [SSL with Let's Encrypt (Certbot)](#9-ssl-with-lets-encrypt-certbot)
10. [MongoDB Atlas Setup](#10-mongodb-atlas-setup)
11. [S3 + IAM Setup (image uploads)](#11-s3--iam-setup-image-uploads)
12. [Stripe Webhook](#12-stripe-webhook)
13. [Environment Variables Reference](#13-environment-variables-reference)
14. [Troubleshooting](#14-troubleshooting)
15. [Command Cheat Sheet](#15-command-cheat-sheet)
16. [Security and Maintenance Notes](#16-security-and-maintenance-notes)

---

## 1. Architecture Overview

```text
                    User / Browser
                          |
                          | HTTPS (443)
                          v
                  ┌─────────────────┐
                  │   Nginx (EC2)   │
                  └────────┬────────┘
                           |
        ┌──────────────────┴───────────────────┐
        |                                      |
   location /                            location /api/
   root /var/www/html                    proxy_pass → 127.0.0.1:7777
   (React static build)                  (also WebSocket upgrade)
                                               |
                                               v
                                   ┌──────────────────────┐
                                   │ Node/Express (7777)  │
                                   │ managed by PM2       │
                                   └──────────┬───────────┘
                                              |
                 ┌────────────────┬───────────┴────────┬───────────────┐
                 v                v                    v               v
          MongoDB Atlas       Socket.IO            Stripe API      Gemini API
          (database)        (real-time chat)      (payments)       (AI)   +   AWS S3
                                                                         (image uploads)
```

**How a request flows**

| Request | Path |
|---|---|
| Load the web app | Browser → Nginx (`https://baatcheet.duckdns.org/`) → static files in `/var/www/html` |
| API call (e.g. login) | Browser → `/api/login` → Nginx strips `/api` → `http://127.0.0.1:7777/login` |
| Real-time chat | Browser → `/api/socket.io` (WebSocket) → Nginx → backend `/socket.io` |
| Image upload | Browser → `/api/profile/upload` → backend → AWS S3 |
| Payment | Stripe → `https://baatcheet.duckdns.org/api/payment/webhook` → backend |

**Why this design**

- Only **Nginx** is exposed to the internet. The Node backend (7777) stays private on `127.0.0.1`.
- The frontend is a compiled static bundle — Nginx serves it far more efficiently than Node.
- `/api` is a single prefix that both REST calls and Socket.IO share, so no CORS/port issues in production.

---

## 2. AWS Services Used

### 2.1 EC2 (Elastic Compute Cloud)

**What it is:** A virtual server (Ubuntu) in the cloud that runs your entire app.

**What you use it for:** Hosting Nginx, the Node backend, PM2, and the frontend build.

**Key terms**
- **Instance:** One virtual machine. Yours is Ubuntu.
- **Instance type** (e.g. `t2.micro` / `t3.micro`): the CPU/RAM size.
- **AMI:** The OS image (Ubuntu).
- **Key pair (`.pem`):** The SSH private key used to log in.
- **Public IP / Elastic IP:** The address you connect to.

**Logging in**

```bash
ssh -i your-key.pem ubuntu@<ELASTIC_IP>
```
- `ssh` — open a secure shell.
- `-i your-key.pem` — use this private key for authentication.
- `ubuntu@<IP>` — the default user on Ubuntu AMIs is `ubuntu`.

### 2.2 Security Groups (the firewall)

**What it is:** A set of inbound/outbound rules attached to the EC2 instance.

**Rules this app needs (inbound)**

| Port | Protocol | Source | Why |
|---|---|---|---|
| 22 | TCP | Your IP (best) | SSH access |
| 80 | TCP | `0.0.0.0/0` | HTTP (redirects to HTTPS + Certbot) |
| 443 | TCP | `0.0.0.0/0` | HTTPS |

**Outbound:** allow all (needed to reach MongoDB Atlas, Stripe, Gemini, S3).

> Port `7777` must **NOT** be open. Nginx reaches it internally via `127.0.0.1`.

### 2.3 Elastic IP (EIP)

**What it is:** A **static** public IPv4 address you own and attach to your instance.

**Why you need it:**
- A normal EC2 public IP **changes on stop/start**.
- MongoDB Atlas whitelists the server's IP. If the IP changed, the database connection would break.
- DuckDNS domain must point at a stable address.

**How it works here:** The EIP is attached to the instance and **whitelisted in MongoDB Atlas Network Access**, so the backend can always connect.

**Commands (on the instance, to see the IPs)**

```bash
curl ifconfig.me          # public IP (the Elastic IP)
hostname -I               # private IPs
ip addr                   # all interfaces
```

### 2.4 S3 (Simple Storage Service)

**What it is:** Object storage (files). Used here to store **profile images**.

**Why:** Never store user uploads on the EC2 disk — it isn't durable or scalable. S3 is durable and served over HTTPS.

**How the app uses it:** `multer-s3` uploads a file to the bucket and returns a public URL that is saved on the user record. See `backend/src/middlewares/upload.js`.

**Settings used**
- Bucket: `devconnect-images-2026-mahesh`
- Region: `ap-south-1`
- Key format: `profile/<userId>-<timestamp>`
- Size limit: 5 MB
- Images must be **publicly readable** (bucket policy or object ACL) so the browser can display them.

### 2.5 IAM (Identity and Access Management)

**What it is:** AWS's permissions system. You create an **IAM user** with **programmatic access** (Access Key + Secret) that the backend uses to talk to S3.

**Why not the root account:** Least privilege — the app only needs to write/read/delete objects in one bucket.

**Typical IAM policy for this app**

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::devconnect-images-2026-mahesh/*"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::devconnect-images-2026-mahesh"
    }
  ]
}
```

**Bucket policy to allow public read of images**

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublicReadGetObject",
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::devconnect-images-2026-mahesh/*"
    }
  ]
}
```

The Access Key / Secret are stored in the backend `.env` as `AWS_ACCESS_KEY`, `AWS_SECRET_KEY`, `AWS_REGION`, `AWS_BUCKET_NAME`.

> If image uploads start failing with `403`, the usual cause is a rotated key or a bucket policy that was removed.

### 2.6 DNS (DuckDNS)

**What it is:** A free dynamic DNS provider. The domain `baatcheet.duckdns.org` points to your Elastic IP.

**Why:** A human-friendly HTTPS domain is required for SSL, cookies, and Stripe redirects.

---

## 3. Tech Stack and Server Software

| Layer | Software | Role |
|---|---|---|
| Frontend | React + Vite + Redux Toolkit + Tailwind/DaisyUI | UI, compiled to static files |
| Backend | Node.js + Express 5 + Mongoose | REST API + Socket.IO |
| Process manager | **PM2** | Keeps the Node backend alive and auto-restarts |
| Web server | **Nginx** | Serves the frontend, reverse-proxies `/api`, handles SSL, WebSockets |
| Database | MongoDB Atlas | Hosted MongoDB |
| SSL | Let's Encrypt via **Certbot** | Free HTTPS certificates |
| Storage | AWS S3 | Profile image uploads |
| Payments | Stripe | Memberships + webhooks |
| AI | Google Gemini API | AI assistant |

---

## 4. Prerequisites

On the EC2 instance you need:
- Node.js 20+ (Vite 7 requires it)
- `npm`
- `git`
- Nginx
- PM2 (`npm install -g pm2`)
- Certbot (for SSL)

Quick check:

```bash
node -v
npm -v
git --version
nginx -v
pm2 -v
```

---

## 5. First-Time Deployment (from scratch)

> Run everything on the EC2 instance, logged in as `ubuntu`.
> Replace `<ELASTIC_IP>` with your Elastic IP.

### Step 1 — SSH into the server
```bash
ssh -i your-key.pem ubuntu@<ELASTIC_IP>
```
Opens a secure shell on the EC2 instance.

### Step 2 — Install system dependencies
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git nginx
```
- `apt update` — refresh the package list.
- `apt upgrade -y` — install available upgrades.
- Installs `git` and `nginx`.

Install Node.js (via NodeSource) and PM2:
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2
```
- `nodejs` provides `node` and `npm`.
- `pm2` is installed globally so it can run as a service.

### Step 3 — Clone the repository
```bash
cd ~
git clone https://github.com/Mahesh-Gite-28/DevConnect.git Devtinder
cd Devtinder
```
- `git clone <url> <folder>` downloads the code into `~/Devtinder`.

### Step 4 — Backend dependencies
```bash
cd ~/Devtinder/backend
npm install
```
`npm install` reads `package.json` and downloads all backend packages (Express, Mongoose, Stripe, AWS SDK, etc.) into `node_modules`.

### Step 5 — Create the backend `.env`
```bash
cd ~/Devtinder/backend
nano .env
```
Paste (see [Section 13](#13-environment-variables-reference) for the full list):
```env
MONGO_STRING=<your Atlas connection string>
PORT=7777
JWT_SECRET=<your secret>
FRONTEND_URL=https://baatcheet.duckdns.org
STRIPE_SECRET_KEY=<...>
STRIPE_WEBHOOK_SECRET=<...>
GEMINI_API_KEY=<...>
AWS_ACCESS_KEY=<...>
AWS_SECRET_KEY=<...>
AWS_REGION=ap-south-1
AWS_BUCKET_NAME=devconnect-images-2026-mahesh
```
Save: `Ctrl+O`, `Enter`, then exit `Ctrl+X`.

> `dotenv` loads this file from the process's **working directory**, which is
> `~/Devtinder/backend` — so the file must live there.
> `FRONTEND_URL` must have **no trailing slash**.

### Step 6 — Build the frontend
```bash
cd ~/Devtinder/frontend
npm install
npm run build
```
- `npm install` — download frontend packages.
- `npm run build` — runs Vite, compiles React into `frontend/dist/` (`index.html` + hashed CSS/JS in `assets/`).

### Step 7 — Deploy the build to Nginx
```bash
sudo rm -rf /var/www/html/*
sudo cp -r ~/Devtinder/frontend/dist/* /var/www/html/
sudo chown -R www-data:www-data /var/www/html
ls /var/www/html
```
- `rm -rf /var/www/html/*` — clear the old build.
- `cp -r .../dist/*` — copy the new build in.
- `chown ... www-data:www-data` — give the Nginx user ownership so it can read the files.

### Step 8 — Configure Nginx
Edit `/etc/nginx/sites-enabled/default` (see [Section 8](#8-nginx-deep-dive) for the full config), then:
```bash
sudo nginx -t
sudo systemctl reload nginx
```
- `nginx -t` — test the config for syntax errors (must say "syntax is ok").
- `systemctl reload nginx` — apply changes with zero downtime.

### Step 9 — Start the backend with PM2
```bash
cd ~/Devtinder/backend
pm2 start src/app.js --name devconnect-backend
pm2 logs devconnect-backend        # expect: "server is listening on port 7777"
```
- `pm2 start src/app.js --name ...` — runs `node src/app.js` under PM2 with a label.

### Step 10 — Persist PM2 across reboots
```bash
pm2 save
pm2 startup
# then run the sudo command PM2 prints, e.g.:
sudo env PATH=$PATH:/usr/bin /usr/lib/node_modules/pm2/bin/pm2 startup systemd -u ubuntu --hp /home/ubuntu
```
- `pm2 save` — snapshot the current process list to `~/.pm2/dump.pm2`.
- `pm2 startup` — create a systemd service that runs `pm2 resurrect` on boot.

### Step 11 — SSL with Certbot
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d baatcheet.duckdns.org
```
Certbot obtains the certificate, edits the Nginx config, and sets up auto-renewal. See [Section 9](#9-ssl-with-lets-encrypt-certbot).

### Step 12 — Verify
```bash
curl -s http://127.0.0.1:7777           # backend responds (404 is fine)
curl -I https://baatcheet.duckdns.org   # expect HTTP/1.1 200 OK
pm2 list
```
Then open the site in a browser and hard-refresh (`Ctrl+Shift+R`).

---

## 6. Redeploy / Update Process (day-to-day)

Use this whenever you push new code to `main`. This is **exactly** what you did for the new UI.

```bash
# 1. Get the new code
cd ~/Devtinder
git fetch origin
git reset --hard origin/main

# 2. Backend deps (in case package.json changed)
cd ~/Devtinder/backend
npm install
pm2 restart devconnect-backend --update-env

# 3. Rebuild + deploy the frontend
cd ~/Devtinder/frontend
npm install
npm run build
sudo rm -rf /var/www/html/*
sudo cp -r dist/* /var/www/html/
sudo chown -R www-data:www-data /var/www/html

# 4. Reload Nginx (only if the nginx config changed)
sudo nginx -t && sudo systemctl reload nginx
```

**Command notes**
- `git fetch origin` — download latest refs without merging.
- `git reset --hard origin/main` — make the working tree exactly match the remote `main`. Safe here because `.env` and `node_modules` are **untracked** (gitignored), so they are preserved.
- `pm2 restart ... --update-env` — restart **and re-read** the `.env` (needed if you changed env values).
- `rm -rf` + `cp -r` — replace the old frontend build with the new one.

> Run `pm2 save` after any change to the process list so it survives a reboot.

---

## 7. PM2 Deep Dive

### What PM2 is
A **process manager** for Node.js. It:
- Keeps your app running **forever** (restarts it if it crashes).
- Starts it automatically on server boot.
- Gives logs, monitoring, and zero-downtime reloads.

Without PM2, closing your SSH session would kill `node src/app.js`.

### How it's used here
- Process name: `devconnect-backend`
- Script: `src/app.js`
- Mode: `fork`
- Auto-restart: yes

### Essential commands

| Command | What it does |
|---|---|
| `pm2 list` | Show all managed processes (name, id, status, uptime, restarts, memory) |
| `pm2 start src/app.js --name devconnect-backend` | Start the app under PM2 with a name |
| `pm2 start src/app.js -i max` | Cluster mode across all CPU cores (advanced) |
| `pm2 restart devconnect-backend` | Restart the process |
| `pm2 restart devconnect-backend --update-env` | Restart **and reload** `.env` |
| `pm2 reload devconnect-backend` | Zero-downtime restart (cluster mode) |
| `pm2 stop devconnect-backend` | Stop but keep it in the list |
| `pm2 delete devconnect-backend` | Remove it from the list entirely |
| `pm2 logs devconnect-backend` | Live logs (stdout + stderr) |
| `pm2 logs devconnect-backend --lines 50` | Show the last 50 log lines |
| `pm2 flush` | Clear all log files |
| `pm2 monit` | Real-time CPU/memory dashboard |
| `pm2 describe devconnect-backend` | Full details: script path, **cwd**, env, restarts |
| `pm2 save` | Snapshot the process list for reboot restore |
| `pm2 resurrect` | Restore the snapshot saved by `pm2 save` |
| `pm2 startup` | Generate the boot script (auto-start on reboot) |
| `pm2 unstartup` | Remove the boot script |
| `pm2 update` | Update the PM2 daemon |
| `pm2 scale <name> <n>` | Change the number of instances |

### Reading the `pm2 list` output
```text
id  name                 uptime   ↺    status   mem
0   devconnect-backend   13m      5    online   111.5mb
```
- `uptime` — how long since the last start.
- `↺` (restarts) — total restart count; a **rising** number = crash loop, a fixed old number = fine.
- `status` — `online` = healthy; `errored` / `stopped` = problem.
- `mem` — RAM usage.

### Where logs live
```bash
~/.pm2/logs/devconnect-backend-out.log
~/.pm2/logs/devconnect-backend-error.log
```

### Cluster vs fork
- **fork** (used here): a single Node process. Simple, good for small apps.
- **cluster**: multiple instances sharing a port, using all CPU cores. Better for high traffic.

---

## 8. Nginx Deep Dive

### What Nginx does here
1. Serves the React static build (fast file serving).
2. Reverse-proxies `/api/*` to the Node backend at `127.0.0.1:7777`.
3. Upgrades HTTP connections to WebSocket for Socket.IO.
4. Terminates SSL (HTTPS) and forwards to the app.

### The config (`/etc/nginx/sites-enabled/default`)

```nginx
server {
    server_name baatcheet.duckdns.org;

    root /var/www/html;      # where the React build lives
    index index.html;

    client_max_body_size 6M; # allow uploads up to 6 MB (app limit is 5 MB)

    location /api/ {
        proxy_pass http://127.0.0.1:7777/;   # trailing slash strips "/api"
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;      # WebSocket support
        proxy_set_header Connection "upgrade";       # WebSocket support
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;   # SPA fallback for React Router
    }

    listen 443 ssl;   # managed by Certbot
    ssl_certificate     /etc/letsencrypt/live/baatcheet.duckdns.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/baatcheet.duckdns.org/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;
}

server {
    if ($host = baatcheet.duckdns.org) {
        return 301 https://$host$request_uri;   # force HTTPS
    }
    listen 80;
    server_name baatcheet.duckdns.org;
    return 404;
}
```

**Key concepts**
- **`proxy_pass http://127.0.0.1:7777/;`** — the trailing `/` is critical: `/api/login` becomes `/login` at the backend. If it were `.../7777` (no slash), it would become `/api/login` and 404.
- **WebSocket headers** — `Upgrade` + `Connection "upgrade"` let Socket.IO upgrade the connection. Remove these and chat breaks.
- **`try_files $uri $uri/ /index.html;`** — for any unknown path (e.g. `/board/123`), serve `index.html` so React Router handles it. Without this, a page refresh on a sub-route 404s.
- **`client_max_body_size`** — must be ≥ your upload limit or large uploads get `413`.

### Nginx commands

| Command | What it does |
|---|---|
| `sudo nginx -t` | Test config syntax (always run before reload) |
| `sudo systemctl reload nginx` | Apply config, zero downtime |
| `sudo systemctl restart nginx` | Full restart |
| `sudo systemctl status nginx` | Check if Nginx is running |
| `sudo nginx -T` | Print the **full effective** config (all includes) |
| `tail -f /var/log/nginx/access.log` | Live access log |
| `tail -f /var/log/nginx/error.log` | Live error log |

---

## 9. SSL with Let's Encrypt (Certbot)

**What it does:** issues a free, auto-renewing TLS certificate so the site is HTTPS.

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d baatcheet.duckdns.org
```
- `--nginx` — the Nginx plugin edits your config automatically.
- `-d` — the domain to secure.

Certbot adds the `listen 443 ssl` block, certificate paths, and the HTTP→HTTPS redirect, then installs a renewal timer.

**Verify auto-renewal**
```bash
sudo certbot renew --dry-run
systemctl list-timers | grep certbot
```

**Notes**
- Certificate paths: `/etc/letsencrypt/live/baatcheet.duckdns.org/`.
- Renews automatically ~30 days before expiry.
- You must have port **80** open and the domain pointing at the Elastic IP for issuance.
- Only re-run Certbot if you change the domain.

---

## 10. MongoDB Atlas Setup

**What it is:** a fully managed MongoDB cluster in the cloud (no DB on the EC2).

**Setup steps**
1. Create a free cluster on [cloud.mongodb.com](https://cloud.mongodb.com).
2. Create a **database user** (username + password) with read/write access.
3. **Network Access** → add your EC2 **Elastic IP** (or CIDR) so the server can connect.
4. Get the connection string (`mongodb+srv://user:pass@cluster/devtinder`) → this is `MONGO_STRING` in `.env`.

**Why the whitelist matters:** if the Elastic IP isn't allowed, the backend can't connect, and since the server only starts listening *after* a successful DB connection, the whole API goes down.

**Quick test of the connection (from the server)**
```bash
pm2 logs devconnect-backend --lines 50   # look for "Database connection estabilished...."
```

---

## 11. S3 + IAM Setup (image uploads)

**Steps**
1. Create an S3 bucket (e.g. `devconnect-images-2026-mahesh`) in region `ap-south-1`.
2. Uncheck "Block all public access" (images are served publicly).
3. Create an **IAM user** with **Programmatic access** (no console).
4. Attach a policy allowing `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` on the bucket (see [2.5](#25-iam-identity-and-access-management)).
5. Add a **bucket policy** for public read (see [2.5](#25-iam-identity-and-access-management)).
6. Copy the **Access Key** + **Secret** into `.env`.

**How the code uploads**
`backend/src/middlewares/upload.js` uses `multer-s3`:
- Storage target = the bucket
- Key = `profile/<userId>-<timestamp>`
- Limit = 5 MB

The returned object URL is saved on the user profile and rendered by the frontend.

---

## 12. Stripe Webhook

The backend exposes `POST /payment/webhook`. Through Nginx this is reachable at:

```
https://baatcheet.duckdns.org/api/payment/webhook
```

**Setup**
1. Stripe Dashboard → Developers → Webhooks → Add endpoint with the URL above.
2. Select the payment-related events you handle.
3. Copy the **Signing secret** (`whsec_...`) into `STRIPE_WEBHOOK_SECRET`.
4. Restart: `pm2 restart devconnect-backend --update-env`.

`FRONTEND_URL` is used for the Checkout `success_url` (`/payment-success`) and `cancel_url` (`/payment-cancel`), so it must be the correct HTTPS domain.

---

## 13. Environment Variables Reference

File: `~/Devtinder/backend/.env`

| Variable | Purpose |
|---|---|
| `MONGO_STRING` | MongoDB Atlas connection string |
| `PORT` | Backend port (`7777`) |
| `JWT_SECRET` | Secret used to sign/verify auth tokens |
| `FRONTEND_URL` | Allowed CORS origin + Stripe redirect base (`https://baatcheet.duckdns.org`) |
| `STRIPE_SECRET_KEY` | Stripe API key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret |
| `GEMINI_API_KEY` | Google Gemini API key |
| `AWS_ACCESS_KEY` | IAM access key for S3 |
| `AWS_SECRET_KEY` | IAM secret key for S3 |
| `AWS_REGION` | S3 region (`ap-south-1`) |
| `AWS_BUCKET_NAME` | S3 bucket (`devconnect-images-2026-mahesh`) |

> `.env` is **gitignored** — it is never pushed and never overwritten by `git pull`/`reset`.

Frontend has **no** required env: `frontend/src/utils/constants.js` picks the API base automatically (`http://localhost:7777` locally, `/api` in production).

---

## 14. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Site shows the **old UI** | Browser cache | Hard refresh `Ctrl+Shift+R` / incognito |
| `502 Bad Gateway` | Backend not running | `pm2 list`, `pm2 logs devconnect-backend` |
| `404` on page refresh at a sub-route | Missing SPA fallback | Ensure `try_files $uri $uri/ /index.html;` |
| API works but **chat doesn't** | WebSocket headers missing | Add `Upgrade` / `Connection "upgrade"` in `/api/` block |
| CORS errors | `FRONTEND_URL` wrong | Must equal `https://baatcheet.duckdns.org` (no slash) |
| Database connection fails | IP not whitelisted | Add Elastic IP in Atlas Network Access |
| Upload `413` | Body too large | `client_max_body_size` in Nginx |
| Upload `403` | Bad S3 creds / policy | Check IAM key + bucket policy |
| `↺` climbing forever | Crash loop | Read `pm2 logs`; fix the error |
| App gone after reboot | PM2 not persisted | `pm2 save` + `pm2 startup` |
| Cert expiry warning | Renewal timer off | `sudo certbot renew` |

**General debugging order**
1. `pm2 logs devconnect-backend --lines 100`
2. `pm2 describe devconnect-backend`
3. `sudo nginx -t`
4. `tail -f /var/log/nginx/error.log`
5. `curl -s http://127.0.0.1:7777`

---

## 15. Command Cheat Sheet

**Git**
```bash
git fetch origin                      # download latest refs
git reset --hard origin/main          # match remote exactly
git status                            # see working tree state
```

**Frontend**
```bash
npm install                           # install deps
npm run build                         # produce dist/
```

**Deploy frontend**
```bash
sudo rm -rf /var/www/html/*
sudo cp -r ~/Devtinder/frontend/dist/* /var/www/html/
sudo chown -R www-data:www-data /var/www/html
```

**Backend / PM2**
```bash
pm2 start src/app.js --name devconnect-backend
pm2 restart devconnect-backend --update-env
pm2 logs devconnect-backend --lines 50
pm2 describe devconnect-backend
pm2 save
```

**Nginx**
```bash
sudo nginx -t
sudo systemctl reload nginx
sudo nginx -T
```

**SSL**
```bash
sudo certbot --nginx -d baatcheet.duckdns.org
sudo certbot renew --dry-run
```

**Checks**
```bash
curl -s http://127.0.0.1:7777
curl -I https://baatcheet.duckdns.org
```

---

## 16. Security and Maintenance Notes

- **Never commit `.env`.** It's gitignored — keep it that way.
- **Rotate leaked secrets.** Your previous keys were shared in plaintext; consider rotating the AWS keys, Stripe secret, JWT secret, and the Mongo password.
- **Restrict SSH** to your own IP in the Security Group where possible.
- **Only 22/80/443 open** inbound. Keep 7777 private.
- **Update the server periodically:** `sudo apt update && sudo apt upgrade -y`.
- **Monitor logs:** `pm2 logs`, `/var/log/nginx/error.log`.
- **Backups:** rely on MongoDB Atlas backups; S3 is already durable.
- **After any process list change,** run `pm2 save`.

---

### Quick "I changed code, deploy it" checklist

```bash
cd ~/Devtinder && git fetch origin && git reset --hard origin/main
cd backend && npm install && pm2 restart devconnect-backend --update-env
cd ../frontend && npm install && npm run build
sudo rm -rf /var/www/html/* && sudo cp -r dist/* /var/www/html/ && sudo chown -R www-data:www-data /var/www/html
sudo nginx -t && sudo systemctl reload nginx
```
