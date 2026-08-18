// Ollama Service for Local LLM & Embedding Communication

const OLLAMA_BASE_URL = '/ollama';
const DIRECT_OLLAMA_URL = 'http://localhost:11434';

// Check connection to Ollama runtime
export async function checkOllamaHealth() {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    // Try proxy first
    let res;
    try {
      res = await fetch(`${OLLAMA_BASE_URL}/api/tags`, {
        signal: controller.signal
      });
    } catch (e) {
      res = await fetch(`${DIRECT_OLLAMA_URL}/api/tags`, {
        signal: controller.signal
      });
    }
    clearTimeout(timeoutId);

    if (!res.ok) {
      return { online: false, models: [], error: `HTTP ${res.status}` };
    }

    const data = await res.json();
    const models = data.models || [];
    return {
      online: true,
      models: models.map(m => m.name),
      rawModels: models
    };
  } catch (err) {
    return {
      online: false,
      models: [],
      error: err.name === 'AbortError' ? 'Connection timeout' : err.message
    };
  }
}

// Generate embedding for a single text or batch
export async function generateEmbedding(text, model = 'nomic-embed-text', task = 'search_document', signal = null) {
  let input = text;
  // Use task prefix for nomic-embed-text if applicable
  if (model.includes('nomic-embed-text') && task && typeof input === 'string') {
    input = input.startsWith(`${task}:`) ? input : `${task}: ${input}`;
  }

  const payload = { model, input, keep_alive: '30m' };
  
  let res;
  try {
    res = await fetch(`${OLLAMA_BASE_URL}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    });
  } catch (e) {
    res = await fetch(`${DIRECT_OLLAMA_URL}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    });
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Embedding failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  if (!data.embeddings || !data.embeddings[0]) {
    throw new Error('Invalid embedding response format from Ollama');
  }

  return data.embeddings[0];
}

// Stream LLM Generation token by token with detailed timing metrics
export async function streamLLMGenerate({
  model = 'qwen2.5-coder:7b',
  prompt,
  systemPrompt,
  onToken,
  signal
}) {
  const payload = {
    model,
    prompt,
    system: systemPrompt,
    stream: true,
    keep_alive: '60m', // Keep model resident in memory to prevent cold reload delay
    options: {
      temperature: 0.3,
      top_p: 0.9,
      num_ctx: 8192 // Ensure 8k context allocation for multi-note & math reasoning
    }
  };

  let res;
  try {
    res = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    });
  } catch (e) {
    res = await fetch(`${DIRECT_OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    });
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Generation failed (${res.status}): ${errText}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let accumulatedText = '';
  let firstTokenReceived = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunkStr = decoder.decode(value, { stream: true });
    const lines = chunkStr.split('\n').filter(line => line.trim() !== '');

    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        if (parsed.response) {
          accumulatedText += parsed.response;
          if (onToken) {
            onToken(parsed.response, accumulatedText, !firstTokenReceived);
          }
          firstTokenReceived = true;
        }
        if (parsed.done) {
          const totalSeconds = parsed.total_duration ? (parsed.total_duration / 1e9).toFixed(2) : null;
          const evalSeconds = parsed.eval_duration ? (parsed.eval_duration / 1e9) : null;
          const tokensPerSec = (parsed.eval_count && evalSeconds && evalSeconds > 0)
            ? (parsed.eval_count / evalSeconds).toFixed(1)
            : null;

          return {
            text: accumulatedText,
            totalDuration: totalSeconds,
            tokensPerSec,
            evalCount: parsed.eval_count
          };
        }
      } catch (err) {
        // Partial JSON chunk
      }
    }
  }

  return { text: accumulatedText };
}

/**
 * Fast low-latency inline Ghostwriter completion
 */
export async function generateGhostCompletion({
  prefixText,
  model = 'qwen2.5-coder:7b',
  maxTokens = 25,
  signal = null
}) {
  const prompt = `You are a real-time inline ghostwriter autocomplete engine. Continue the following text naturally and concisely. Provide ONLY the immediate next 5 to 20 words that complete the thought. Do NOT repeat previous text, do NOT explain, and do NOT use conversational remarks.

TEXT BEFORE CURSOR:
${prefixText.slice(-600)}

CONTINUATION:`;

  const payload = {
    model,
    prompt,
    stream: false,
    keep_alive: '30m',
    options: {
      temperature: 0.2,
      num_predict: maxTokens,
      stop: ['\n\n', 'TEXT BEFORE CURSOR:', 'CONTINUATION:']
    }
  };

  let res;
  try {
    res = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    });
  } catch (e) {
    res = await fetch(`${DIRECT_OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    });
  }

  if (!res.ok) return '';
  const data = await res.json();
  return (data.response || '').trimStart();
}

/**
 * Transform highlighted text based on action (polish, explain, table, flashcards, summarize)
 */
export async function transformSelectedText({
  action, // 'polish' | 'explain' | 'table' | 'flashcards' | 'summarize'
  selectedText,
  model = 'qwen2.5-coder:7b',
  onToken = null,
  signal = null
}) {
  let systemPrompt = 'You are an expert AI editor and writing assistant. Output cleanly in Markdown.';
  let prompt = '';

  switch (action) {
    case 'polish':
      prompt = `Improve the following text for clarity, conciseness, and professional tone while preserving its original meaning and formatting. Return ONLY the polished text without any meta-commentary:\n\n${selectedText}`;
      break;
    case 'explain':
      prompt = `Explain the key concepts, logic, or terminology in the following text simply and clearly with bullet points if applicable:\n\n${selectedText}`;
      break;
    case 'table':
      prompt = `Convert the following data, lists, or unstructured information into a clean, well-formatted Markdown table with appropriate headers:\n\n${selectedText}`;
      break;
    case 'flashcards':
      prompt = `Generate 3 to 5 high-yield Study Flashcards / Q&A pairs from the following text. Format each flashcard as:\n**Q:** [Question]\n**A:** [Concise Answer]\n\nText:\n${selectedText}`;
      break;
    case 'summarize':
      prompt = `Provide a concise, high-impact bulleted summary (2-4 bullets) of the following text:\n\n${selectedText}`;
      break;
    default:
      prompt = `Helpfully process the following text:\n\n${selectedText}`;
  }

  return await streamLLMGenerate({
    model,
    prompt,
    systemPrompt,
    onToken,
    signal
  });
}
