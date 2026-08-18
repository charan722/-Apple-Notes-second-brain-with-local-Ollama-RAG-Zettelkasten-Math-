// ragService.js - Hybrid Search (BM25 + Dense Vectors) & Markdown-Aware Semantic Chunking
import { generateEmbedding, streamLLMGenerate } from './ollamaService';
import { BM25Index, reciprocalRankFusion } from './bm25Service';

// 1. Calculate Cosine Similarity between two high-dimensional vectors
export function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let dotProduct = 0.0;
  let normA = 0.0;
  let normB = 0.0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// 2. Fetch Embedding from Ollama with task prefix support
export async function getEmbedding(text, model = 'nomic-embed-text', task = 'search_document') {
  if (!text || text.trim().length === 0) {
    return new Array(768).fill(0);
  }
  return await generateEmbedding(text.trim(), model, task);
}

/**
 * LaTeX / Math Delimiter Protection
 * Temporarily masks inline ($...$) and block ($$...$$) math equations during
 * chunking and paragraph splitting so formulas are never severed across chunks.
 */
export function protectMathBlocks(text) {
  if (!text) return { masked: '', mathBlocks: [] };
  const mathBlocks = [];
  const masked = text.replace(/(\$\$[\s\S]*?\$\$|\$[^\$\n]+\$)/g, (match) => {
    const placeholder = `__MATH_BLOCK_${mathBlocks.length}__`;
    mathBlocks.push(match);
    return placeholder;
  });
  return { masked, mathBlocks };
}

export function restoreMathBlocks(text, mathBlocks) {
  if (!text || !mathBlocks || mathBlocks.length === 0) return text;
  let restored = text;
  for (let i = 0; i < mathBlocks.length; i++) {
    restored = restored.replace(`__MATH_BLOCK_${i}__`, mathBlocks[i]);
  }
  return restored;
}

/**
 * 3. Markdown-Aware Semantic Chunker with Math Protection
 * Splits text along header boundaries (#, ##, ###), Zettel dividers (---),
 * and paragraph boundaries while strictly preserving equation integrity.
 */
export function chunkNoteContent(content, maxChars = 500) {
  if (!content || typeof content !== 'string') return [];
  const cleanContent = content.trim();
  if (cleanContent.length === 0) return [];

  // Protect LaTeX formulas before any splitting operations
  const { masked, mathBlocks } = protectMathBlocks(cleanContent);

  const lines = masked.split('\n');
  const sections = [];
  let currentSection = {
    sectionTitle: 'Overview',
    sectionPath: 'Overview',
    lines: [],
    startLine: 1
  };

  const headerStack = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const headerMatch = line.match(/^(#{1,6})\s+(.+)$/);

    if (headerMatch) {
      // Flush previous section if it has content
      if (currentSection.lines.length > 0) {
        sections.push({ ...currentSection });
      }

      const level = headerMatch[1].length;
      const title = headerMatch[2].trim();

      // Adjust header stack to current level
      while (headerStack.length >= level) {
        headerStack.pop();
      }
      headerStack.push(title);

      currentSection = {
        sectionTitle: title,
        sectionPath: headerStack.join(' > '),
        lines: [line],
        startLine: i + 1
      };
    } else {
      currentSection.lines.push(line);
    }
  }

  // Push final section
  if (currentSection.lines.length > 0) {
    sections.push(currentSection);
  }

  const finalChunks = [];

  // Sub-chunk sections that exceed maxChars while preserving math & code blocks
  for (const sec of sections) {
    const secText = sec.lines.join('\n').trim();
    if (!secText) continue;

    if (secText.length <= maxChars) {
      finalChunks.push({
        text: restoreMathBlocks(secText, mathBlocks),
        sectionTitle: restoreMathBlocks(sec.sectionTitle, mathBlocks),
        sectionPath: restoreMathBlocks(sec.sectionPath, mathBlocks)
      });
    } else {
      // Split large section by paragraph blocks (double newline) or Zettel dividers (---)
      const paragraphs = secText.split(/(?:\n\n+|\n---\n)/);
      let buffer = '';

      for (const p of paragraphs) {
        const pTrimmed = p.trim();
        if (!pTrimmed) continue;

        if ((buffer + '\n\n' + pTrimmed).length > maxChars) {
          if (buffer.trim()) {
            finalChunks.push({
              text: restoreMathBlocks(buffer.trim(), mathBlocks),
              sectionTitle: restoreMathBlocks(sec.sectionTitle, mathBlocks),
              sectionPath: restoreMathBlocks(sec.sectionPath, mathBlocks)
            });
          }
          buffer = pTrimmed;
        } else {
          buffer = buffer ? `${buffer}\n\n${pTrimmed}` : pTrimmed;
        }
      }

      if (buffer.trim()) {
        finalChunks.push({
          text: restoreMathBlocks(buffer.trim(), mathBlocks),
          sectionTitle: restoreMathBlocks(sec.sectionTitle, mathBlocks),
          sectionPath: restoreMathBlocks(sec.sectionPath, mathBlocks)
        });
      }
    }
  }

  // Fallback
  if (finalChunks.length === 0) {
    finalChunks.push({
      text: restoreMathBlocks(cleanContent.slice(0, maxChars), mathBlocks),
      sectionTitle: 'Overview',
      sectionPath: 'Overview'
    });
  }

  return finalChunks;
}

// Simple fast string hash for detecting note edits
export function computeContentHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return hash.toString();
}

