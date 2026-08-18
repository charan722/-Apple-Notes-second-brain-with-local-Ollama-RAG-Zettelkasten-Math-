import React, { useState, useRef, useEffect } from 'react';
import { marked } from 'marked';
import {
  Sparkles,
  X,
  Send,
  Square,
  Copy,
  PlusCircle,
  Check,
  Layers,
  FileText,
  ExternalLink,
  RefreshCw,
  Trash2,
  Sliders,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  SplitSquareHorizontal,
  Calendar,
  FilePlus,
  Brain,
  CheckCircle2
} from 'lucide-react';
import { executeRAGQuery, isNoteCaptureIntent, executeAgenticCapture } from '../services/ragService';
import { streamLLMGenerate } from '../services/ollamaService';

marked.setOptions({
  gfm: true,
  breaks: true
});

export default function AIAssistant({
  isOpen,
  viewMode = 'drawer', // 'drawer', 'split', 'fullscreen'
  onSetViewMode,
  onClose,
  notes,
  activeNote,
  activeFolderId,
  folders,
  vectorStore,
  ollamaModels = [],
  selectedModel,
  onSelectModel,
  onSelectNote,
  onInsertTextIntoNote,
  onCreateNoteFromAI,
  onAddToUpcoming
}) {
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'ai',
      text: 'Hello! I am your local Apple Intelligence assistant powered by Ollama. Ask me anything about your notes, request summaries, or search across your vector knowledge base.',
      sources: []
    }
  ]);
  const [inputQuery, setInputQuery] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationElapsed, setGenerationElapsed] = useState(0);
  const [scope, setScope] = useState('all'); // 'all', 'folder', 'active_note'
  const [topK, setTopK] = useState(4);
  const [copiedMsgId, setCopiedMsgId] = useState(null);
  const [expandedSourcesMsgId, setExpandedSourcesMsgId] = useState(null);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);

  const abortControllerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const timerIntervalRef = useRef(null);

  // Auto-scroll to bottom of messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating, generationElapsed]);

  if (!isOpen) return null;

  const isSplit = viewMode === 'split';
  const isFullscreen = viewMode === 'fullscreen';

  // Handle RAG query submission or Autonomous Note Taking
  const handleSendMessage = async (queryText = inputQuery) => {
    const cleanQuery = queryText.trim();
    if (!cleanQuery || isGenerating) return;

    setInputQuery('');
    const userMsgId = `user_${Date.now()}`;
    const aiMsgId = `ai_${Date.now()}`;
    const currentModel = selectedModel || 'second-brain:latest';
    const isCapture = isNoteCaptureIntent(cleanQuery);

    // Add user message to state
    setMessages((prev) => [
      ...prev,
      { id: userMsgId, sender: 'user', text: cleanQuery, timestamp: new Date() },
      { id: aiMsgId, sender: 'ai', text: '', sources: [], isStreaming: true, modelUsed: currentModel }
    ]);

    setIsGenerating(true);
    setGenerationElapsed(0);
    const startTime = performance.now();
    let firstTokenTime = null;

    // Active live timer during generation
    timerIntervalRef.current = setInterval(() => {
      setGenerationElapsed(Number(((performance.now() - startTime) / 1000).toFixed(1)));
    }, 100);

    abortControllerRef.current = new AbortController();

    try {
      let accumulatedText = '';

      if (isCapture) {
        // Autonomous Second Brain: Take/Create Note Action
        const captureResult = await executeAgenticCapture({
          userPrompt: cleanQuery,
          model: currentModel,
          activeNote,
          onToken: (token, fullText, isFirst) => {
            if (isFirst && !firstTokenTime) {
              firstTokenTime = performance.now();
            }
            accumulatedText = fullText;
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === aiMsgId
                  ? { ...msg, text: fullText, isStreaming: true }
                  : msg
              )
            );
          },
          signal: abortControllerRef.current.signal
        });

        // 1. Automatically create note in vault & select it
        onCreateNoteFromAI?.({
          title: captureResult.title,
          content: captureResult.content,
          folderId: captureResult.folderId
        });

        // 2. If deadline detected, automatically add to Upcoming.md
        if (captureResult.deadline) {
          onAddToUpcoming?.(captureResult.deadline);
        }

        const endTime = performance.now();
        const totalDurationSec = Number(((endTime - startTime) / 1000).toFixed(2));
        const ttftSec = firstTokenTime ? Number(((firstTokenTime - startTime) / 1000).toFixed(2)) : null;

        // Finalize message with Auto-Captured banner
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiMsgId
              ? {
                  ...msg,
                  text: captureResult.content || accumulatedText,
                  sources: [],
                  isStreaming: false,
                  autoCaptured: true,
                  capturedNoteTitle: captureResult.title,
                  capturedFolderId: captureResult.folderId,
                  capturedDeadline: captureResult.deadline,
                  timing: {
                    totalDuration: captureResult.totalDuration || totalDurationSec,
                    ttft: ttftSec,
                    tokensPerSec: captureResult.tokensPerSec || (captureResult.evalCount && totalDurationSec > 0 ? (captureResult.evalCount / totalDurationSec).toFixed(1) : null),
                    modelUsed: currentModel
                  }
                }
              : msg
          )
        );
      } else if (scope === 'general') {
        // Direct General Knowledge Query (Zero Notes Retrieval / Pure AI)
        const result = await streamLLMGenerate({
          model: currentModel,
          prompt: cleanQuery,
          systemPrompt: `You are Apple Intelligence, a helpful, precise, and concise AI assistant. 
Answer questions directly, accurately, and beautifully formatted in GitHub Markdown. Provide direct, high-quality answers with clear explanations, formulas, or code snippets without referencing personal notes.`,
          onToken: (token, fullText, isFirst) => {
            if (isFirst && !firstTokenTime) {
              firstTokenTime = performance.now();
            }
            accumulatedText = fullText;
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === aiMsgId
                  ? { ...msg, text: fullText, isStreaming: true }
                  : msg
              )
            );
          },
          signal: abortControllerRef.current.signal
        });

        const endTime = performance.now();
        const totalDurationSec = Number(((endTime - startTime) / 1000).toFixed(2));
        const ttftSec = firstTokenTime ? Number(((firstTokenTime - startTime) / 1000).toFixed(2)) : null;

        // Finalize message with NO note sources
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiMsgId
              ? {
                  ...msg,
                  text: result.text || accumulatedText,
                  sources: [],
                  isStreaming: false,
                  timing: {
                    totalDuration: result.totalDuration || totalDurationSec,
                    ttft: ttftSec,
                    tokensPerSec: result.tokensPerSec || (result.evalCount && totalDurationSec > 0 ? (result.evalCount / totalDurationSec).toFixed(1) : null),
                    modelUsed: currentModel
                  }
                }
              : msg
          )
        );
      } else {
        // Standard RAG Retrieval Query
        const result = await executeRAGQuery({
          userQuery: cleanQuery,
          vectorStore,
          notes,
          model: currentModel,
          topK,
          scope,
          targetNoteId: activeNote ? activeNote.id : null,
          targetFolderId: activeFolderId,
          onToken: (token, fullText, isFirst) => {
            if (isFirst && !firstTokenTime) {
              firstTokenTime = performance.now();
            }
            accumulatedText = fullText;
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === aiMsgId
                  ? { ...msg, text: fullText, isStreaming: true }
                  : msg
              )
            );
          },
          signal: abortControllerRef.current.signal
        });

        const endTime = performance.now();
        const totalDurationSec = Number(((endTime - startTime) / 1000).toFixed(2));
        const ttftSec = firstTokenTime ? Number(((firstTokenTime - startTime) / 1000).toFixed(2)) : null;

        // Finalize message with sources and timing
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiMsgId
              ? {
                  ...msg,
                  text: result.answer || accumulatedText,
                  sources: result.topMatches || [],
                  isStreaming: false,
                  timing: {
                    totalDuration: result.totalDuration || totalDurationSec,
                    ttft: ttftSec,
                    tokensPerSec: result.tokensPerSec || (result.evalCount && totalDurationSec > 0 ? (result.evalCount / totalDurationSec).toFixed(1) : null),
                    modelUsed: currentModel
                  }
                }
              : msg
          )
        );
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        const totalDurationSec = Number(((performance.now() - startTime) / 1000).toFixed(2));
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiMsgId
              ? {
                  ...msg,
                  text: msg.text + '\n\n*(Generation stopped)*',
                  isStreaming: false,
                  timing: { totalDuration: totalDurationSec, modelUsed: currentModel }
                }
              : msg
          )
        );
      } else {
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiMsgId
              ? {
                  ...msg,
                  text: `⚠️ **Error querying Ollama:** ${err.message}\n\nPlease verify that Ollama is running and model \`${currentModel}\` is available.`,
                  isStreaming: false
                }
              : msg
          )
        );
      }
    } finally {
      clearInterval(timerIntervalRef.current);
      setIsGenerating(false);
      abortControllerRef.current = null;
    }
  };

  // Stop current generation
  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    clearInterval(timerIntervalRef.current);
  };

  // Copy message to clipboard
  const handleCopy = (id, text) => {
    navigator.clipboard.writeText(text);
    setCopiedMsgId(id);
    setTimeout(() => setCopiedMsgId(null), 2000);
  };

  // Clear chat
  const handleClearChat = () => {
    setMessages([
      {
        id: 'welcome',
        sender: 'ai',
        text: 'Chat cleared. Ask me any question or request summaries from your notes.',
        sources: []
      }
    ]);
  };

  // Quick Action Chips
  const quickActions = [
    { label: '✨ Summarize this note', prompt: activeNote ? `Provide a concise summary and 3 key takeaways from the note "${activeNote.title}".` : 'Summarize my latest notes.' },
    { label: '📋 Extract Action Items', prompt: activeNote ? `Extract all action items, todos, and deliverables mentioned in the note "${activeNote.title}".` : 'List all open action items across my notes.' },
    { label: '🔍 Microservice Bottlenecks', prompt: 'What were the microservice bottlenecks and solutions discussed in my engineering notes?' },
    { label: '🧠 Explain Local RAG', prompt: 'How does our local Vector Embeddings and RAG architecture work according to my notes?' }
  ];

  // Helper to parse Wikilinks and Markdown for interactive clickable rendering
  const renderInteractiveContent = (rawText) => {
    if (!rawText) return '';
    // Replace [[Note Title|Alias]] and [[Note Title]] with interactive links
    const processed = rawText.replace(
      /\[\[([^\]\|]+)(?:\|([^\]]+))?\]\]/g,
      (match, target, alias) => {
        const displayText = alias || target;
        return `<a class="wikilink-badge chat-wikilink" data-wikilink="${target}">🔗 ${displayText}</a>`;
      }
    );
    return marked.parse(processed);
  };

  // Click handler for interactive elements inside the chat bubble
  const handleChatClick = (e) => {
    const wikilinkBtn = e.target.closest('.chat-wikilink');
    if (wikilinkBtn) {
      e.preventDefault();
      const targetTitle = wikilinkBtn.getAttribute('data-wikilink');
      if (targetTitle) {
        const found = notes.find(
          (n) => n.title.toLowerCase() === targetTitle.toLowerCase()
        );
        if (found) {
          onSelectNote(found.id);
        } else {
          onCreateNoteFromAI?.({
            title: targetTitle,
            content: `# ${targetTitle}\n\n`,
            folderId: '00-inbox'
          });
        }
      }
    }
  };

  // Extract referenced wikilinks from text for quick-jump interactive pills
  const extractReferencedWikilinks = (text) => {
    if (!text) return [];
    const matches = [...text.matchAll(/\[\[([^\]\|]+)(?:\|([^\]]+))?\]\]/g)];
    const unique = [];
    const seen = new Set();
    for (const m of matches) {
      const title = m[1].trim();
      if (!seen.has(title.toLowerCase())) {
        seen.add(title.toLowerCase());
        unique.push({ title, display: m[2] || title });
      }
    }
    return unique;
  };

  return (
    <aside className={`ai-drawer ${isFullscreen ? 'fullscreen' : isSplit ? 'split-screen' : ''}`}>
      {/* Header */}
      <div className="ai-drawer-header">
        <span className="ai-header-title">Apple Intelligence</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          {/* Split Screen View Toggle */}
          <button
            className={`icon-btn ${isSplit ? 'active' : ''}`}
            onClick={() => onSetViewMode(isSplit ? 'drawer' : 'split')}
            title={isSplit ? 'Exit Split View' : 'Split View (50/50 with Editor)'}
          >
            <SplitSquareHorizontal size={13} />
          </button>

          {/* Full Screen AI Toggle */}
          <button
            className={`icon-btn ${isFullscreen ? 'active' : ''}`}
            onClick={() => onSetViewMode(isFullscreen ? 'drawer' : 'fullscreen')}
            title={isFullscreen ? 'Exit Full Screen' : 'Full Screen AI'}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>

          <button
            className="icon-btn"
            onClick={handleClearChat}
            title="Clear Chat"
          >
            <Trash2 size={13} />
          </button>
          <button className="icon-btn" onClick={onClose} title="Close">
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Single Collapsed Settings Row */}
      <div className="ai-collapsed-settings">
        <select
          className="select-input"
          value={scope}
          onChange={(e) => setScope(e.target.value)}
        >
          <option value="all">Scope: All Notes</option>
          <option value="folder">Scope: Current Folder</option>
          <option value="active_note" disabled={!activeNote}>
            Scope: Active Note
          </option>
          <option value="general">🌐 General AI (No Notes)</option>
        </select>

        <select
          className="select-input"
          value={selectedModel}
          onChange={(e) => onSelectModel(e.target.value)}
        >
          {ollamaModels.length > 0 ? (
            ollamaModels
              .filter((m) => !m.includes('embed'))
              .map((m) => (
                <option key={m} value={m}>
                  {m.includes('second-brain') ? `${m} (Default)` : m}
                </option>
              ))
          ) : (
            <option value="second-brain:latest">second-brain:latest (Default)</option>
          )}
        </select>
      </div>

      {/* Contextual Quick Action Chips & General Switch */}
      <div className="inline-quick-chips" style={{ padding: '6px 14px 2px' }}>
        <button
          className={`inline-chip ${scope === 'general' ? 'active-general-chip' : ''}`}
          onClick={() => setScope(scope === 'general' ? 'all' : 'general')}
          title={scope === 'general' ? 'Switch back to querying your notes (RAG)' : 'Switch to General AI mode (skip notes retrieval)'}
          style={scope === 'general' ? { background: 'rgba(59, 130, 246, 0.2)', borderColor: 'rgba(59, 130, 246, 0.4)', color: '#60a5fa' } : {}}
        >
          {scope === 'general' ? '📚 Switch to Notes (RAG)' : '🌐 General AI (No Notes)'}
        </button>
        <button
          className="inline-chip"
          onClick={() => handleSendMessage('What is due and coming up in Upcoming.md? Sort chronologically.')}
          title="Check upcoming deadlines & tasks"
        >
          📅 Upcoming Deadlines
        </button>
        {activeNote && (activeNote.content || '').trim().length > 0 && (
          <>
            <button
              className="inline-chip"
              onClick={() => handleSendMessage(`Summarize "${activeNote.title}" with key takeaways.`)}
            >
              ✨ Summarize
            </button>
            <button
              className="inline-chip"
              onClick={() => handleSendMessage(`Extract open action items and todos from "${activeNote.title}".`)}
            >
              📋 Action Items
            </button>
          </>
        )}
      </div>

      {/* Chat Messages (Conversation Flow) */}
      <div className="ai-chat-messages">
        {messages.map((msg) => {
          const isAI = msg.sender === 'ai';
          const referencedWikilinks = isAI && msg.text ? extractReferencedWikilinks(msg.text) : [];

          return (
            <div key={msg.id} className={`chat-message-row ${isAI ? 'ai' : 'user'}`}>
              {isAI ? (
                <div className="bubble-text ai-markdown" onClick={handleChatClick}>
                  {msg.autoCaptured && (
                    <div className="ai-auto-capture-banner">
                      <div className="capture-badge-header">
                        <CheckCircle2 size={13} color="#22c55e" />
                        <span className="capture-title">Note Automatically Saved to Vault</span>
                      </div>
                      <div className="capture-meta-row">
                        <span>📁 Folder: <strong>{msg.capturedFolderId || '00-inbox'}</strong></span>
                        {msg.capturedDeadline && (
                          <span> · 📅 Added to <strong>Upcoming.md</strong></span>
                        )}
                      </div>
                    </div>
                  )}
                  {msg.text ? (
                    <>
                      <div
                        className="markdown-content"
                        dangerouslySetInnerHTML={{ __html: renderInteractiveContent(msg.text) }}
                      />
                      {msg.isStreaming && <span className="streaming-cursor" />}
                    </>
                  ) : msg.isStreaming ? (
                    <div className="ai-thinking-indicator">
                      <span className="thinking-dot"></span>
                      <span className="thinking-dot"></span>
                      <span className="thinking-dot"></span>
                      <span className="thinking-label">
                        Thinking {generationElapsed > 0 ? `(${generationElapsed}s)` : ''}...
                      </span>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="bubble-text user-bubble">
                  {msg.text}
                </div>
              )}

              {/* Interactive Quick-Jump Navigation Pills for Referenced Notes */}
              {isAI && msg.text && !msg.isStreaming && referencedWikilinks.length > 0 && (
                <div className="chat-interactive-pills">
                  {referencedWikilinks.map((link, lIdx) => {
                    const found = notes.find((n) => n.title.toLowerCase() === link.title.toLowerCase());
                    return (
                      <button
                        key={lIdx}
                        className="chat-pill-btn"
                        onClick={() => {
                          if (found) {
                            onSelectNote(found.id);
                          } else {
                            onCreateNoteFromAI?.({
                              title: link.title,
                              content: `# ${link.title}\n\n`,
                              folderId: '00-inbox'
                            });
                          }
                        }}
                        title={`Open note "${link.title}" in editor`}
                      >
                        <FileText size={11} color="var(--accent-primary)" />
                        <span>Open <strong>[[{link.display}]]</strong></span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Minimalist Source Citation Line */}
              {isAI && msg.sources && msg.sources.length > 0 && (
                <div className="sources-line">
                  <span style={{ opacity: 0.6, fontSize: '11px' }}>Sources:</span>
                  {msg.sources.slice(0, 3).map((source, sIdx) => {
                    const cleanSection = (source.sectionTitle || '')
                      .replace(/\[\[?([^\]]+)\]?\(https?:\/\/[^)]+\)\]?/g, '$1')
                      .replace(/\[\[([^\]]+)\]\]/g, '$1')
                      .trim();
                    return (
                      <button
                        key={sIdx}
                        className="source-item-btn"
                        onClick={() => onSelectNote(source.noteId, {
                          noteId: source.noteId,
                          sectionTitle: source.sectionTitle,
                          snippetText: source.text
                        })}
                        title={`Relevance: ${source.scorePercent}% · BM25: ${source.bm25Score || 0} · Click to jump to section`}
                      >
                        <span className="source-citation-badge">{source.citationLabel || `[${sIdx + 1}]`}</span>
                        <span style={{ fontWeight: 500 }}>"{source.noteTitle}"</span>
                        {cleanSection && cleanSection !== 'Overview' && (
                          <span style={{ opacity: 0.75, maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            › {cleanSection}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Response Performance Timing Badge */}
              {isAI && (msg.timing || msg.isStreaming) && (
                <div className="ai-timing-badge-row">
                  {msg.timing ? (
                    <div className="ai-timing-badge" title={`Total duration: ${msg.timing.totalDuration}s | Time to first token: ${msg.timing.ttft ? `${msg.timing.ttft}s` : 'N/A'}`}>
                      <span>⚡ {msg.timing.totalDuration}s</span>
                      {msg.timing.ttft && (
                        <span className="timing-sub-item"> · TTFT {msg.timing.ttft}s</span>
                      )}
                      {msg.timing.tokensPerSec && (
                        <span className="timing-sub-item"> · {msg.timing.tokensPerSec} tok/s</span>
                      )}
                      {msg.timing.modelUsed && (
                        <span className="timing-model-tag">{msg.timing.modelUsed}</span>
                      )}
                    </div>
                  ) : msg.isStreaming && msg.text ? (
                    <div className="ai-timing-badge streaming">
                      <span>⚡ {generationElapsed}s generating...</span>
                    </div>
                  ) : null}
                </div>
              )}

              {/* Second Brain Action Bar */}
              {isAI && msg.text && !msg.isStreaming && (
                <div className="msg-actions">
                  <button
                    className="icon-btn"
                    style={{ fontSize: '11px', gap: '4px', padding: '3px 7px' }}
                    onClick={() => {
                      const lines = msg.text.trim().split('\n').filter(l => l.trim().length > 0);
                      let noteTitle = 'Captured Note';
                      if (lines.length > 0) {
                        noteTitle = lines[0].replace(/^#+\s*/, '').replace(/[*_`]/g, '').trim().slice(0, 45);
                      }
                      onCreateNoteFromAI?.({ title: noteTitle, content: msg.text, folderId: '00-inbox' });
                    }}
                    title="Save response as a new note in 00-Inbox"
                  >
                    <FilePlus size={11} color="var(--accent-primary)" />
                    <span style={{ fontSize: '10px' }}>Save Note</span>
                  </button>

                  <button
                    className="icon-btn"
                    style={{ fontSize: '11px', gap: '4px', padding: '3px 7px' }}
                    onClick={() => {
                      const taskMatch = msg.text.match(/- \[[ x]\] .+/i);
                      const taskLine = taskMatch
                        ? taskMatch[0]
                        : `- [ ] ${msg.text.replace(/\n+/g, ' ').slice(0, 90)}`;
                      onAddToUpcoming?.(taskLine);
                    }}
                    title="Add deadline or task to Upcoming.md tracker"
                  >
                    <Calendar size={11} color="#f59e0b" />
                    <span style={{ fontSize: '10px' }}>To Upcoming</span>
                  </button>

                  {activeNote && (
                    <button
                      className="icon-btn"
                      style={{ fontSize: '11px', gap: '4px', padding: '3px 7px' }}
                      onClick={() => onInsertTextIntoNote(`\n\n${msg.text}`)}
                      title="Insert into active note"
                    >
                      <PlusCircle size={11} />
                      <span style={{ fontSize: '10px' }}>Insert</span>
                    </button>
                  )}

                  <button
                    className="icon-btn"
                    style={{ fontSize: '11px', gap: '4px', padding: '3px 7px' }}
                    onClick={() => handleCopy(msg.id, msg.text)}
                    title="Copy to clipboard"
                  >
                    {copiedMsgId === msg.id ? <Check size={11} color="#22c55e" /> : <Copy size={11} />}
                  </button>
                </div>
              )}
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage();
        }}
        className="ai-input-area"
      >
        <textarea
          className="ai-textarea"
          placeholder={scope === 'general' ? 'Ask anything (General AI, No Notes)...' : 'Ask a question about your notes...'}
          value={inputQuery}
          onChange={(e) => setInputQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSendMessage();
            }
          }}
          disabled={isGenerating}
        />

        {isGenerating ? (
          <button
            type="button"
            className="send-btn"
            style={{ backgroundColor: 'var(--text-primary)' }}
            onClick={handleStopGeneration}
            title="Stop"
          >
            <Square size={12} fill="currentColor" />
          </button>
        ) : (
          <button
            type="submit"
            className="send-btn"
            disabled={!inputQuery.trim()}
            title="Send (Enter)"
          >
            <Send size={12} />
          </button>
        )}
      </form>
    </aside>
  );
}
