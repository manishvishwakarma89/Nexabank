<div align="center">

# NexaBank

**A full-stack banking web application built with Next.js and MongoDB, packaged as separate frontend and backend containers and run with Docker Compose.**

[![Next.js](https://img.shields.io/badge/Next.js-App%20Router-black.svg)](frontend/)
[![Node.js](https://img.shields.io/badge/Node.js-20-339933.svg)](backend/)
[![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248.svg)](docker-compose.yml)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED.svg)](docker-compose.yml)
<img width="1829" height="963" alt="Screenshot From 2026-12-11 16-14-07" src="https://github.com/user-attachments/assets/d07ee14d-bda0-4550-b8c0-4463a1125a0a" />
<br>


</div>

---

## Contents

1. [Overview](#overview)
2. [Project tiers](#project-tiers)
3. [Architecture](#architecture)
4. [How a request flows](#how-a-request-flows)
5. [Technology stack](#technology-stack)
6. [Run it locally](#run-it-locally)
7. [Configuration reference](#configuration-reference)
8. [Docker setup](#docker-setup)
9. [Repository layout](#repository-layout)
10. [Kubernetes deployment (kind)](#kubernetes-deployment-kind)
11. [Troubleshooting](#troubleshooting)
12. [Design decisions](#design-decisions)
13. [Known limits](#known-limits)

---

## Overview

NexaBank is a web banking application. Customers sign in and use a dashboard to manage their accounts. The project is split into three containers that talk over one private Docker network:

| Container | Role | Port |
| --- | --- | --- |
| `nexabank-frontend` | Next.js app (pages, components, dashboard) | 3000 |
| `nexabank-backend` | Node.js API (business logic, Mongoose models) | 5000 |
| `nexabank-mongo` | MongoDB 7 database with a persistent volume | 27017 |

One command builds and starts everything:

```bash
docker compose up --build
```

---

## Project tiers

Each tier has one job and talks only to its neighbours.

| Tier | Responsibility | Components | Where it lives |
| --- | --- | --- | --- |
| **1. Client** | Pages and user interaction | Browser | n/a |
| **2. Frontend** | UI, routing, dashboard | Next.js (App Router), React components | `frontend/` |
| **3. Backend** | API, validation, database access | Node.js, Mongoose models, DB connection helper | `backend/` |
| **4. Data** | Persistent storage | MongoDB 7 with a named volume | `docker-compose.yml` |
| **5. Delivery** | Packaging and local orchestration | Multi-stage Dockerfiles, Docker Compose, `nexabank-net` bridge network | `frontend/Dockerfile`, `backend/Dockerfile`, `docker-compose.yml` |

---

## Architecture

### System overview

```mermaid
flowchart TB
    user([Customer browser])

    subgraph net["Docker bridge network: nexabank-net"]
        direction TB
        fe[Frontend<br/>Next.js :3000]
        be[Backend API<br/>Node.js :5000]
        db[(MongoDB :27017<br/>volume: mongo_data)]
        be --> db
    end

    user -->|http://localhost:3000| fe
    user -->|http://localhost:5000<br/>NEXT_PUBLIC_API_URL| be
```

- All three containers join `nexabank-net`, so they reach each other by service name (`backend`, `mongo`).
- The browser calls the backend directly, so `NEXT_PUBLIC_API_URL` must be an address your browser can reach, not the Docker-internal name.
- Only the database is private by design; remove its `ports` entry before any real deployment.

### Startup order

```mermaid
flowchart LR
    m[mongo<br/>healthcheck: ping] -->|service_healthy| b[backend]
    b --> f[frontend]
```

The backend waits until MongoDB answers a `ping`, and the frontend starts after the backend.

---

## How a request flows

```mermaid
sequenceDiagram
    autonumber
    actor U as Customer
    participant F as Frontend (Next.js)
    participant B as Backend API
    participant D as MongoDB

    U->>F: Open /dashboard
    F-->>U: Page and client code
    U->>B: API request (NEXT_PUBLIC_API_URL)
    B->>D: Query via Mongoose
    D-->>B: Documents
    B-->>U: JSON response
```

---

## Technology stack

| Area | Technology |
| --- | --- |
| Frontend | Next.js (App Router), React, `jsconfig.json` path aliases |
| Backend | Node.js 20, Mongoose models |
| Database | MongoDB 7 |
| Containers | Docker multi-stage builds (non-root runtime users) |
| Orchestration | Docker Compose, user-defined bridge network |

---

## Run it locally

Requirements: Docker with Compose.

**1. Create the environment files**

```bash
touch backend/.env.local
echo "MONGO_PASSWORD=your-strong-password" > .env
```

Avoid `@`, `:` and `/` in the password. They break the MongoDB connection URI unless URL-encoded.

**2. Check the frontend config**

`frontend/next.config.js` must enable standalone output, and `frontend/public/` must exist:

```js
const nextConfig = {
  output: 'standalone',
};
module.exports = nextConfig;
```

**3. Build and start**

```bash
docker compose up --build
```

| Service | URL |
| --- | --- |
| Frontend | <http://localhost:3000> |
| Backend API | <http://localhost:5000> |
| MongoDB | `mongodb://nexabank:<password>@localhost:27017/?authSource=admin` |

**Useful commands**

```bash
docker compose up -d --build     # run in the background
docker compose logs -f backend   # follow one service's logs
docker compose config            # validate and print the parsed compose file
docker compose down              # stop everything
docker compose down -v           # stop and delete the database volume
docker network inspect nexabank-net
```

### Running without Docker

```bash
# terminal 1 - backend
cd backend && npm install && npm run dev

# terminal 2 - frontend
cd frontend && npm install && npm run dev
```

Run a local MongoDB (or point `MONGODB_URI` at one) before starting the backend.

---

## Configuration reference

**Compose-level variables** (a `.env` file next to `docker-compose.yml`):

| Name | Default | Used for |
| --- | --- | --- |
| `MONGO_PASSWORD` | `changeme` | MongoDB root password and the backend connection string |
| `NEXT_PUBLIC_API_URL` | `http://localhost:5000` | Backend address used by the browser; baked into the frontend at build time |

**Backend** (environment, set by Compose and `backend/.env.local`):

| Name | Value in Compose | Used for |
| --- | --- | --- |
| `NODE_ENV` | `production` | Runtime mode |
| `PORT` | `5000` | API listen port |
| `MONGODB_URI` | `mongodb://nexabank:<password>@mongo:27017/nexabank?authSource=admin` | Database connection |

Anything else the backend needs (JWT secrets, API keys) goes in `backend/.env.local`, which is read through `env_file` and must never be committed.

---

## Docker setup

| File | Purpose |
| --- | --- |
| `frontend/Dockerfile` | Three stages (deps, build, run). Produces a small Next.js standalone image that runs as a non-root user on port 3000 |
| `backend/Dockerfile` | Installs production dependencies only and runs `node server.js` as a non-root user on port 5000 |
| `frontend/.dockerignore`, `backend/.dockerignore` | Keep `node_modules`, `.next`, `.git` and env files out of the build context |
| `docker-compose.yml` | Defines `frontend`, `backend`, `mongo`, the `nexabank-net` bridge network and the `mongo_data` volume |

Build one image on its own:

```bash
docker build -t nexabank-frontend ./frontend
docker build -t nexabank-backend ./backend
```

---

## Kubernetes deployment (kind)

The `k8s/` directory holds manifests for deploying NexaBank on a local [kind](https://kind.sigs.k8s.io/) cluster. The cluster runs one control-plane node and two workers, with port 5000 mapped to the host.

**Create the cluster**

```bash
kind create cluster --config k8s/kind-config.yml --name bankapp-cluster
```

**Apply the manifests**

```bash
kubectl apply -f k8s/01-namespace.yml
kubectl apply -f k8s/02-configmap.yml
kubectl apply -f k8s/03-secrets.yml
kubectl apply -f k8s/04-pv.yml
kubectl apply -f k8s/05-pvc.yml
kubectl apply -f k8s/mongo-deployment.yml
kubectl apply -f k8s/06-bank-deployment.yml
kubectl apply -f k8s/bankapp-frontend-deploy.yml
kubectl apply -f k8s/07-redis-deployment.yml
kubectl apply -f k8s/service.yml
```

The frontend and backend Deployments each tolerate both `control-plane` and `master` taints so they schedule on kind nodes, use `imagePullPolicy: IfNotPresent` for offline `:latest` images, and include `initialDelaySeconds` on their probes. The frontend gets `MONGODB_URI` and `JWT_SECRET` through `envFrom` from the existing configmap/secret — without these, registration fails with `MONGODB_URI is not set in .env.local`.

**Verify rollouts**

```bash
kubectl rollout status deploy/mongo -n nexabankapp
kubectl rollout status deploy/nexabankapp-deployment -n nexabankapp
kubectl rollout status deploy/nexabank-frontend -n nexabankapp
kubectl rollout status deploy/redis -n nexabankapp
```

**Access the app**

The frontend Service is `ClusterIP` on port `3000`. Port-forward it to test locally:

```bash
kubectl port-forward service/nexabank-frontend-service -n nexabankapp 3000:3000
# then open http://localhost:3000/register
```

**Notes**
- External ingress (Gateway API / Envoy Gateway + cert-manager) is described in `k8s/gateway.yml` and requires Gateway API CRDs installed on the cluster.
- Redis is deployed but not yet wired into the frontend.

---

## Repository layout

```
.
├── frontend/               Next.js app
│   ├── app/                routes (App Router), including dashboard
│   ├── components/         shared React components
│   ├── public/             static assets
│   ├── next.config.js      output: 'standalone'
│   ├── package.json
│   ├── Dockerfile
│   └── .dockerignore
├── backend/                Node.js API
│   ├── lib/                database connection helper
│   ├── models/             Mongoose models
│   ├── server.js           API entry point
│   ├── package.json
│   ├── Dockerfile
│   └── .dockerignore
├── docker-compose.yml      frontend + backend + mongo on nexabank-net
├── .env                    compose variables (not committed)
└── README.md
```

---

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `You cannot have two parallel pages that resolve to the same path` | Two `page.js` files map to one URL, for example `app/dashboard` and `app/(app)/dashboard`. Keep only one |
| `404` on a page | `page.js` is missing, misnamed, or `app/` is not next to the `package.json` that Next.js runs from |
| `sh: next: not found` | Dependencies are not installed. Run `npm install` in the folder with `package.json` |
| `services.restart must be a mapping` | A service is missing its header or has broken indentation in `docker-compose.yml`. Run `docker compose config` to find the line |
| Backend cannot connect to MongoDB | The URI must use host `mongo`, not `localhost`, and include `?authSource=admin` |
| Frontend still calls the old API URL | `NEXT_PUBLIC_API_URL` is baked in at build time. Rebuild with `docker compose up --build` |

---

## Design decisions

- **Separate frontend and backend images.** Each service has its own dependencies, build and release cycle, and can be scaled or replaced on its own.
- **Standalone Next.js output.** The runtime image contains only what the server needs, which keeps it small.
- **User-defined bridge network.** `nexabank-net` gives service-name discovery and keeps the stack isolated from other containers on the host.
- **Health-gated startup.** The backend starts only after MongoDB reports healthy, so it never boots against a database that is not ready.
- **Non-root containers.** Both application images run as an unprivileged user.
- **Secrets in env files, not in images.** Passwords come from `.env` and `backend/.env.local`, which are git-ignored.

---

## Known limits

- This setup is meant for development and learning. The default MongoDB password is `changeme` until you set `MONGO_PASSWORD`.
- MongoDB runs as a single instance with no replication or backups, and its port is published to the host for convenience.
- There is no TLS. Put a reverse proxy (Nginx, Caddy, Traefik) in front for HTTPS.
- The browser calls the backend directly, so the backend must allow CORS from the frontend origin.
- No automated tests or CI pipeline are included yet.

---

## License

MIT, see [LICENSE](LICENSE).
