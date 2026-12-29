# CartPilot AI — Shop by Goal, Not by Keywords

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Render-46E3B7?style=for-the-badge&logo=render&logoColor=white)](https://cartpilot-ai-w0rc.onrender.com/)

**Live Demo:** https://cartpilot-ai-w0rc.onrender.com/ *(Free-tier instance may take ~30–60s to wake up on the first load.)*

Complete full-stack AI-powered e-commerce platform combining traditional online shopping with Goal-to-Basket Mission Mode, deterministic Requirement Fit Scores, structured Product Compatibility checks, Voice Shopping, Visual Image Search, AI Review Intelligence, Saved Mission Snapshot Revalidation, Context-Aware AI Shopping Assistant, Razorpay + Verified Demo Payments, and a Protected Admin Dashboard.

---

## Quick Start (Zero Paid API Keys Required!)

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **(Optional) Configure environment variables**
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   *(On PowerShell: `Copy-Item .env.example .env`)*

3. **Run frontend + backend together**
   ```bash
   npm run dev
   ```
   - Frontend: **http://localhost:5173**
   - Backend API: **http://localhost:5000**
   - Database (`server/data/db.json`) auto-seeds 43 products, reviews, sample orders, and demo accounts on first start!
   - To reset/reseed anytime: `npm run seed`

---

## Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| **Customer Demo** | `demo@cartpilot.ai` | `Demo@123` |
| **Admin Console** | `admin@cartpilot.ai` | `Admin@123` |

Demo coupons in Cart/Checkout: **`PILOT10`**, **`SETUP500`**, **`MISSION15`**

---

## Where to Add Optional API Keys (`.env`)

CartPilot AI works **100% out of the box** without any paid keys using deterministic NLP, rule-based compatibility, client-side Canvas image descriptors, free browser Web Speech API, and Verified Demo Payment Mode.

To upgrade specific modules, open **`.env`** in the project root:

1. **Gemini API (Recommended — enhances Mission parsing, AI Assistant, Review summaries & Vision search)**
   - Get a key at [Google AI Studio](https://aistudio.google.com/app/apikey)
   - Set:
     ```env
     GEMINI_API_KEY=your_gemini_key_here
     GEMINI_MODEL=gemini-2.0-flash
     ```
2. **OpenAI API (Alternative LLM + Vision + Whisper speech-to-text)**
   - Get a key at [OpenAI Platform](https://platform.openai.com/api-keys)
   - Set:
     ```env
     OPENAI_API_KEY=your_openai_key_here
     OPENAI_MODEL=gpt-4o-mini
     OPENAI_WHISPER_MODEL=whisper-1
     ```
3. **Razorpay Test/Live Payment Gateway**
   - Get test keys at [Razorpay Dashboard](https://dashboard.razorpay.com/app/keys)
   - Set:
     ```env
     RAZORPAY_KEY_ID=rzp_test_xxxxxxxxx
     RAZORPAY_KEY_SECRET=your_secret_here
     VITE_RAZORPAY_KEY_ID=rzp_test_xxxxxxxxx
     ```
4. **JWT Security Secret (required before deploying publicly)**
   ```env
   JWT_SECRET=a-long-random-secret-string
   ```

Restart `npm run dev` after editing `.env`. Check active integrations anytime at `http://localhost:5000/api/health`.

---

## Production Build

```bash
npm run build
npm start
```
The Express server automatically serves the built `dist/` frontend alongside `/api/*`.