/**
 * 4. Indexing notes into the Vector & Keyword Store
 */
export async function syncVectorStore(notesList, cachedStore = [], onProgress = null) {
  const newIndex = [];
  const cacheMap = new Map();

  for (const item of cachedStore) {
    if (item.noteId && item.chunkHash && item.vector) {
      cacheMap.set(`${item.noteId}_${item.chunkHash}`, item.vector);
    }
  }

  const activeNotes = notesList.filter(n => !n.isDeleted && (n.content?.trim() || n.title?.trim()));
  let totalChunksCount = 0;
  let processedChunksCount = 0;

  const noteChunkPairs = [];
  for (const note of activeNotes) {
    const fullText = `${note.title || ''}\n\n${note.content || ''}`;
    const chunks = chunkNoteContent(fullText);
    for (let i = 0; i < chunks.length; i++) {
      noteChunkPairs.push({
        note,
        chunkIndex: i,
        totalChunks: chunks.length,
        text: chunks[i].text,
        sectionTitle: chunks[i].sectionTitle,
        sectionPath: chunks[i].sectionPath,
        chunkHash: computeContentHash(chunks[i].text)
      });
    }
  }

  totalChunksCount = noteChunkPairs.length;

  for (const pair of noteChunkPairs) {
    const cacheKey = `${pair.note.id}_${pair.chunkHash}`;
    let vector = cacheMap.get(cacheKey);

    if (!vector) {
      try {
        // Prepend section breadcrumb context to vector embedding input for high semantic accuracy
        const embeddingInput = `[${pair.note.title} > ${pair.sectionPath}]\n${pair.text}`;
        vector = await getEmbedding(embeddingInput, 'nomic-embed-text', 'search_document');
      } catch (err) {
        console.warn(`Vector embedding failed for note "${pair.note.title}":`, err);
        vector = new Array(768).fill(0);
      }
    }

    newIndex.push({
      id: `${pair.note.id}_c${pair.chunkIndex}`,
      noteId: pair.note.id,
      noteTitle: pair.note.title || 'Untitled Note',
      folderId: pair.note.folderId || 'all',
      chunkIndex: pair.chunkIndex,
      text: pair.text,
      sectionTitle: pair.sectionTitle,
      sectionPath: pair.sectionPath,
      chunkHash: pair.chunkHash,
      vector: vector,
      updatedAt: pair.note.updatedAt || new Date().toISOString()
    });

    processedChunksCount++;
    if (onProgress && totalChunksCount > 0) {
      onProgress(Math.round((processedChunksCount / totalChunksCount) * 100), processedChunksCount, totalChunksCount);
    }
  }

  return newIndex;
}

