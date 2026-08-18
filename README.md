# 🍏 Apple Notes — Local Ollama Second Brain

A privacy-first, local-first note-taking app modeled after macOS Apple Notes — with a local Ollama-powered RAG engine, Zettelkasten-style wikilinks, and an interactive knowledge graph built in.

Your notes never leave your machine. No cloud, no API keys, no subscriptions.

---

## ✨ Features

- **🧠 Local AI, zero cloud** — runs entirely on Ollama with `second-brain:latest`, `qwen2.5-coder:7b`, `llama3.1:8b`, or any model you have installed.
- **⚡ Hybrid RAG search** — BM25 keyword matching + dense vector similarity, held in memory for instant retrieval with no model-swap delay.
- **🌐 Two chat modes**
  - **Vault Notes (RAG)** — answers grounded in your notes, with citations back to the exact source paragraphs.
  - **General AI** — a plain assistant with no notes retrieval, for coding help, math, or general questions.
- **🕸️ Interactive knowledge graph** — a force-directed D3/Cytoscape view of how your notes connect.
- **🔗 Zettelkasten wikilinks** — type `[[Note Name]]` for autocomplete, with live backlinks and unlinked-mention detection.
- **📐 Math rendering** — inline `$x^2$` and block `$$\frac{a}{b}$$` LaTeX via KaTeX.
- **🌐 Web ingestion** — pull in a URL or doc page and it's scraped, cleaned, and converted to markdown automatically.
- **🎨 macOS-style UI** — dark and light modes following Apple's Human Interface Guidelines, with a glassmorphism finish.

---

## 🚀 Quick Start

### Prerequisites
- [Node.js](https://nodejs.org/) v18+
- [Ollama](https://ollama.com/) installed and running

Pull at least one model before you start:
```bash
ollama pull llama3.1:8b
ollama pull nomic-embed-text
```

### Setup
```bash
git clone https://github.com/charan722/-Apple-Notes-second-brain-with-local-Ollama-RAG-Zettelkasten-Math-.git
cd -Apple-Notes-second-brain-with-local-Ollama-RAG-Zettelkasten-Math-
npm install
npm run dev
```

Open **http://localhost:5173** — that's it.

---

## 🛠️ Tech Stack

| Layer | Tools |
|---|---|
| Frontend | React 18, Vite, Lucide Icons |
| Markdown & Math | Marked, KaTeX, Highlight.js |
| Graph & Visualization | Cytoscape.js, D3.js |
| Storage | IndexedDB (local-first, no server) |
| AI | Ollama REST API — `/api/generate`, `/api/embed`, `/api/tags` |

---

## 📄 License

MIT — free for personal and commercial use.
