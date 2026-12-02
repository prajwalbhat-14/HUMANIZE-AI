# HumanizeAI — AI Writing Improver

A local-first writing assistant with a React frontend and Flask backend. It rewrites for clarity, tone, flow, and readability. It does **not** guarantee bypassing AI detectors or plagiarism checkers; detector results are unreliable and no rewrite can guarantee originality.

## Requirements
- Windows 10/11
- Python 3.10+
- Node.js 18+
- Optional: OpenAI API key, or Ollama installed locally

## Start everything (Windows)
1. Extract this folder.
2. Double-click `Run-HumanizeAI.ps1` (or right-click → **Run with PowerShell**).
3. On first launch it creates the Python virtual environment, installs dependencies, installs frontend packages, and starts both servers.
4. The browser opens at `http://localhost:3000`.

If PowerShell blocks the script, open PowerShell in this folder and run:
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\Run-HumanizeAI.ps1
```

The script opens separate terminal windows for backend and frontend. Close those windows to stop the servers.

## Configure OpenAI
Copy `backend\.env.example` to `backend\.env` and add your key:
```
OPENAI_API_KEY=your_key_here
```
The frontend defaults to Ollama with the `llama3.2` model, so no OpenAI key is needed for local writing. Ensure Ollama is running at `http://localhost:11434` and pull the model with `ollama pull llama3.2`. OpenAI remains available in the provider settings when a valid API key is configured. Writing preferences are saved in this browser and restored after refresh.

## Manual start (optional)
Backend:
```powershell
cd backend
.\venv\Scripts\Activate.ps1
python app.py
```
Frontend:
```powershell
cd frontend
npm install
npm start
```

## API
- `GET /api/health`
- `POST /api/humanize` with `text`, `provider`, `model`, `tone`, `temperature`, and `passes`.
- Optional `review_citations: true` requests an advisory review of claims that may need sources. This makes one extra model request, does not verify references, and is not a plagiarism check.

## Project layout
```
HumanizeAI/
├── Run-HumanizeAI.ps1
├── README.md
├── backend/
│   ├── app.py
│   ├── humanizer.py
│   ├── model_handler.py
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── package.json
    ├── public/index.html
    └── src/
        ├── index.js
        ├── App.js
        ├── App.css
        └── api/humanize.js
```
