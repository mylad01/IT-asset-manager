<div align="center">

# Studio IT Sync &bull; Enterprise IT Asset & Operations Manager

[![Built by mylad01](https://img.shields.io/badge/Author-mylad01-blue.svg?style=flat&logo=github)](https://github.com/mylad01)
[![React 19](https://img.shields.io/badge/React-19-61dafb.svg?style=flat&logo=react)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646cff.svg?style=flat&logo=vite)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-v4-06b6d4.svg?style=flat&logo=tailwindcss)](https://tailwindcss.com/)
[![Express 5](https://img.shields.io/badge/Express-5-000000.svg?style=flat&logo=express)](https://expressjs.com/)
[![SQLite WAL](https://img.shields.io/badge/SQLite-WAL%20Mode-003b57.svg?style=flat&logo=sqlite)](https://sqlite.org/)
[![Node.js](https://img.shields.io/badge/Node.js-22+-339933.svg?style=flat&logo=node.js)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

<br />

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/mylad01/IT-asset-manager)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/mylad01/IT-asset-manager)

A mission-critical, full-stack IT Operations & Hardware Asset Management platform engineered for studio, media production, and enterprise creative environments. Combines real-time telemetry, hardware lifecycle tracking, dynamic QR label printing, Kanban helpdesk dispatching, threaded messaging, and staff leave approvals inside a custom glassmorphism design system.

[Explore Features](#-core-feature-tour) &bull;
[Architecture](#-system-architecture--engineering-highlights) &bull;
[Getting Started](#-getting-started--installation) &bull;
[Test Credentials](#-seeded-test-credentials) &bull;
[Author](#-author--contact)

---

</div>

## Overview

**Studio IT Sync** is built from the ground up to solve the real operational friction of fast-paced production studios: losing track of expensive camera kits, audio gear, high-end workstations, software licenses, and repair requests across studio floors and remote teams.

Designed with an ultra-responsive liquid-glass aesthetic, bulletproof SQLite concurrency controls, automated database migration tracking, and role-based access control, Studio IT Sync delivers enterprise-grade reliability in a single, high-performance footprint.

---

## ⚡ System Architecture & Engineering Highlights

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Studio IT Sync Architecture                     │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│   Frontend Client (React 19 + Vite 8 + Tailwind CSS 4)                │
│   ┌────────────────────────────────────────────────────────────────┐   │
│   │  Design Token Glass Engine (9 Themes: Dark, Matcha, Noir...)   │   │
│   │  Unified WebSocket Client (Real-time Broadcasts & Feeds)       │   │
│   │  Optimistic Table Preferences & Dynamic Column Visibility      │   │
│   └────────────────────────┬───────────────────────────────────────┘   │
│                            │ REST API + WebSocket                      │
│                            ▼                                           │
│   Backend Server (Express 5 + Node 22+)                                │
│   ┌────────────────────────────────────────────────────────────────┐   │
│   │  Multi-Role RBAC (Root Admin, IT Admin, Staff, Read-Only)      │   │
│   │  Rate-Limiting & Security Throttling (Helmet, Brute-Force Gate)│   │
│   │  Unified Event Bus & Live WebSockets Manager                   │   │
│   └────────────────────────┬───────────────────────────────────────┘   │
│                            │ WAL Concurrency                           │
│                            ▼                                           │
│   Persistence Layer (SQLite3 / Better-SQLite3)                         │
│   ┌────────────────────────────────────────────────────────────────┐   │
│   │  Write-Ahead Logging (WAL) Mode with Single-Writer Lock        │   │
│   │  Umzug Migration Runner (Up & Down Transactional Steps)        │   │
│   │  Automated Hot Backups & Verified Disaster Recovery Drills     │   │
│   └────────────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────────────┘
```

### Key Engineering Pillars

- **Pure Semantic Design System**: Engineered using CSS custom properties (`--color-*`, `--glass-*`, `--text-*`). Never hardcodes raw palette classes in UI components, ensuring fluid, 100% theme switching across all 9 presets without UI flashing.
- **SQLite Concurrency & WAL Mode**: Configured with `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = NORMAL`, and custom application-level single-writer mutex gates to eliminate SQLite lock contention during simultaneous read/write bursts.
- **Production-Grade Migrations**: Uses [Umzug](https://github.com/sequelize/umzug) to track, execute, and verify database schema migrations both forward and rollback, ensuring consistent states across development and production deployments.
- **Live WebSocket Push Engine**: Bidirectional WebSocket synchronization pushes immediate toast alerts and updates whenever hardware is checked out, tickets change state, or new messages arrive.
- **Enterprise Multi-Role RBAC**:
  - **Root Admin**: Full system authority, user provisioning, security overrides, and system settings.
  - **IT Admin**: Hardware asset lifecycle, storage inventory, helpdesk dispatcher, private admin notes, and conversations.
  - **Staff**: Self-service asset requests, personal inventory overview, helpdesk ticketing, leave submissions, and direct messaging.
  - **Read-Only**: Auditor access to reports, asset types, consumables, and activity logs without mutation privileges.

---

## 🚀 Core Feature Tour

### 1. Hardware Asset Inventory & Lifecycle Management
- Track complete asset lifecycles: **Available**, **In-Use**, **Maintenance**, **Storage**, and **Decommissioned**.
- Filter by Category, Location, Assigned User, Condition, and Status.
- **QR Code Engine**: Generate and print batch QR asset labels with one click (`qrcode.react` + custom print layouts) for physical tagging and smartphone camera barcode scanning via the built-in Scan Station.

### 2. Helpdesk Dispatcher & Kanban Workspace
- **Dual View Modes**: Switch seamlessly between a rapid **Kanban Board** (drag/click state transitions) and a high-density **Dispatcher Table**.
- Prioritization matrix: Critical, High, Medium, Low with automated visual SLA warnings.
- Ticket audit trail: Tracks full reassignment history, status updates, technician notes, and linked inventory items.

### 3. Real-Time Conversation Workspace & Messaging
- Direct peer-to-peer and team messaging channels for staff and technicians.
- Integrated unread notification badges in the navigation sidebar.
- Live WebSocket event subscriptions with instantaneous message delivery and typing indicators.

### 4. Personnel Leave Management & Approvals
- Staff submission portal for Vacation, Medical, and Personal Leave with instant balance calculation.
- **Root-admin-only** approval inbox with conflict calendar visualization (`/leave-approvals`).
- Notification bell and badge alerts for pending reviews (Root Admin only).

### 5. Multi-Theme Glassmorphism Engine
Choose from **9 hand-crafted theme presets** with persistent local and cloud preferences:
- 🌌 **Studio Dark** (Default — deep indigo obsidian glass)
- ☀️ **Light Mode** (Clean, crisp studio daylight)
- 🖤 **Noir** (Monochrome high-fashion slate)
- 🍵 **Matcha** (Earthy, organic sage and botanical tones)
- 🔮 **Midnight Blue** (Deep oceanic navy glass)
- 💎 **Obsidian** (Pure black AMOLED contrast)
- 🌿 **Emerald Studio** (High-tech cyber emerald)
- 🌸 **Rose Quartz** (Refined warm champagne glass)
- ⚡ **Cyberpunk** (High-energy electric violet and amber)

---

## 🛠️ Tech Stack & Dependencies

| Area | Technologies |
| :--- | :--- |
| **Frontend Core** | React 19, React Router 7, Vite 8, Tailwind CSS 4 |
| **Icons & Visuals** | Lucide React, Recharts, Framer Motion |
| **Backend Core** | Node.js 22+, Express 5, CORS, Multer |
| **Database & Cache** | SQLite (Better-SQLite3 / SQLite3), WAL Mode, Umzug Migrations |
| **Security & Auth** | JWT (`jsonwebtoken`), `bcrypt`, `helmet`, `express-rate-limit` |
| **Realtime & Logging** | WebSockets (`ws`), Pino HTTP logger with daily rotation (`pino-roll`) |
| **Documents & Barcodes** | QRCode.react, browser print-to-PDF export |
| **Quality & Auditing** | Oxlint, Puppeteer E2E test suites, k6 load testing scenarios |

---

## 📦 Getting Started & Installation

### Prerequisites
- **Node.js**: `v20.x` or `v22.x+`
- **npm**: `v10.x+`

### 1. Clone the Repository
```bash
git clone https://github.com/mylad01/IT-asset-manager.git
cd IT-asset-manager/IT-asset-manager
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Configuration
Copy the sample environment file (or create `.env` in the project root):
```bash
# Server configuration
PORT=3000
NODE_ENV=development
JWT_SECRET=super_secret_studio_jwt_token_key_change_in_production

# Database configuration
DB_PATH=./server/db/database.sqlite
```

### 4. Initialize Database & Migrations
Run the automated migration runner and seed baseline accounts and inventory:
```bash
# Run schema migrations
npm run db:migrate

# Seed the complete demo dataset (users, assets, tickets, notifications,
# conversations with internal notes, asset kits and consumables)
npm run seed:all
```
> *Or run a clean reset with a single command:* `npm run reset:db`

### 5. Launch Development Environment
```bash
# Starts backend server and Vite frontend concurrently
npm run dev
```

Or run everything (built React frontend + Express API + WebSockets) on a single port (`3000`):
```bash
npm run build
npm start
```

Visit **`http://localhost:3000`** (single-port production mode) or **`http://localhost:5174`** (Vite dev mode) in your browser.

### 🐳 Docker & Production Compose

Run the full production build (compiled React SPA + Express API + WebSockets + SQLite) in a non-root container with persistent storage under `/data`:

```bash
# 1. Generate a strong JWT_SECRET and start the stack
JWT_SECRET=$(openssl rand -hex 32) docker compose up -d --build

# 2. Check container health (polls /api/health)
docker compose ps
```

- **Persistent volume**: `docker-compose.yml` mounts `studio_it_data` at `/data` and sets `DB_PATH=/data/database.sqlite`, `UPLOADS_DIR=/data/uploads`, `LOG_DIR=/data/logs`, and `BACKUP_PATH=/data/backups` so SQLite (including `-conversations-archive.sqlite`), uploads, logs, and backups survive container restarts and recreations.
- **First-run setup**: Because `NODE_ENV=production` skips automatic dev user seeding, visit `http://localhost:3000` after first boot to create your Root Admin account through the setup wizard.
- **Optional demo seeding** (for staging/evaluation only — stop the running container first so SQLite's single-writer lock is respected):
  ```bash
  docker compose stop app
  docker compose run --rm -e NODE_ENV=development app sh -c "npm run seed:users && npm run seed:tickets && npm run seed:bulk"
  docker compose start app
  ```

### ☁️ One-Click Cloud Launch
- **GitHub Codespaces**: Click **Open in GitHub Codespaces** above (or **Code → Codespaces → Create codespace on main**). The `.devcontainer/devcontainer.json` setup installs packages, seeds the SQLite database, builds the frontend, starts the server on port `3000`, and opens the app automatically.
- **Render**: Includes a multi-stage `Dockerfile` and `render.yaml` (`runtime: docker`, `healthCheckPath: /api/health`, auto-generated `JWT_SECRET`). Note that Render's `free` plan uses ephemeral container storage; attach a Render Persistent Disk at `/data` and set `DB_PATH`, `UPLOADS_DIR`, `LOG_DIR`, and `BACKUP_PATH` (see commented block in `render.yaml`) for durable persistence.

---

## ⚡ Quick Interview / First-Time Setup

Copy-paste these blocks on Windows (PowerShell or CMD). Run them from the folder where you want the project. The repository contains the app in a nested `IT-asset-manager` folder, so the `cd` step is required.

### Option A — Local Node Setup (recommended for interviews)

```powershell
git clone https://github.com/mylad01/IT-asset-manager.git
cd IT-asset-manager\IT-asset-manager
npm install
npm rebuild sqlite3 better-sqlite3 bcrypt --ignore-scripts=false
npm run build
npm run seed:all
npm start
```

Then open **http://localhost:3000** and log in with a demo account (table below).

> If port `3000` is already in use, stop the other process first. `npm run seed:all` refuses to run while the app is serving — run it before `npm start`.
> To rebuild a clean demo later: `npm run kill`, `npm run reset:db`, `npm run seed:all`, `npm start`.

### Option B — Docker Setup

```powershell
docker build -t it-asset-manager-app:latest .
docker run -d --name it-asset-manager-app -p 3000:3000 -e JWT_SECRET=studio_demo_secret_change_me -e DB_PATH=/data/database.sqlite -e UPLOADS_DIR=/data/uploads -e LOG_DIR=/data/logs -e BACKUP_PATH=/data/backups -v studio_it_data:/data it-asset-manager-app:latest
docker exec -e NODE_ENV=development -e RESET_DB_ALLOW_LIVE=1 it-asset-manager-app node scripts/seedAll.js
```

Then open **http://localhost:3000**. The named volume `studio_it_data` keeps the database, uploads and backups between container restarts.

> The runtime image has no `npm`, so seeding runs `node scripts/seedAll.js` directly. The `RESET_DB_ALLOW_LIVE=1` flag lets the demo seed write while the container is live — use it only for demo/interview data, never against production data.
> To reset the demo: `docker rm -f it-asset-manager-app`, `docker volume rm studio_it_data`, then repeat the `docker run` and `docker exec` lines.

### Demo Login Credentials

| Role | Username | Email | Password |
| :--- | :--- | :--- | :--- |
| **Root Admin** | `admin` | `admin@studio.com` | `admin` |
| **IT Admin** | `admin1` | `admin1@studio.com` | `12345678` |
| **IT Admin** | `admin2` | `admin2@studio.com` | `12345678` |
| **Staff** | `staff1` | `staff1@studio.com` | `12345678` |
| **Staff** | `staff2` | `staff2@studio.com` | `12345678` |
| **Read-Only** | `readonly` | `readonly1@studio.com` | `readonly1234` |

---

## 🔑 Seeded Test Credentials

The database seeder provisions pre-configured accounts spanning every privilege tier:

| Role | Username | Email | Password | Access Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Root Admin** | `admin` | `admin@studio.com` | `admin` | Full system control, user provisioning, global settings |
| **IT Admin** | `admin1` | `admin1@studio.com` | `12345678` | Asset lifecycle, helpdesk dispatch, leave approvals |
| **IT Admin** | `admin2` | `admin2@studio.com` | `12345678` | Secondary IT admin account |
| **Staff** | `staff1` | `staff1@studio.com` | `12345678` | Self-service hardware requests, tickets, messaging |
| **Staff** | `staff2` | `staff2@studio.com` | `12345678` | Secondary staff account |
| **Read-Only** | `readonly` | `readonly1@studio.com` | `readonly1234` | Audit and inspection access |

---

## 🧪 Testing & Reliability Tooling

Studio IT Sync comes with comprehensive automated diagnostic and testing suites:

```bash
# Run oxlint across the entire codebase
npm run lint

# Run production Vite build
npm run build

# Run end-to-end Puppeteer UI user journey test
npm run test:ui

# Verify table first-load latency & query consistency
npm run test:tables

# Run automated database backup & disaster recovery drills
# (conversation archive + full project backup → wipe → restore → boot)
npm run test:restore

# Seed scripts (each is idempotent and refuses to run while the app is live)
npm run seed:conversations
npm run seed:kits
npm run seed:consumables

# Run k6 load test scenarios
npm run load:read
npm run load:write
npm run load:auth
```

---

## 👨‍💻 Author & Contact

Developed with passion by **mylad01**:

- **GitHub**: [@mylad01](https://github.com/mylad01)
- **Repository**: [https://github.com/mylad01/IT-asset-manager](https://github.com/mylad01/IT-asset-manager)
- **Email**: [miladnasrollahi.mn@gmail.com](mailto:miladnasrollahi.mn@gmail.com)

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
