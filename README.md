# Expense Report System

A full-stack expense report management system built for eSpace, featuring multi-role access control, approval workflows, cost center analytics, and PDF/Excel exports.

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | FastAPI, SQLAlchemy 2.0 (async), PostgreSQL 16 |
| Frontend | React 18, Vite, Tailwind CSS, TanStack Query, Recharts |
| Auth | JWT (Bearer tokens) |
| Infrastructure | Docker Compose, Nginx |

## Features

- **Expense Reports** — create, submit, and track reports with line items and receipt uploads
- **Multi-currency** — enter amounts in any currency with exchange rate conversion to base currency
- **Approval Workflows** — configurable multi-step approval chains per cost center
- **Cost Center Dashboard** — budget tracking, spending analytics, and per-category breakdowns
- **Analytics Charts** — status donut, spent vs budget gauge, category bars, monthly trend line
- **Role-based Access** — super admin, admin, cost center owner, approver, regular user
- **Notifications** — in-app notifications for submissions, approvals, and rejections
- **PDF & Excel Export** — export any approved report

## Roles

| Role | Access |
|---|---|
| `super_admin` | Full access to everything |
| `admin` | Manage users, cost centers, categories, workflows |
| `cost_center_owner` | View their cost center dashboard and reports |
| `approver` | Approve or reject reports assigned to them |
| `regular_user` | Submit and manage their own reports |

## Getting Started

### Prerequisites
- Docker & Docker Compose

### Run locally

```bash
git clone https://github.com/ahmedyahamid/expense-report-system.git
cd expense-report-system
docker compose up --build
```

The app will be available at **http://localhost**.

The API runs at **http://localhost:8000/api/v1** with interactive docs at **http://localhost:8000/docs**.

### Default credentials

A super admin account is seeded on first run:

| Field | Value |
|---|---|
| Email | `admin@example.com` |
| Password | `admin123` |

## Project Structure

```
expense-report-system/
├── backend/
│   ├── app/
│   │   ├── models/          # SQLAlchemy ORM models
│   │   ├── schemas/         # Pydantic request/response schemas
│   │   ├── routers/         # FastAPI route handlers
│   │   ├── dependencies.py  # Auth & permission guards
│   │   └── main.py          # App entrypoint, CORS, middleware
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── pages/           # Route-level page components
│   │   ├── components/      # Shared UI components
│   │   ├── contexts/        # Auth context
│   │   └── services/api.js  # Axios API client
│   ├── Dockerfile
│   └── package.json
├── nginx/                   # Reverse proxy config
└── docker-compose.yml
```

## API Overview

| Resource | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `GET /auth/me` |
| Users | `GET/POST /users`, `PATCH/DELETE /users/{id}` |
| Expense Reports | `GET/POST /expenses`, `PATCH/DELETE /expenses/{id}` |
| Line Items | `POST /expenses/{id}/line-items`, `DELETE /expenses/{id}/line-items/{item_id}` |
| Submissions | `POST /expenses/{id}/submit`, `POST /expenses/{id}/approve` |
| Exports | `GET /expenses/{id}/export/pdf`, `GET /expenses/{id}/export/excel` |
| Cost Centers | `GET/POST /cost-centers`, `GET /cost-centers/{id}/overview` |
| Budgets | `PUT /cost-centers/{id}/budgets` |
| Categories | `GET/POST /categories`, `PATCH /categories/{id}` |
| Workflows | `GET/POST /workflows`, `DELETE /workflows/{id}` |
| Notifications | `GET /notifications`, `PATCH /notifications/{id}/read` |
| Dashboard | `GET /dashboard` |