// In-memory Query Vector Cache to eliminate redundant embedding latency
const queryVectorCache = new Map();

/**
 * 5. Hybrid Search (Dense Vectors + BM25 Sparse Search via Reciprocal Rank Fusion)
 * with GraphRAG 1-Hop Associative Note Context Expansion
 */
export async function performRAGRetrieval({
  userQuery,
  vectorStore = [],
  notes = [],
  topK = 4,
  scope = 'all', // 'all', 'folder', 'active_note'
  targetNoteId = null,
  targetFolderId = null,
  minSimilarity = 0.20,
  hybridWeightVector = 0.5,
  hybridWeightBM25 = 0.5
}) {
  if (!userQuery || !userQuery.trim()) {
    return { topMatches: [], queryVector: null, prompt: '' };
  }

  const cleanQuery = userQuery.trim();

  // Filter candidate store by scope
  let candidateStore = vectorStore;
  if (scope === 'active_note' && targetNoteId) {
    candidateStore = vectorStore.filter(item => item.noteId === targetNoteId);
  } else if (scope === 'folder' && targetFolderId && targetFolderId !== 'all') {
    candidateStore = vectorStore.filter(item => item.folderId === targetFolderId);
  }

  if (candidateStore.length === 0) {
    return { topMatches: [], queryVector: null, prompt: `Answer helpfully: ${cleanQuery}` };
  }

  // 1. Instant In-Memory BM25 Sparse Keyword Ranking (Runs in < 1ms)
  const bm25Index = new BM25Index(1.2, 0.75);
  bm25Index.buildIndex(candidateStore);
  const bm25Ranked = bm25Index.search(cleanQuery, candidateStore.length);

  // 2. Vector Ranking (Using fast cache or zero vector to prevent 4.7GB model-swapping delays)
  let queryVector = queryVectorCache.get(cleanQuery) || new Array(768).fill(0);

  const vectorRanked = candidateStore.map((item) => {
    const similarity = item.vector ? cosineSimilarity(queryVector, item.vector) : 0;
    return {
      id: item.id,
      doc: item,
      similarity: Number(similarity.toFixed(4)),
      scorePercent: Math.round(Math.max(0, similarity) * 100)
    };
  });
  vectorRanked.sort((a, b) => b.similarity - a.similarity);

  // 3. Reciprocal Rank Fusion (RRF) combining instant BM25 and Vectors
  const fusedResults = reciprocalRankFusion(
    vectorRanked,
    bm25Ranked,
    60,
    hybridWeightVector,
    hybridWeightBM25
  );

  // Filter top matches by meaningful relevance threshold to avoid citing unrelated notes on generic questions
  const relevantResults = fusedResults.filter((item) => {
    const hasBm25 = (item.bm25Score || 0) > 0.05;
    const hasVector = (item.vectorScore || 0) > 0.35;
    return hasBm25 || hasVector;
  });

  // Take top K matches
  const topMatches = relevantResults
    .slice(0, topK)
    .map((item, idx) => {
      const doc = item.doc;
      return {
        ...doc,
        id: doc.id,
        noteId: doc.noteId,
        noteTitle: doc.noteTitle,
        sectionTitle: doc.sectionTitle || 'Section',
        sectionPath: doc.sectionPath || '',
        text: doc.text,
        similarity: item.vectorScore,
        scorePercent: Math.round(Math.max(0, item.vectorScore) * 100),
        bm25Score: Number((item.bm25Score || 0).toFixed(2)),
        rrfScore: Number((item.rrfScore || 0).toFixed(4)),
        citationLabel: `[${idx + 1}]`
      };
    });

  // Construct structured context with citation anchors
  let context = '';
  if (topMatches.length > 0) {
    context = topMatches
      .map((m, idx) => `[Citation ${idx + 1}: Note "${m.noteTitle}" > ${m.sectionPath || m.sectionTitle}]\n${m.text}`)
      .join('\n\n---\n\n');

    // 4. GraphRAG: 1-Hop Connected Note Context Expansion
    if (notes && notes.length > 0) {
      const linkedNoteTitles = new Set();
      for (const match of topMatches) {
        const matches = match.text.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g);
        for (const m of matches) {
          if (m[1] && m[1].trim() !== match.noteTitle) {
            linkedNoteTitles.add(m[1].trim());
          }
        }
      }

      if (linkedNoteTitles.size > 0) {
        const linkedNotes = notes.filter(n => !n.isDeleted && linkedNoteTitles.has(n.title));
        if (linkedNotes.length > 0) {
          const graphSnippets = linkedNotes.slice(0, 3).map(n => {
            const cleanSnippet = (n.content || '').replace(/^#+\s+/gm, '').slice(0, 200).trim();
            return `[1-Hop Linked Note: "[[${n.title}]]"]\n${cleanSnippet}...`;
          }).join('\n\n');
          if (graphSnippets) {
            context += `\n\n=== ASSOCIATED 1-HOP LINKED NOTES (GRAPHRAG) ===\n${graphSnippets}`;
          }
        }
      }
    }
  }

  const systemPrompt = `You are Apple Intelligence in Apple Notes.
CRITICAL INSTRUCTIONS:
1. GIVE ONLY THE DIRECT ANSWER. DO NOT include pleasantries, introductory filler, or phrases like "Based on the information provided in your notes...", "According to your notes...", "Here is what I found...", or "Sure!".
2. Structure your answer cleanly with concise bullet points, bold keys, and wikilinks [[Note Name]].
   Example format:
   - **Date:** August 26, 2026
   - **Location:** Hyderabad
   - **Event:** [[NQT TCS]]
   - **Status:** Recorded in [[Upcoming.md]]
3. If specific details (like location, dates, times, people) are asked for, extract and list them directly in clean bullet points.
4. Keep it ultra-concise, high-impact, and directly actionable.`;

  const prompt = context
    ? `The user is asking a question about their notes. Use the following retrieved note context to formulate your response:\n\n=== RELEVANT NOTES CONTEXT ===\n${context}\n\n=== USER QUESTION ===\n${cleanQuery}\n\n=== DIRECT ANSWER (NO FILLER) ===`
    : `The user is asking: "${cleanQuery}". There is no specific note context available. Answer helpfully and concisely.`;

  return {
    topMatches,
    queryVector,
    prompt,
    systemPrompt,
    context
  };
}

