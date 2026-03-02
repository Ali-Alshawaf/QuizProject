# ⚡ Quiz Platform

AI-powered quiz generation from PDFs, Word docs, images, and text files.

**Stack:** ASP.NET Core .NET 8 · React + Vite + TypeScript · SQL Server · Google AI Studio (Vertex AI) · JWT Auth

---

## 💡 Fast pre‑extraction strategy (recommended)

Rather than uploading the raw file to the server and letting the AI “read” it, we now pull the text **locally in the browser** and send only the text to the quiz‑generator API. This cuts latency by orders of magnitude and keeps your AI provider usage very small (typically a few kilobytes of text instead of megabytes of binary).

### Why this matters

1. **PDFs & Word docs:** most digital files already contain selectable text. A client‑side parser (PDF.js / mammoth.js) can extract it in milliseconds.
2. **Images & scans:** use an OCR engine such as [Tesseract.js](https://github.com/naptha/tesseract.js) or the free [OCR.space API](https://ocr.space) to convert pixels → text before hitting the AI.
3. **Quicker AI calls:** once you have plain text, even a small/fast model like Google Gemini Flash 2.0 (or any other chat model) can generate a quiz without processing overhead.

> Avoid sending images or PDFs directly to the language model. They’re like using a telescope to read a book on your desk.

### Recommended client‑side tools

| File type | Library / API | Notes |
|-----------|---------------|-------|
| PDF       | `pdfjs-dist` (PDF.js) | extract text from each page in the browser; no network request. |
| Word (.docx) | `mammoth.js` | converts `.docx` to clean text/HTML. |
| Images / scanned docs | `tesseract.js` (or OCR.space API) | 25 k free requests/month; process locally or hit service for faster results. |

### Implementation plan (already applied to this repo)

1. **Detect file type** when user selects an upload (PDF, DOCX, TXT, JPG/PNG, etc.).
2. **Run appropriate extractor** in the browser and keep the resulting string in state.
3. **Call `/quizzes/generate-text`** with the extracted text instead of `/quizzes/generate` when text is available.
4. **Fallback**: if extraction fails or the file is unsupported, send the original file to the backend (old behaviour).

This repo’s frontend (`ChatPage.tsx` and the in‑editor `AddQuestionModal.tsx`) now perform client‑side extraction using dynamic imports of `pdfjs-dist`, `mammoth`, and `tesseract.js`. The backend still supports file uploads for compatibility but no longer needs to parse PDFs by default.

---

---

## 🚀 Setup (do this once)

### 1. Configure Google AI Studio (Generative Language API)
- Get your API key from [Google AI Studio](https://aistudio.google.com)
- Open `backend/appsettings.json` and set:

```json
"GoogleAi": {
  "BaseUrl": "https://generativelanguage.googleapis.com/v1beta",
  "ApiKey": "PASTE_YOUR_AI_STUDIO_KEY_HERE",
  "Model": "gemini-2.5-flash-lite"
}
```

### 2. Configure the database
Edit `backend/appsettings.json` — change the connection string to match your SQL Server:

**LocalDB (default on Windows):**
```json
"Default": "Server=(localdb)\\mssqllocaldb;Database=QuizPlatformDb;Trusted_Connection=True;"
```

**SQL Server Express:**
```json
"Default": "Server=localhost\\SQLEXPRESS;Database=QuizPlatformDb;Trusted_Connection=True;TrustServerCertificate=True;"
```

Also change `Jwt:Key` to any string that is 32+ characters long.

### 3. Install EF tools (once per machine)
```bash
dotnet tool install --global dotnet-ef
```

### 4. Run the backend
```bash
cd backend
dotnet restore
dotnet ef migrations add InitialCreate
dotnet ef database update
dotnet run --launch-profile http
```
Backend runs at: **http://localhost:5000**
Swagger UI at: **http://localhost:5000/swagger**

### 5. Run the frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend runs at: **http://localhost:5173**

---

## 📄 Txt file format for best results

Your text files should have questions formatted like:

```
1. What is the capital of France?
A) London
B) Paris
C) Berlin
D) Rome
Answer: B) Paris

2. What is 2 + 2?
A) 3
B) 4
C) 5
D) 6
Answer: B) 4
```

---

## 🔧 Troubleshooting

| Error | Fix |
|-------|-----|
| Port keeps changing | Use `dotnet run --launch-profile http` |
| 500 on dashboard | Fixed — JWT claim now uses ClaimTypes.NameIdentifier |
| "No valid questions" | Check `C:\Users\<you>\AppData\Local\Temp\quiz_debug.txt` for what llama3 returned |
| AI timeout | Google AI call took too long — retry in 30s |
| Connection refused on /api | Backend not running or wrong port in vite.config.ts |
