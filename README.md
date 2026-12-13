<div align="center">
  <img src="client/public/Assets/PurePick-logo-white.png" alt="PurePick Logo" width="96" />

  # PurePick

  AI-powered consumer product analysis monorepo combining multimodal packaging extraction, barcode lookup, safety scoring, alternative product discovery, and personalized product Q&A.
</div>

> [!IMPORTANT]
> **Project Status — Discontinued / No Longer Hosted:**
> PurePick's hosted web application and backend services have been permanently shut down (`https://purepick.vercel.app` and `https://purepick-backend-b90b.onrender.com` are offline). This repository consolidates the former frontend and backend (`PurePick-Backend`) into a single archived monorepo with patched dependencies for local reference and setup only.

---

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Features](#features)
- [Key Implementations](#key-implementations)
- [Technology Stack](#technology-stack)
- [Prerequisites](#prerequisites)
- [Environment Variables](#environment-variables)
  - [Client (`client/.env.local`)](#client-clientenvlocal)
  - [Server (`server/.env`)](#server-serverenv)
- [Local Development Setup](#local-development-setup)
- [Security Updates](#security-updates)
- [Screenshots](#screenshots)
- [License](#license)

---

## Overview

PurePick analyzes food, beverage, body care, and inhalable product packaging from uploaded or captured front/back photographs. It extracts ingredient lists, nutrition facts, and manufacture/expiry dates, evaluates ingredient health and environmental impact against user-specific allergies and conditions, links healthier Amazon India alternatives, and supports follow-up product Q&A.

Monorepo layout:

- `client/` — Next.js App Router frontend, NextAuth (Google OAuth & Credentials + OTP), MongoDB insight history, admin dashboard, and server-side `/api/chat` Gemini proxy.
- `server/` — Node.js Express + Socket.IO processing server handling barcode fallback (`@zxing/library` / OpenFoodFacts / OpenBeautyFacts / GoUPC), Gemini multimodal extraction & analysis (`@google/generative-ai`), Amazon product search via Google CSE + Cheerio, OTP rate-limiting routes, and Google Drive image archiving.

---

## Architecture

```mermaid
flowchart TD
    Browser["Next.js Client UI (ProductScanner / ProductChat)"] -->|"Dual Images + Barcode (Socket.IO)"| SocketServer["Express + Socket.IO Server (server/index.js)"]
    Browser -->|"POST /api/chat (User Question)"| ChatAPI["Next.js API Route (/api/chat)"]
    ChatAPI -->|"Server-Side Prompt"| Gemini["Google Gemini API (@google/generative-ai)"]
    SocketServer -->|"1. Product DB Lookup"| Catalog["GoUPC + OpenFoodFacts + OpenBeautyFacts"]
    Catalog -->|"2. Multimodal Extraction"| Gemini
    Gemini -->|"3. Date Extraction"| Dates["extract-dates.js"]
    Dates -->|"4. Health & Eco Scoring"| Gemini
    Gemini -->|"5. Alternative Links"| Amazon["Google Custom Search + Amazon.in Scraper"]
    Amazon -->|"6. Image Archival"| Drive["Google Drive API"]
    Drive -->|"7. Persist Insight"| Mongo["MongoDB Atlas (Mongoose)"]
    Mongo -->|"Socket Event: result-preparation"| Browser
```

---

## Features

- Dual-image camera capture and drag-and-drop scanner with perceptual-hash deduplication and client-side ZXing barcode scanning
- Personalized dietary, allergy, and chronic-condition profiles factored into product safety scores
- Structured ingredient hazard breakdown, nutritional charts, ecological scorecards, and expiry/manufacturing date parsing
- Google Custom Search + Amazon India scraping for healthier product alternatives
- Product-context Gemini chat persisted per insight in MongoDB
- Admin dashboard and user scan history management

---

## Key Implementations

### 1. Client-Side Perceptual Hashing & Dual-Scan Ingestion

- **Browser 2D-DCT Image Fingerprinting (`client/src/hooks/use-image-processing.ts`)**: Resizes front and back product captures onto a 16x16 grayscale canvas, computes a 2D Discrete Cosine Transform (DCT) over the top-left 8x8 low-frequency coefficients to generate a 64-bit perceptual hash (`pHash`), and compares Hamming distance (`calculateHammingDistanceHelper`) to detect duplicate captures before upload.
- **Realtime Socket.IO Pipeline (`server/utils/process-data.js`)**: Streams dual base64 buffers alongside client-side ZXing barcode detection into `processData`, emitting live stage updates (`image-upload`, `product-scanning`, `product-info-search`, `extraction`, `product-analysis`, `alternative-search`, `result-preparation`) back to the client.

### 2. Multimodal Packaging OCR & Open Catalog Enrichment

- **Barcode Lookup Across Public Registries (`server/utils/get-product-details.js`)**: Resolves scanned EAN/UPC codes via GoUPC (`fetchGoUpc`) and Open Food Facts (`fetchOpenFoodFacts`) with automatic fallback to Open Beauty Facts (`fetchOpenBeautyFacts`).
- **Dual-Image Gemini Structured Extraction (`server/services/ai/extract-and-format-data.js`)**: Feeds both product images plus merged barcode metadata into `gemini-1.5-pro` (with automatic retry fallback to `gemini-1.5-flash`) using `responseMimeType: "application/json"` (`temperature: 0.1`, `topK: 1`) to extract normalized ingredients, nutrition tables, allergens, additives, eco-packaging markers, and raw OCR text.

### 3. Custom Date-Extraction Engine (`server/utils/extract-dates.js`)

- Pure-JavaScript regex extraction engine running against combined front/back OCR text (`rawText.image1 + " " + rawText.image2`), avoiding extra LLM latency for packaging date parsing.
- Evaluates 16 ordered `datePatterns` covering ~792 format combinations (`DD-MMM-YYYY`, `MMM-DD-YYYY`, `YYYY-MM-DD`, `DD-MM-YY`, `MMM-YY`, `YYYY-MM`, etc.), context-aware manufacture keywords (`mfd`, `manufactured`, `mfg`, `produced`, `production date`), expiry keywords (`before`, `by`, `expires?`, `exp`, `until`, `expire`), and relative shelf-life expressions (`use before N days/weeks/months/years`).

### 4. Grounded AI Safety Analysis & Alternative Product Discovery

- **Search-Grounded Health & Eco Evaluation (`server/services/ai/ai-analysis.js`)**: Passes extracted product details alongside the authenticated user's allergies, dietary preferences, and chronic conditions (`getUserDetails`) to `gemini-2.0-flash` with `tools: [{ googleSearch: {} }]`, capturing `groundingMetadata` alongside structured JSON safety scores and warnings.
- **Healthier Alternative Resolution (`server/api/amazon-product-search.js`)**: Pairs AI-recommended cleaner alternatives with multi-key rotated Google Custom Search queries (`site:amazon.in`) and Cheerio scraping to surface purchase-ready local replacements.

### 5. Server-Side Context-Aware Product Chat (`client/src/app/api/chat/route.ts`)

- Protected Next.js route handler (`POST /api/chat`) that loads the scanned `ProductInsight` and authenticated user health profile from MongoDB, enforces a per-product conversation cap (`MAX_MESSAGES`), injects full ingredient/nutrition/user-profile context into `gemini-1.5-flash` (`GOOGLE_GEMINI_API_KEY`), and persists user and assistant turns atomically in MongoDB.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| Frontend (`client/`) | Next.js 15.5 (`App Router`), React 18, TypeScript, Tailwind CSS, NextUI, Radix UI, MUI, Nivo, Framer Motion |
| Authentication & Mail | NextAuth v4 (Google OAuth + Credentials), bcryptjs, otplib, Nodemailer |
| Backend (`server/`) | Node.js, Express 4, Socket.IO 4, Cheerio, Axios, Google APIs (`googleapis`), `@google/generative-ai` |
| Database | MongoDB with Mongoose |

---

## Prerequisites

- **Node.js** `>= 20.0.0` (LTS `20.x`, `22.x`, or `24.x`) and **npm**
- **MongoDB** connection string (MongoDB Atlas or local MongoDB instance)
- **Google Gemini API key** (`GOOGLE_GEMINI_API_KEY`) for AI extraction, analysis, and chat
- Optional for full flows: Google OAuth client credentials, Gmail App Password for OTP/feedback emails, Google Drive service account JSON, and Google Custom Search API credentials

---

## Environment Variables

Copy the example templates before starting locally:

```powershell
Copy-Item client\.env.example client\.env.local
Copy-Item server\.env.example server\.env
```

### Client (`client/.env.local`)

| Variable | Description |
| :--- | :--- |
| `MONGODB_URL` | MongoDB connection string used by Next.js API routes |
| `NEXTAUTH_URL` | Local app base URL (`http://localhost:3000`) |
| `NEXTAUTH_SECRET` | Random 32+ byte secret for NextAuth JWT signing |
| `GOOGLE_CLIENT_ID_2` | Google OAuth 2.0 Web Client ID |
| `GOOGLE_CLIENT_SECRET_2` | Google OAuth 2.0 Web Client Secret |
| `GOOGLE_GEMINI_API_KEY` | Server-only Google Gemini API key used by `POST /api/chat` |
| `NEXT_PUBLIC_SOCKET_URL` | Backend Socket.IO base URL (`http://localhost:7000`) |
| `NODEMAILER_EMAIL` | Sender Gmail address for OTP and feedback emails |
| `NODEMAILER_PASS` | 16-character Gmail App Password |

### Server (`server/.env`)

| Variable | Description |
| :--- | :--- |
| `NODE_ENV` | Runtime mode (`development` locally) |
| `ATLASDB_URL` | MongoDB connection string |
| `GOOGLE_GEMINI_API_KEY` | Google Gemini API key for server extraction and analysis |
| `GOOGLE_DRIVE_KEY` | Single-line Google Drive service account JSON string for image uploads |
| `GOOGLE_API_KEY_1` | Google Custom Search API key (supports `GOOGLE_API_KEY_1` through `GOOGLE_API_KEY_7`) |
| `SEARCH_ENGINE_ID_1` | Programmable Search Engine ID (`SEARCH_ENGINE_ID_1` through `SEARCH_ENGINE_ID_7`) |
| `GOOGLE_CREDENTIALS_JSON` | Optional base64-encoded Google Cloud Vision service account JSON |

---

## Local Development Setup

Install dependencies across both workspaces:

```powershell
npm run install:all
```

Run both frontend (`http://localhost:3000`) and backend (`http://localhost:7000`) concurrently:

```powershell
npm run dev
```

Additional root scripts:

```powershell
npm run dev:client    # Start Next.js client only
npm run dev:server    # Start Express + Socket.IO server only (node --watch)
npm run lint:client   # Run Next.js ESLint checks
npm run build         # Build Next.js production bundle
```

---

## Screenshots

| Overview Showcase | Scanner & Barcode Workflow |
| :---: | :---: |
| ![Overview Showcase](client/public/Assets/demo1.png) | ![Scanning Demo](client/public/Assets/scanning-demo.png) |

| AI Product Analysis | Nutrition Breakdown |
| :---: | :---: |
| ![AI Analysis](client/public/Assets/demo2.png) | ![Nutrition Demo](client/public/Assets/nutrition-demo.png) |

| Healthy Alternatives | Product Comparison | Interactive Product Chat |
| :---: | :---: | :---: |
| ![Alternatives Demo](client/public/Assets/alternative-demo.png) | ![Compare Demo](client/public/Assets/compare-demo.png) | ![Chat Demo](client/public/Assets/chat-demo.png) |

---

## License

This repository does not specify an open-source license unless added separately. Copyright (c) Devendra Suryavanshi.