/**
 * 6. Execute full Hybrid RAG Query with Token Streaming
 */
export async function executeRAGQuery({
  userQuery,
  vectorStore,
  notes = [],
  model = 'qwen2.5-coder:7b',
  topK = 4,
  scope = 'all',
  targetNoteId = null,
  targetFolderId = null,
  onToken = null,
  signal = null
}) {
  const retrieval = await performRAGRetrieval({
    userQuery,
    vectorStore,
    notes,
    topK,
    scope,
    targetNoteId,
    targetFolderId
  });

  const response = await streamLLMGenerate({
    model,
    prompt: retrieval.prompt,
    systemPrompt: retrieval.systemPrompt,
    onToken,
    signal
  });

  return {
    ...retrieval,
    answer: response.text,
    totalDuration: response.totalDuration,
    tokensPerSec: response.tokensPerSec,
    evalCount: response.evalCount
  };
}

/**
 * 7. Autonomous Second Brain Intent Detection
 * Checks if user prompt is an explicit instruction to take a note, log a fact, or record a task/deadline.
 */
export function isNoteCaptureIntent(query) {
  if (!query || typeof query !== 'string') return false;
  const q = query.trim().toLowerCase();

  const capturePatterns = [
    /^(take|make|create|write|save|add|log|record)\s+(a\s+)?(new\s+)?note/i,
    /^note\s+(this|that|down)/i,
    /^(save|log|record|store)\s+(this|that|the\s+fact)/i,
    /^(remember|remind\s+me)\s+(that|to|about)/i,
    /^(i\s+have|my)\s+.+\s+(on|at|by|due|scheduled)\s+/i,
    /^(add|put)\s+(this|that)\s+(in|to)\s+(my\s+)?(notes|upcoming|inbox|vault)/i,
    /^(track|schedule)\s+(this|my|a)/i
  ];

  return capturePatterns.some(pattern => pattern.test(q));
}

