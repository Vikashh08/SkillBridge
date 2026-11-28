# SkillBridge — Academia–Industry Collaboration Portal with O*NET Skill Mapping

SkillBridge is a secure, role-based career intelligence and curriculum alignment platform connecting **Students**, **Industry Recruiters**, **Academicians**, and **Institutions** with standardized **O*NET** skill taxonomy mapping and an explainable Python AI/ML matching service.

## Architecture

- **`frontend/`**: React + TypeScript + Vite + Tailwind CSS + Recharts (`:5173`)
- **`backend/`**: Node.js + Express + TypeScript + PostgreSQL + OAuth 2.0 / OIDC (`:4000`)
- **`ai-service/`**: Python + FastAPI + NumPy TF-IDF/trigram & optional `sentence-transformers` embeddings (`:8000`)
- **`infra/keycloak/`**: Keycloak 26 realm export (`skillbridge-realm.json`) with pre-seeded OIDC users (`:8080`)
- **`infra/postgres/`**: PostgreSQL 16 initialization (`:5432`)

## Quick Start (Docker Compose)

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL, Keycloak (OIDC), Python AI service, Node.js API, and React frontend:
   ```bash
   docker compose up --build
   ```
3. Access:
   - Frontend: `http://localhost:5173`
   - Backend API Health: `http://localhost:4000/api/health`
   - AI Service Docs: `http://localhost:8000/docs`
   - Keycloak OIDC Realm: `http://localhost:8080/realms/skillbridge/.well-known/openid-configuration`

### Pre-seeded Keycloak OIDC Accounts (Password: `SkillBridge123!`)
- **Student**: `maya.patel@stateuniversity.edu`
- **Industry Recruiter**: `alex.rivera@novatech.io`
- **Academician**: `elena.chen@stateuniversity.edu`
- **Institution Admin**: `marcus.cole@stateuniversity.edu`

For local development without Keycloak running, set `OIDC_MODE=dev-oidc` in `.env`.

## Importing Full Official O*NET Database

Download the official tab-delimited database files from [onetcenter.org/database.html](https://www.onetcenter.org/database.html) and run:
```bash
cd backend
npm run onet:import -- --occupations /path/to/Occupation_Data.txt --skills /path/to/Skills.txt --version 29.1
```

## Running Tests & Verification

- **AI Service**:
  ```bash
  cd ai-service
  pytest
  python -m app.evaluate
  ```
- **Backend**:
  ```bash
  cd backend
  npm run typecheck && npm test && npm run build
  ```
- **Frontend**:
  ```bash
  cd frontend
  npm run typecheck && npm test && npm run build
  ```
