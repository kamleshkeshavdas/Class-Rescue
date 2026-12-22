# Deploying ClassRescue on Render (Single Web Service)

ClassRescue serves both the REST API and the built React frontend from one Node/Express server, so you only need **one** Render Web Service.

## 1. Push to GitHub

1. Create a new GitHub repository (e.g., `classrescue`).
2. In your project folder, run:
   ```bash
   git init
   git add .
   git commit -m "Initial ClassRescue app"
   git branch -M main
   git remote add origin https://github.com/<your-username>/classrescue.git
   git push -u origin main
   ```
   *(Make sure `.env` is NOT committed — it is already listed in `.gitignore`.)*

## 2. Create One Render Web Service

1. Sign in to [Render](https://render.com).
2. Click **New +** → **Web Service**.
3. Connect your GitHub account and select the `classrescue` repository.

## 3. Configure Build & Start Commands

- **Runtime:** `Node`
- **Build Command:**
  ```
  npm install && npm run build
  ```
- **Start Command:**
  ```
  npm start
  ```
- **Health Check Path (optional):** `/api/health`

*(Alternatively, you can click **New +** → **Blueprint** and Render will read `render.yaml` automatically.)*

## 4. Set Environment Variables (Optional)

In Render → **Environment**, add any of the following:

| Variable | Required? | Description |
| --- | --- | --- |
| `MONGODB_URI` | Optional | MongoDB Atlas connection string. If omitted, ClassRescue uses isolated demo persistence. |
| `GEMINI_API_KEY` | Optional | Google Gemini API key for LLM parsing. If omitted, the built-in deterministic parser runs. |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-2.0-flash`. |

*Do not set `PORT` manually — Render injects it automatically.*

## 5. Connecting MongoDB Atlas (Optional)

1. Create a free cluster in [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Under **Database Access**, create a user and password.
3. Under **Network Access**, allow access from Render (or `0.0.0.0/0` for a hackathon demo).
4. Copy the connection string (`mongodb+srv://...`) and paste it into `MONGODB_URI` in Render.

## 6. Verify Your Deployment

1. Open your Render public URL (e.g., `https://classrescue.onrender.com`).
2. Confirm `/api/health` returns `{ "ok": true, ... }`.
3. Try the one-click **Teacher on leave** scenario, stress-test a backup, approve the plan, and refresh the page to confirm persistence.
