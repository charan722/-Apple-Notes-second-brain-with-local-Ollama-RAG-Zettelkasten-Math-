// storageService.js - Local persistence for Notes, Folders, and Vector Embeddings Store

const DB_NAME = 'AppleNotesOllamaRAG_DB';
const DB_VERSION = 1;
const STORE_NOTES = 'notes';
const STORE_VECTORS = 'vectors';
const STORE_FOLDERS = 'folders';

// Initial Sample Folders (Second Brain Vault Architecture)
export const DEFAULT_FOLDERS = [
  { id: 'all', name: 'All Notes', icon: 'Folder', system: true },
  { id: '00-inbox', name: '00-Inbox', icon: 'Inbox', system: false },
  { id: '10-work', name: '10-Work', icon: 'Briefcase', system: false },
  { id: '20-personal', name: '20-Personal', icon: 'User', system: false },
  { id: '30-knowledge', name: '30-Knowledge', icon: 'BookOpen', system: false },
  { id: '40-journal', name: '40-Journal', icon: 'Calendar', system: false },
  { id: '90-archive', name: '90-Archive', icon: 'Archive', system: false },
  { id: 'quick', name: 'Quick Notes', icon: 'Zap', system: true }
];

// Initial Rich Sample Notes
export const INITIAL_SAMPLE_NOTES = [
  {
    id: 'note_upcoming',
    title: 'Upcoming.md',
    folderId: 'all',
    tags: ['Tracker', 'Deadlines', 'SecondBrain', 'Upcoming'],
    isPinned: true,
    isDeleted: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    content: `# Upcoming Deadlines & Tracker

## 2026-08
- [ ] Prepare for NQT TCS Exam [[NQT TCS]] 📅 2026-08-26
- [ ] Complete Q3 Vector Embeddings Prototype [[Local Vector Embeddings & RAG Architecture]] 📅 2026-08-30

## 2026-09
- [ ] Review Microservices latency metrics [[Microservices Architecture & Scaling Strategies]] 📅 2026-09-15`
  },
  {
    id: 'note_1',
    title: 'Microservices Architecture & Scaling Strategies',
    folderId: '10-work',
    tags: ['Architecture', 'Kubernetes', 'Backend', 'Scaling'],
    isPinned: true,
    isDeleted: false,
    createdAt: new Date(Date.now() - 3600000 * 48).toISOString(),
    updatedAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    content: `# Microservices Architecture & Scaling Strategies

## 1. Core Bottlenecks Identified
During peak Q2 traffic, our order checkout service encountered high p99 latencies (over 1.8 seconds). Root causes:
- Synchronous HTTP call chains between Order Service, Inventory, and Payment Gateway.
- Database connection pool exhaustion on the primary PostgreSQL cluster.

## 2. Implemented Solutions
- **Event-Driven Asynchronous Messaging:** Switched order placement events to Apache Kafka topics with partition keys based on \`customer_id\`.
- **Read Replicas & Connection Pooling:** Added PgBouncer in transaction pooling mode, capped max client connections to 250, and routed read-only queries to 2 read replicas.
- **Circuit Breakers & Retries:** Integrated Envoy proxy sidecars with exponential backoff and 3 retries max.

## 3. Key Metrics & Outcomes
- Checkout p99 latency dropped from 1.8s to **142ms**.
- System throughput sustained **12,000 RPS** without packet loss during stress tests.`
  },
  {
    id: 'note_2',
    title: 'Q3 Product & Engineering Roadmap',
    folderId: 'product',
    tags: ['Product', 'Q3', 'Goals', 'Roadmap'],
    isPinned: true,
    isDeleted: false,
    createdAt: new Date(Date.now() - 3600000 * 72).toISOString(),
    updatedAt: new Date(Date.now() - 3600000 * 12).toISOString(),
    content: `# Q3 Product & Engineering Roadmap

## High-Level OKRs
- **Objective 1:** Deliver Private On-Device AI features to enhance user productivity.
  - KR 1: Integrate local Ollama LLM inference with sub-100ms first-token latency.
  - KR 2: Enable offline vector semantic search across 10,000+ notes using \`nomic-embed-text\`.
- **Objective 2:** Modernize macOS design language.
  - KR 1: Adopt glassmorphism UI components with dynamic light/dark theme switching.
  - KR 2: 99% user satisfaction on note navigation speed.

## Team Deliverables
- [x] Vector chunking engine prototype with Cosine Similarity math.
- [ ] End-to-end RAG chat interface with real-time token streaming.
- [ ] Markdown editor with real-time auto-formatting and checklist support.`
  },
  {
    id: 'note_3',
    title: 'Local Vector Embeddings & RAG Architecture',
    folderId: 'research',
    tags: ['AI', 'RAG', 'Ollama', 'Vectors', 'Embeddings'],
    isPinned: false,
    isDeleted: false,
    createdAt: new Date(Date.now() - 3600000 * 24).toISOString(),
    updatedAt: new Date(Date.now() - 3600000 * 4).toISOString(),
    content: `# Local Vector Embeddings & RAG Architecture

## Architectural Workflow
1. **Semantic Text Chunking:**
   - Notes are partitioned into logical paragraphs and sentences (300-500 chars).
   - Each chunk retains metadata: \`noteId\`, \`noteTitle\`, \`chunkHash\`, and \`folderId\`.
2. **Embedding Generation via Ollama:**
   - Text chunks are dispatched to \`POST /api/embed\` using the \`nomic-embed-text\` model.
   - Generates 768-dimensional normalized floating-point vectors.
3. **Local Vector Storage:**
   - Embeddings and chunks are cached locally in browser IndexedDB.
   - Keystroke hashing prevents duplicate API calls for unchanged note chunks.
4. **Retrieval & Augmentation:**
   - User query is converted to a vector embedding.
   - Cosine Similarity scan computes proximity across all stored vectors.
   - Top-K most relevant chunks are injected as structured context into \`qwen2.5-coder\` or \`llama3.1\`.`
  },
  {
    id: 'note_4',
    title: 'Weekly Engineering Standup & Action Items',
    folderId: 'engineering',
    tags: ['Standup', 'Meetings', 'Tasks', 'ActionItems'],
    isPinned: false,
    isDeleted: false,
    createdAt: new Date(Date.now() - 3600000 * 18).toISOString(),
    updatedAt: new Date(Date.now() - 3600000 * 6).toISOString(),
    content: `# Weekly Engineering Standup & Action Items

## Highlights & Blockers
- **Alice:** Completed Redis caching layer for user session tokens. Blocked on staging environment DNS update.
- **Bob:** Fixed memory leak in vector store indexing loop. Tested with 500 notes in IndexedDB.
- **Charlie:** Designed new Apple Intelligence assistant drawer layout with source citation inspection cards.

## Immediate Action Items:
- [x] Configure Vite proxy for local Ollama endpoints (/api/embed and /api/generate).
- [ ] Implement Top-K slider control (1 to 8 chunks) in AI settings drawer.
- [ ] Add one-click "Summarize Note" and "Extract Action Items" prompt presets.`
  },
  {
    id: 'note_5',
    title: 'Design Guidelines: Apple Notes Aesthetic',
    folderId: 'personal',
    tags: ['Design', 'UI', 'Apple', 'Aesthetics'],
    isPinned: false,
    isDeleted: false,
    createdAt: new Date(Date.now() - 3600000 * 96).toISOString(),
    updatedAt: new Date(Date.now() - 3600000 * 20).toISOString(),
    content: `# Design Guidelines: Apple Notes Aesthetic

## Visual Principles
- **Warm Amber Accent:** Use Apple Notes signature yellow (#eab308 / #f59e0b) for active states, badges, and primary action buttons.
- **Subtle Depth:** Frosted glass panels with 16px blur and ultra-thin 1px border lines (rgba(255,255,255,0.08) in dark mode).
- **Typography:** Inter or Apple SF Pro with clear visual hierarchy, generous line heights (1.6-1.7), and crisp heading weights.
- **Micro-Interactions:** 150ms-250ms smooth transitions on card selection, search focus, and AI drawer expansion.`
  }
];

