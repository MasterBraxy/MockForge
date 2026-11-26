# MockForge — JEE CBT Simulator

A complete, locally-runnable JEE Main & JEE Advanced Computer-Based Test (CBT) web application.

## Features

- **100% Local PDF Rendering** — `pdfjs-dist` runs entirely in the browser. Zero server, zero CDN, zero CORS failures.
- **Zero LaTeX Rendering Issues** — Every question is a crisp high-DPI image (rendered at 2.5× scale). No OCR, no formula breakage.
- **Single Gemini API Call** — Only the instruction pages are analyzed by AI (for marking scheme). Questions are never sent to the API.
- **Full Marking Engine** — Single Correct, Multi-Correct (JEE Advanced partial marking), Numerical (exact, range, multi-value, decimal tolerance), Matching List.
- **IndexedDB Storage** — Question images stored as compressed WebP blobs. Never hits localStorage quota.
- **Refresh-Resilient** — Timer, responses, palette state all auto-saved to IndexedDB every 5 seconds.

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Set Gemini API Key & Model

**Option A: Environment Variable (`.env`)**

Create a `.env` file in the project root:
```
VITE_GEMINI_API_KEY=AIzaSy...your_key_here
```

**Option B: In-App UI**

After launching, click ⚙ Settings or use the Upload screen to enter your API key and customize the model name (defaults to `gemini-3.8-flash`). It is saved in IndexedDB.

> The Gemini API key is optional — without it, the app will auto-detect a default marking scheme (editable before the exam). The key is only used for one call: analyzing the instruction pages. Default model is `gemini-3.8-flash`.

### 3. Run Development Server

```bash
npm run dev
```

Then open [http://localhost:5173](http://localhost:5173).

### 4. Run Tests

```bash
npm test
```

For UI:
```bash
npm run test:ui
```

### 5. Build for Production

```bash
npm run build
```

---

## Architecture

```
src/
├── types/index.ts            # All shared TypeScript types
├── context/AppContext.tsx    # Global state (useReducer + IndexedDB auto-save)
├── services/
│   ├── pdfSlicer.ts          # 🧠 Core PDF → Question Image Engine (pdfjs-dist)
│   ├── geminiService.ts      # 🤖 Gemini API (1 call per paper, 1 optional for answer key)
│   └── dbService.ts          # 💾 IndexedDB CRUD via `idb`
├── utils/
│   └── markingEngine.ts      # ⚖️ Zero-error marking engine (pure TS, no side effects)
├── views/
│   ├── HomeView.tsx           # Paper library
│   ├── UploadView.tsx         # PDF upload + API key
│   ├── ProcessingView.tsx     # Progress screen
│   ├── PreTestReview.tsx      # 3-tab review: Scheme | Crops | AnswerKey
│   ├── ExamView.tsx           # Full JEE CBT interface
│   ├── AnswerKeyInputView.tsx # Post-submit key entry
│   └── ResultsView.tsx        # Scorecard + per-question review
└── test/
    ├── setup.ts
    └── markingEngine.test.ts  # 30+ unit tests
```

## Marking Engine

### JEE Advanced Multi-Correct Partial Marking

| Correct options | Selected | Marks |
|----------------|----------|-------|
| Any | Any wrong included | −2 |
| 4 | 4 | +4 |
| 4 | 3 | +3 |
| ≥3 | 2 | +2 |
| ≥2 | 1 | +1 |
| 3 | 3 | +4 |
| 2 | 2 | +4 |

### Numerical Answer Formats Supported

- Exact: `60`, `60.0`, `+60`, `-4.25`
- Range: `1.72-1.75`, `1.72 to 1.75`
- Multi-value: `2 OR 4`, `2,4`
- 2-decimal tolerance (round + truncate)

## Supported PDF Formats

- NTA JEE Main / Advanced official papers
- Allen Career Institute
- PW (PhysicsWallah)
- Resonance
- FIITJEE
- Motion, Vibrant, Aakash (single or two-column)

## Notes

- **Scanned PDFs** (no text layer): The app detects these and can use Gemini Vision for bounding-box detection, or offer a manual drag-to-crop mode.
- **Question images** are stored in IndexedDB as WebP blobs (quality 0.92). 50+ questions typically use 5–15 MB total.
- The PDF worker is bundled locally (no CDN) via `pdfjs-dist/build/pdf.worker.min.mjs`.
