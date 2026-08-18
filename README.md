# 🍏 Apple Notes — Local Ollama Second Brain & RAG Engine

A privacy-first, local-first note-taking and knowledge management system modeled after macOS Apple Notes, supercharged with local Ollama LLMs, in-memory BM25 + Vector hybrid RAG, 2D interactive Knowledge Graph, and Zettelkasten wikilinks.

---

## ✨ Features

- 🧠 **Local Ollama Integration**: Runs 100% locally with `second-brain:latest`, `qwen2.5-coder:7b`, `llama3.1:8b`, and any Ollama model.
- ⚡ **Zero-Latency In-Memory Hybrid RAG**: BM25 keyword matching + dense vector similarity with zero model-swapping delay.
- 🌐 **Dual Intelligence Modes**:
  - **Vault Notes (RAG)**: Retrieves facts directly from your notes, citing exact paragraphs and timestamps.
  - **General AI (No Notes)**: Direct general-purpose AI chat with zero notes retrieval for coding, math, and general knowledge.
- 🕸️ **2D Interactive Knowledge Graph**: D3 & Cytoscape force-directed graph to visualize note clusters and backlinks.
- 🔗 **Bi-Directional Zettelkasten Wikilinks**: Autocomplete `[[Note Name]]` popup with live backlink explorer and unlinked mention detection.
- 📐 **LaTeX & KaTeX Math Rendering**: Full inline `$x^2$` and block `$$\frac{a}{b}$$` formula rendering.
- 🌐 **Web Ingestion Engine**: Scrapes and converts documentation or web articles into clean, sanitized markdown.
- 🎨 **macOS Sequoia Dark / Light Modes**: Apple Human Interface Guidelines aesthetic with glassmorphism and gold accent tokens.

---

## 🚀 Quick Start

### 1. Prerequisites
- **Node.js** (v18+)
- **Ollama** installed and running locally:
  ```bash
  ollama run llama3.1:8b
  ```

### 2. Installation
```bash
git clone <your-repo-url>
cd <repo-folder>
npm install
```

### 3. Run Locally
```bash
npm run dev
```
Open `http://localhost:5173/` in your browser.

---

## 🛠️ Tech Stack
- **Frontend**: React 18, Vite, Lucide Icons
- **Markdown & Math**: Marked, KaTeX, Highlight.js
- **Graph & Visualization**: Cytoscape.js, D3.js
- **Storage & Vector Index**: IndexedDB (Local-first persistence)
- **Local AI**: Ollama REST API (`/api/generate`, `/api/embed`, `/api/tags`)

---

## 📄 License
MIT License. Free for personal and commercial use.