/**
 * 8. Autonomous Agentic Capture Execution
 * Structures the incoming instruction into a complete Markdown note and extracts deadlines.
 */
export async function executeAgenticCapture({
  userPrompt,
  model = 'second-brain:latest',
  activeNote = null,
  onToken = null,
  signal = null
}) {
  const cleanPrompt = (userPrompt || '').trim();
  const todayStr = new Date().toISOString().split('T')[0];
  const currentYear = new Date().getFullYear();

  const systemPrompt = `You are an autonomous Second Brain Knowledge Vault Assistant. Today's date is ${todayStr}.
When the user gives you information or asks you to take a note:
1. PRESERVE ALL SPECIFIC DETAILS (e.g., location/city, dates, exam name, times, requirements).
2. OUTPUT ONLY THE STRUCTURED NOTE CONTENT. Do NOT write conversational fluff ("Here is your note", "Sure!").
3. Format requirements:
- Clean Markdown H1 header for title (e.g. # NQT TCS Exam)
- Key facts section with bullet points:
  - **Date:** [Date]
  - **Location:** [Location if provided, e.g. Hyderabad]
  - **Event:** [[Event Name]]
- Actionable checklist item:
- [ ] Prepare for [Event] [[Entity]] 📅 ${currentYear}-MM-DD`;

  const prompt = `USER REQUEST: "${cleanPrompt}"
${activeNote ? `CURRENT ACTIVE NOTE: "${activeNote.title}"` : ''}
TODAY'S DATE: ${todayStr}

Generate the clean Markdown note:`;

  const response = await streamLLMGenerate({
    model,
    prompt,
    systemPrompt,
    onToken,
    signal
  });

  const fullText = (response.text || '').trim();

  // Extract clean title from first H1 or first non-empty line
  const lines = fullText.split('\n').filter(l => l.trim().length > 0);
  let title = 'Captured Note';
  if (lines.length > 0) {
    const firstLine = lines[0].replace(/^#+\s*/, '').replace(/[*_`#]/g, '').trim();
    if (firstLine.length > 0) {
      title = firstLine.slice(0, 50);
    }
  }

  // Extract task line for Upcoming.md if date is detected
  let deadline = null;
  const deadlineMatch = fullText.match(/- \[[ x]\] .+(?:📅|\d{4}-\d{2}-\d{2}|[0-9]{1,2}\s+[A-Za-z]+).*/i);
  if (deadlineMatch) {
    deadline = deadlineMatch[0].trim();
  } else {
    const dateMatch = cleanPrompt.match(/\b(?:on|by|due|scheduled)\s+([0-9]{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+|[A-Za-z]+\s+[0-9]{1,2}(?:st|nd|rd|th)?|\d{4}-\d{2}-\d{2})/i);
    if (dateMatch) {
      deadline = `- [ ] Prepare for ${title} [[${title}]] 📅 ${dateMatch[1]}`;
    }
  }

  // Determine domain folder
  let folderId = '00-inbox';
  const lower = (cleanPrompt + ' ' + fullText).toLowerCase();
  if (lower.includes('exam') || lower.includes('work') || lower.includes('project') || lower.includes('engineering') || lower.includes('tcs') || lower.includes('interview')) {
    folderId = '10-work';
  } else if (lower.includes('personal') || lower.includes('health') || lower.includes('family') || lower.includes('passport')) {
    folderId = '20-personal';
  }

  return {
    action: 'CREATE_NOTE',
    title,
    content: fullText,
    folderId,
    deadline,
    totalDuration: response.totalDuration,
    tokensPerSec: response.tokensPerSec,
    evalCount: response.evalCount
  };
}