// Open IndexedDB database
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NOTES)) {
        db.createObjectStore(STORE_NOTES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_VECTORS)) {
        db.createObjectStore(STORE_VECTORS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
        db.createObjectStore(STORE_FOLDERS, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Load all notes
export async function loadNotesFromStorage() {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NOTES, 'readonly');
      const store = tx.objectStore(STORE_NOTES);
      const req = store.getAll();
      req.onsuccess = () => {
        const notes = req.result;
        if (!notes || notes.length === 0) {
          // Initialize with default sample notes
          saveNotesToStorage(INITIAL_SAMPLE_NOTES);
          resolve(INITIAL_SAMPLE_NOTES);
        } else {
          resolve(notes);
        }
      };
      req.onerror = () => resolve(INITIAL_SAMPLE_NOTES);
    });
  } catch (e) {
    console.warn('IndexedDB unavailable, falling back to LocalStorage:', e);
    const local = localStorage.getItem('apple_notes_data');
    if (local) {
      try { return JSON.parse(local); } catch (_) {}
    }
    return INITIAL_SAMPLE_NOTES;
  }
}

// Save all notes
export async function saveNotesToStorage(notes) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NOTES, 'readwrite');
    const store = tx.objectStore(STORE_NOTES);
    store.clear();
    for (const note of notes) {
      store.put(note);
    }
  } catch (e) {
    console.warn('Failed to save to IndexedDB:', e);
  }
  localStorage.setItem('apple_notes_data', JSON.stringify(notes));
}

// Load vector embeddings store
export async function loadVectorsFromStorage() {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_VECTORS, 'readonly');
      const store = tx.objectStore(STORE_VECTORS);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  } catch (e) {
    return [];
  }
}

// Save vector embeddings store
export async function saveVectorsToStorage(vectors) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_VECTORS, 'readwrite');
    const store = tx.objectStore(STORE_VECTORS);
    store.clear();
    for (const v of vectors) {
      store.put(v);
    }
  } catch (e) {
    console.warn('Failed to save vectors to IndexedDB:', e);
  }
}

// Load Folders
export async function loadFoldersFromStorage() {
  const local = localStorage.getItem('apple_notes_folders');
  if (local) {
    try { return JSON.parse(local); } catch (_) {}
  }
  return DEFAULT_FOLDERS;
}

// Save Folders
export function saveFoldersToStorage(folders) {
  localStorage.setItem('apple_notes_folders', JSON.stringify(folders));
}
