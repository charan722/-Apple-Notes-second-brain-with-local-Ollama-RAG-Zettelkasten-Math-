// Editor.jsx - Full-Featured Markdown Editor with Mermaid, KaTeX, Wikilinks, Synced Dual-Pane, Ghostwriter & Backlinks
import React, { useRef, useState, useMemo, useEffect, useCallback } from 'react';
import { marked } from 'marked';
import mermaid from 'mermaid';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import {
  Bold,
  Italic,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  CheckSquare,
  Code,
  Quote,
  Pin,
  Trash2,
  Copy,
  Download,
  Sparkles,
  Tag as TagIcon,
  Folder as FolderIcon,
  Layers,
  FileText,
  PanelLeft,
  Columns2,
  Maximize2,
  Minimize2,
  SplitSquareHorizontal,
  Eye,
  Edit3,
  Columns,
  Link2,
  Cpu,
  Wand2,
  Network
} from 'lucide-react';

import BacklinksPanel from './BacklinksPanel';
import WikilinkAutocomplete from './WikilinkAutocomplete';
import TextSelectionToolbar from './TextSelectionToolbar';
import { generateGhostCompletion } from '../services/ollamaService';
import { buildZettelkastenIndex } from '../services/zettelkastenService';

// Initialize Mermaid
mermaid.initialize({
  startOnLoad: false,
  theme: 'dark',
  securityLevel: 'loose'
});

marked.setOptions({
  gfm: true,
  breaks: true
});

export default function Editor({
  note,
  notes = [],
  onUpdateNote,
  onDeleteNote,
  onTogglePin,
  onDuplicateNote,
  onSelectNote,
  folders,
  isSidebarOpen = true,
  onToggleSidebar,
  isNotesListOpen = true,
  onToggleNotesList,
  isAIAssistantOpen = false,
  onToggleAIAssistant,
  aiViewMode = 'drawer',
  onSetFocusMode,
  onSetSplitView,
  onSetStandardView,
  onSetAIFullscreen,
  onOpenGraph,
  selectedModel = 'qwen2.5-coder:7b',
  vectorChunksCount = 0,
  isSyncing = false,
  syncProgress = 0,
  targetCitation = null // { noteId, sectionTitle, snippetText }
}) {
  const textareaRef = useRef(null);
  const previewRef = useRef(null);
  const dualPreviewRef = useRef(null);
  const isSyncingScrollRef = useRef(false);

  const [viewMode, setViewMode] = useState('preview'); // 'edit' | 'preview' | 'dual'
  const [ghostCompletion, setGhostCompletion] = useState('');
  const [isGhostLoading, setIsGhostLoading] = useState(false);
  const ghostDebounceTimerRef = useRef(null);
  const ghostAbortRef = useRef(null);

  // Wikilink Autocomplete State
  const [isWikilinkOpen, setIsWikilinkOpen] = useState(false);
  const [wikilinkQuery, setWikilinkQuery] = useState('');
  const [wikilinkCursorPos, setWikilinkCursorPos] = useState({ top: 0, left: 0 });
  const [wikilinkMatchStart, setWikilinkMatchStart] = useState(-1);

  // Text Selection Toolbar State
  const [selectionToolbarPos, setSelectionToolbarPos] = useState({ top: 0, left: 0 });
  const [selectedText, setSelectedText] = useState('');
  const [isSelectionToolbarOpen, setIsSelectionToolbarOpen] = useState(false);

  // Backlinks & Zettelkasten Data
  const zettelIndex = useMemo(() => {
    return buildZettelkastenIndex(notes);
  }, [notes]);

  const activeBacklinks = useMemo(() => {
    if (!note) return [];
    return zettelIndex.backlinks.get(note.id) || [];
  }, [zettelIndex, note?.id]);

  const activeUnlinkedMentions = useMemo(() => {
    if (!note) return [];
    return zettelIndex.unlinkedMentions.get(note.id) || [];
  }, [zettelIndex, note?.id]);

  // Handle Linkifying an unlinked mention
  const handleLinkifyMention = (sourceNoteId, targetTitle) => {
    const sourceNote = notes.find(n => n.id === sourceNoteId);
    if (!sourceNote) return;

    const regex = new RegExp(`\\b(${targetTitle})\\b`, 'i');
    const newContent = sourceNote.content.replace(regex, `[[${targetTitle}]]`);
    onUpdateNote({
      ...sourceNote,
      content: newContent,
      updatedAt: new Date().toISOString()
    });
  };

  // Convert and Render Math (KaTeX), Wikilinks, and Mermaid in Markdown
  const renderedHtml = useMemo(() => {
    if (!note || !note.content) return '';
    let content = note.content;

    // Strip leading H1 title if identical to note title
    const firstLineMatch = content.match(/^#\s+([^\n]+)\n*/);
    if (firstLineMatch) {
      content = content.replace(/^#\s+[^\n]+\n*/, '').trim();
    }

    // 1. Pre-process LaTeX Display Math ($$...$$)
    content = content.replace(/\$\$([\s\S]+?)\$\$/g, (match, expr) => {
      try {
        return `<div class="katex-display-math">${katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false })}</div>`;
      } catch (e) {
        return `<pre class="math-error">${expr}</pre>`;
      }
    });

    // 2. Pre-process LaTeX Inline Math ($...$)
    content = content.replace(/(?<!\$)\$(?!\$)(.+?)(?<!\$)\$(?!\$)/g, (match, expr) => {
      try {
        return katex.renderToString(expr.trim(), { displayMode: false, throwOnError: false });
      } catch (e) {
        return `<code class="math-error">${expr}</code>`;
      }
    });

    // 3. Pre-process [[Wikilinks]] -> Clickable HTML badges
    content = content.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (match, targetTitle, alias) => {
      const displayText = alias ? alias.trim() : targetTitle.trim();
      return `<a class="wikilink-badge" data-wikilink="${encodeURIComponent(targetTitle.trim())}" href="javascript:void(0);">🔗 ${displayText}</a>`;
    });

    // 4. Strip heading anchor artifacts (#, ¶, §, ⚓) and clean parameter asterisks
    content = content.replace(/(^|\n)(#{1,6}\s+[^\n]+?)[#¶§⚓]+(\s*(\n|$))/g, '$1$2$4');
    content = content.replace(/^([A-Za-z0-9\s—–\-_]+)[#¶§⚓]\s*$/gm, '$1');
    content = content.replace(/\*{3,}([^*]+)\*([^*:\n]+):/g, '- **`$1`** (*$2*):');
    content = content.replace(/\*{3,}([^*]+)\*/g, '**$1**');

    // 5. Parse with marked
    let parsed = marked.parse(content || '');

    // Strip any lingering trailing # inside rendered <h1>...</h1> through <h6>...</h6>
    parsed = parsed.replace(/(<h[1-6][^>]*>[^<]*?)[#¶§⚓]+(<\/h[1-6]>)/gi, '$1$2');

    return parsed;
  }, [note?.content, note?.title]);

  // Post-render Mermaid Diagrams
  useEffect(() => {
    const renderMermaidDiagrams = async () => {
      const container = viewMode === 'dual' ? dualPreviewRef.current : previewRef.current;
      if (!container) return;

      // Find code blocks with language-mermaid
      const mermaidCodeBlocks = container.querySelectorAll('code.language-mermaid, pre code');
      let diagramIndex = 0;

      for (const block of mermaidCodeBlocks) {
        const codeText = block.innerText.trim();
        if (codeText.startsWith('graph ') || codeText.startsWith('flowchart ') || codeText.startsWith('sequenceDiagram') || codeText.startsWith('classDiagram') || codeText.startsWith('stateDiagram') || codeText.startsWith('erDiagram') || codeText.startsWith('gantt') || codeText.startsWith('pie') || codeText.startsWith('mindmap')) {
          const preElement = block.closest('pre') || block;
          const containerDiv = document.createElement('div');
          containerDiv.className = 'mermaid-diagram-container';
          const diagramId = `mermaid_diag_${Date.now()}_${diagramIndex++}`;

          try {
            const { svg } = await mermaid.render(diagramId, codeText);
            containerDiv.innerHTML = svg;
            preElement.parentNode.replaceChild(containerDiv, preElement);
          } catch (mErr) {
            console.warn('Mermaid render error:', mErr);
          }
        }
      }
    };

    if (viewMode === 'preview' || viewMode === 'dual') {
      setTimeout(renderMermaidDiagrams, 50);
    }
  }, [renderedHtml, viewMode]);

  // Click delegation for [[Wikilinks]]
  const handlePreviewClick = (e) => {
    const wikilink = e.target.closest('.wikilink-badge');
    if (wikilink) {
      e.preventDefault();
      const targetTitle = decodeURIComponent(wikilink.getAttribute('data-wikilink'));
      const targetNote = notes.find(n => n.title.toLowerCase() === targetTitle.toLowerCase());

      if (targetNote) {
        onSelectNote(targetNote.id);
      } else {
        // Create new note with this title
        const newNoteId = `note_${Date.now()}`;
        const newNote = {
          id: newNoteId,
          title: targetTitle,
          folderId: note ? note.folderId : 'all',
          tags: ['Zettel'],
          isPinned: false,
          isDeleted: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          content: `# ${targetTitle}\n\nLinked from [[${note.title}]].`
        };
        onUpdateNote(newNote);
        onSelectNote(newNoteId);
      }
    }
  };

  // Synchronized Dual Pane Scrolling
  const handleTextareaScroll = (e) => {
    if (viewMode !== 'dual' || isSyncingScrollRef.current || !dualPreviewRef.current) return;
    isSyncingScrollRef.current = true;

    const textarea = e.target;
    const scrollPercentage = textarea.scrollTop / (textarea.scrollHeight - textarea.clientHeight || 1);
    const targetScrollTop = scrollPercentage * (dualPreviewRef.current.scrollHeight - dualPreviewRef.current.clientHeight);

    dualPreviewRef.current.scrollTop = targetScrollTop;
    setTimeout(() => { isSyncingScrollRef.current = false; }, 20);
  };

  const handleDualPreviewScroll = (e) => {
    if (viewMode !== 'dual' || isSyncingScrollRef.current || !textareaRef.current) return;
    isSyncingScrollRef.current = true;

    const preview = e.target;
    const scrollPercentage = preview.scrollTop / (preview.scrollHeight - preview.clientHeight || 1);
    const targetScrollTop = scrollPercentage * (textareaRef.current.scrollHeight - textareaRef.current.clientHeight);

    textareaRef.current.scrollTop = targetScrollTop;
    setTimeout(() => { isSyncingScrollRef.current = false; }, 20);
  };

  // Ghostwriter Autocomplete Engine
  const triggerGhostwriter = useCallback((textBeforeCursor) => {
    if (ghostAbortRef.current) {
      ghostAbortRef.current.abort();
    }

    if (!textBeforeCursor || textBeforeCursor.trim().length < 15) {
      setGhostCompletion('');
      return;
    }

    setIsGhostLoading(true);
    ghostAbortRef.current = new AbortController();

    generateGhostCompletion({
      prefixText: textBeforeCursor,
      model: selectedModel,
      maxTokens: 20,
      signal: ghostAbortRef.current.signal
    })
      .then((comp) => {
        setGhostCompletion(comp || '');
        setIsGhostLoading(false);
      })
      .catch(() => {
        setIsGhostLoading(false);
      });
  }, [selectedModel]);

  // Handle Textarea Changes & [[ Autocomplete detection
  const handleContentChange = (e) => {
    const newContent = e.target.value;
    const cursor = e.target.selectionStart;

    onUpdateNote({
      ...note,
      content: newContent,
      updatedAt: new Date().toISOString()
    });

    // Detect [[ for Wikilink autocomplete
    const textBefore = newContent.substring(0, cursor);
    const doubleBracketIndex = textBefore.lastIndexOf('[[');

    if (doubleBracketIndex !== -1 && doubleBracketIndex >= cursor - 30 && !textBefore.substring(doubleBracketIndex).includes(']]')) {
      const query = textBefore.substring(doubleBracketIndex + 2);
      setWikilinkQuery(query);
      setWikilinkMatchStart(doubleBracketIndex);

      // Estimate position from cursor
      const lines = textBefore.split('\n');
      const currentLineIndex = lines.length - 1;
      const charInLine = lines[currentLineIndex].length;

      setWikilinkCursorPos({
        top: Math.min(350, 120 + currentLineIndex * 22),
        left: Math.min(500, 36 + charInLine * 8)
      });
      setIsWikilinkOpen(true);
    } else {
      setIsWikilinkOpen(false);
    }

    // Debounced Ghostwriter
    clearTimeout(ghostDebounceTimerRef.current);
    setGhostCompletion('');
    ghostDebounceTimerRef.current = setTimeout(() => {
      triggerGhostwriter(newContent.substring(0, cursor));
    }, 700);
  };

  // Keyboard Shortcuts (Tab for Ghostwriter, Esc, etc.)
  const handleKeyDown = (e) => {
    // 1. Accept Ghostwriter completion with Tab
    if (e.key === 'Tab' && ghostCompletion && !isWikilinkOpen) {
      e.preventDefault();
      const textarea = textareaRef.current;
      if (!textarea) return;

      const cursor = textarea.selectionStart;
      const currentVal = textarea.value;
      const updatedVal = currentVal.substring(0, cursor) + ghostCompletion + currentVal.substring(cursor);

      onUpdateNote({
        ...note,
        content: updatedVal,
        updatedAt: new Date().toISOString()
      });

      const newCursor = cursor + ghostCompletion.length;
      setGhostCompletion('');

      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(newCursor, newCursor);
      }, 10);
      return;
    }

    // 2. Dismiss Ghostwriter on Escape
    if (e.key === 'Escape') {
      setGhostCompletion('');
      setIsSelectionToolbarOpen(false);
    }
  };

  // Insert Selected Wikilink
  const handleSelectWikilink = (title) => {
    const textarea = textareaRef.current;
    if (!textarea || wikilinkMatchStart === -1) return;

    const currentVal = textarea.value;
    const cursor = textarea.selectionStart;

    const before = currentVal.substring(0, wikilinkMatchStart);
    const after = currentVal.substring(cursor);
    const replacement = `[[${title}]] `;

    const updatedVal = before + replacement + after;

    onUpdateNote({
      ...note,
      content: updatedVal,
      updatedAt: new Date().toISOString()
    });

    setIsWikilinkOpen(false);
    setWikilinkMatchStart(-1);

    const newPos = before.length + replacement.length;
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(newPos, newPos);
    }, 10);
  };

  // Handle Text Selection (Floating Toolbar)
  const handleTextSelection = (e) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = textarea.value.substring(start, end);

    if (selected && selected.trim().length > 3) {
      setSelectedText(selected);

      const rect = textarea.getBoundingClientRect();
      setSelectionToolbarPos({
        top: Math.max(10, rect.top - 45),
        left: Math.max(20, Math.min(window.innerWidth - 380, rect.left + 60))
      });
      setIsSelectionToolbarOpen(true);
    } else {
      setIsSelectionToolbarOpen(false);
    }
  };

  // Apply AI Transformation from Selection Toolbar
  const handleApplyTransformation = (resultText, mode = 'replace') => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const currentVal = textarea.value;

    let updatedVal = '';
    if (mode === 'replace') {
      updatedVal = currentVal.substring(0, start) + resultText + currentVal.substring(end);
    } else {
      // Append below
      updatedVal = currentVal.substring(0, end) + '\n\n' + resultText + currentVal.substring(end);
    }

    onUpdateNote({
      ...note,
      content: updatedVal,
      updatedAt: new Date().toISOString()
    });

    setIsSelectionToolbarOpen(false);
  };

  // Highlight Citation Section when arriving from AI
  useEffect(() => {
    if (targetCitation && targetCitation.noteId === note?.id) {
      setViewMode('preview');
      setTimeout(() => {
        const container = previewRef.current || dualPreviewRef.current;
        if (!container) return;

        // Search for matching section heading or text snippet
        const elements = container.querySelectorAll('h1, h2, h3, h4, p, li');
        let matchedEl = null;

        for (const el of elements) {
          if (targetCitation.sectionTitle && el.innerText.includes(targetCitation.sectionTitle)) {
            matchedEl = el;
            break;
          }
          if (targetCitation.snippetText && el.innerText.includes(targetCitation.snippetText.slice(0, 30))) {
            matchedEl = el;
            break;
          }
        }

        if (matchedEl) {
          matchedEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          matchedEl.classList.add('citation-highlight-pulse');
          setTimeout(() => matchedEl.classList.remove('citation-highlight-pulse'), 3500);
        }
      }, 150);
    }
  }, [targetCitation, note?.id]);

  if (!note) {
    return (
      <main className="editor-pane">
        {(!isSidebarOpen || !isNotesListOpen) && (
          <div style={{ padding: '12px 16px', display: 'flex', gap: '8px' }}>
            {!isSidebarOpen && (
              <button className="icon-btn" onClick={onToggleSidebar} title="Show Sidebar">
                <PanelLeft size={13} />
                <span style={{ fontSize: '11px', marginLeft: '4px' }}>Show Sidebar</span>
              </button>
            )}
            {!isNotesListOpen && (
              <button className="icon-btn" onClick={onToggleNotesList} title="Show Notes">
                <Columns2 size={13} />
                <span style={{ fontSize: '11px', marginLeft: '4px' }}>Show Notes</span>
              </button>
            )}
          </div>
        )}
      </main>
    );
  }

  // Insert markdown formatting helper
  const insertFormatting = (prefix, suffix = '') => {
    setViewMode('edit');
    setTimeout(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const previousText = textarea.value;
      const selected = previousText.substring(start, end);

      const replacement = `${prefix}${selected || 'text'}${suffix}`;
      const newContent = previousText.substring(0, start) + replacement + previousText.substring(end);

      onUpdateNote({
        ...note,
        content: newContent,
        updatedAt: new Date().toISOString()
      });

      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + prefix.length, start + prefix.length + (selected ? selected.length : 4));
      }, 10);
    }, 10);
  };

  const insertLinePrefix = (prefix) => {
    setViewMode('edit');
    setTimeout(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const content = textarea.value;
      const lineStart = content.lastIndexOf('\n', start - 1) + 1;

      const newContent = content.substring(0, lineStart) + prefix + content.substring(lineStart);

      onUpdateNote({
        ...note,
        content: newContent,
        updatedAt: new Date().toISOString()
      });

      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + prefix.length, start + prefix.length);
      }, 10);
    }, 10);
  };

  const wordCount = (note.content || '').trim().split(/\s+/).filter(Boolean).length;
  const charCount = (note.content || '').length;
  const isFocusMode = !isSidebarOpen && !isNotesListOpen && !isAIAssistantOpen;
  const isSplitMode = isAIAssistantOpen && aiViewMode === 'split';

  return (
    <main className={`editor-pane ${isFocusMode ? 'fullscreen' : ''}`}>
      {/* Editor Toolbar */}
      <div className="editor-toolbar">
        {/* Left: Panel Toggles & View Mode Tabs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div className="toolbar-group">
            <button
              className={`format-btn ${isSidebarOpen ? 'active' : ''}`}
              onClick={onToggleSidebar}
              title={isSidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
            >
              <PanelLeft size={13} />
            </button>
            <button
              className={`format-btn ${isNotesListOpen ? 'active' : ''}`}
              onClick={onToggleNotesList}
              title={isNotesListOpen ? 'Hide Notes List' : 'Show Notes List'}
            >
              <Columns2 size={13} />
            </button>
          </div>

          <div className="toolbar-divider" />

          {/* 3-Way Mode Switcher: Edit / Live Dual Split / Preview */}
          <div className="view-mode-tabs">
            <button
              className={`view-mode-tab ${viewMode === 'edit' ? 'active' : ''}`}
              onClick={() => setViewMode('edit')}
              title="Edit Markdown"
            >
              <Edit3 size={11} />
              <span>Edit</span>
            </button>
            <button
              className={`view-mode-tab ${viewMode === 'dual' ? 'active' : ''}`}
              onClick={() => setViewMode('dual')}
              title="Synchronized Dual Pane (Markdown + Preview)"
            >
              <Columns size={11} />
              <span>Dual Split</span>
            </button>
            <button
              className={`view-mode-tab ${viewMode === 'preview' ? 'active' : ''}`}
              onClick={() => setViewMode('preview')}
              title="Rendered Preview"
            >
              <Eye size={11} />
              <span>Preview</span>
            </button>
          </div>

          {/* Text Formats (Visible in Edit & Dual modes) */}
          {(viewMode === 'edit' || viewMode === 'dual') && (
            <div className="toolbar-group">
              <button className="format-btn" onClick={() => insertLinePrefix('# ')} title="H1">
                <Heading1 size={13} />
              </button>
              <button className="format-btn" onClick={() => insertLinePrefix('## ')} title="H2">
                <Heading2 size={13} />
              </button>
              <button className="format-btn" onClick={() => insertFormatting('**', '**')} title="Bold">
                <Bold size={13} />
              </button>
              <button className="format-btn" onClick={() => insertFormatting('*', '*')} title="Italic">
                <Italic size={13} />
              </button>
              <button className="format-btn" onClick={() => insertLinePrefix('- [ ] ')} title="Checklist">
                <CheckSquare size={13} />
              </button>
              <button className="format-btn" onClick={() => insertFormatting('$$\n', '\n$$')} title="LaTeX Math Equation">
                <span style={{ fontSize: '11px', fontWeight: 'bold' }}>∑x</span>
              </button>
              <button className="format-btn" onClick={() => insertFormatting('```mermaid\ngraph TD;\n  A-->B;\n', '\n```')} title="Mermaid Diagram">
                <Network size={13} />
              </button>
              <button className="format-btn" onClick={() => insertFormatting('[[', ']]')} title="Wikilink [[Note]]">
                <Link2 size={13} />
              </button>
            </div>
          )}
        </div>

        {/* Right: Actions, AI Trigger & Layouts */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {/* Group 1: Visual & Layout Tools */}
          <div className="toolbar-group">
            <button
              className="format-btn"
              onClick={onOpenGraph}
              title="Open 2D Knowledge Graph"
              style={{ color: '#eab308' }}
            >
              <Network size={13} />
            </button>
            <button
              className={`format-btn ${isFocusMode ? 'active' : ''}`}
              onClick={isFocusMode ? onSetStandardView : onSetFocusMode}
              title={isFocusMode ? 'Exit Focus Mode' : 'Focus Mode'}
            >
              <Maximize2 size={13} />
            </button>
            <button
              className={`format-btn ${isSplitMode ? 'active' : ''}`}
              onClick={isSplitMode ? onSetStandardView : onSetSplitView}
              title="Split View (Note + AI)"
            >
              <SplitSquareHorizontal size={13} />
            </button>
          </div>

          <div className="toolbar-divider" />

          {/* Group 2: AI Assistant Trigger */}
          <button
            className={`ai-trigger-btn ${isAIAssistantOpen ? 'active' : ''}`}
            onClick={onToggleAIAssistant}
            title="Toggle AI Assistant (Ctrl+K)"
          >
            <Sparkles size={12} />
            <span>AI Assistant</span>
          </button>

          <div className="toolbar-divider" />

          {/* Group 3: Document Actions */}
          <div className="toolbar-group">
            <button
              className="format-btn"
              onClick={() => onTogglePin(note.id)}
              title={note.isPinned ? 'Unpin' : 'Pin to top'}
            >
              <Pin size={13} fill={note.isPinned ? 'currentColor' : 'none'} />
            </button>
            <button className="format-btn" onClick={() => onDuplicateNote(note.id)} title="Duplicate">
              <Copy size={13} />
            </button>
            <button className="format-btn" onClick={() => onDeleteNote(note.id)} title="Delete">
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Editor Body */}
      <div className="editor-body">
        {/* Title Input */}
        <input
          type="text"
          className="editor-title-input"
          placeholder="Untitled Note"
          value={note.title || ''}
          onChange={(e) => onUpdateNote({ ...note, title: e.target.value, updatedAt: new Date().toISOString() })}
        />

        {/* Metadata Line */}
        <div className="editor-metadata-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <FolderIcon size={12} />
            <select
              className="select-input"
              value={note.folderId || 'all'}
              onChange={(e) => onUpdateNote({ ...note, folderId: e.target.value, updatedAt: new Date().toISOString() })}
            >
              {folders.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <span style={{ opacity: 0.3 }}>·</span>
            <span>{wordCount} words</span>
            <span style={{ opacity: 0.3 }}>·</span>
            <span>{charCount} chars</span>
            {activeBacklinks.length > 0 && (
              <>
                <span style={{ opacity: 0.3 }}>·</span>
                <span style={{ color: '#eab308' }}>{activeBacklinks.length} backlink{activeBacklinks.length !== 1 ? 's' : ''}</span>
              </>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>{isSyncing ? (syncProgress > 0 ? `Syncing (${syncProgress}%)...` : 'Syncing...') : `${vectorChunksCount} chunks indexed`}</span>
          </div>
        </div>

        {/* Content Pane Layouts */}
        {viewMode === 'preview' && (
          <div
            ref={previewRef}
            className="markdown-preview-container"
            dangerouslySetInnerHTML={{ __html: renderedHtml || '<p style="color: var(--text-muted);">Empty note. Switch to Edit mode to write.</p>' }}
            onClick={handlePreviewClick}
            onDoubleClick={() => setViewMode('edit')}
            title="Double-click to edit note"
          />
        )}

        {viewMode === 'edit' && (
          <div className="editor-textarea-wrapper">
            <textarea
              ref={textareaRef}
              className="editor-content-textarea"
              placeholder="Start typing your note (Type [[ to link notes, Tab to accept AI autocomplete)..."
              value={note.content || ''}
              onChange={handleContentChange}
              onKeyDown={handleKeyDown}
              onSelect={handleTextSelection}
              onMouseUp={handleTextSelection}
              autoFocus
            />

            {/* Ghostwriter Completion Preview */}
            {ghostCompletion && (
              <div className="ghostwriter-suggestion-pill">
                <Cpu size={11} color="#eab308" />
                <span className="ghostwriter-text">{ghostCompletion}</span>
                <kbd className="ghostwriter-tab-kbd">Tab</kbd>
              </div>
            )}
          </div>
        )}

        {viewMode === 'dual' && (
          <div className="dual-split-container">
            {/* Left: Textarea */}
            <div className="dual-split-pane left">
              <div className="editor-textarea-wrapper">
                <textarea
                  ref={textareaRef}
                  className="editor-content-textarea dual-textarea"
                  placeholder="Markdown source..."
                  value={note.content || ''}
                  onChange={handleContentChange}
                  onScroll={handleTextareaScroll}
                  onKeyDown={handleKeyDown}
                  onSelect={handleTextSelection}
                  onMouseUp={handleTextSelection}
                  autoFocus
                />

                {ghostCompletion && (
                  <div className="ghostwriter-suggestion-pill">
                    <Cpu size={11} color="#eab308" />
                    <span className="ghostwriter-text">{ghostCompletion}</span>
                    <kbd className="ghostwriter-tab-kbd">Tab</kbd>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Live Preview */}
            <div
              ref={dualPreviewRef}
              className="dual-split-pane right markdown-preview-container"
              dangerouslySetInnerHTML={{ __html: renderedHtml || '<p style="color: var(--text-muted);">Live preview...</p>' }}
              onScroll={handleDualPreviewScroll}
              onClick={handlePreviewClick}
            />
          </div>
        )}

        {/* Wikilink [[ Autocomplete Popup */}
        <WikilinkAutocomplete
          isOpen={isWikilinkOpen}
          filterQuery={wikilinkQuery}
          notes={notes}
          cursorPosition={wikilinkCursorPos}
          onSelect={handleSelectWikilink}
          onClose={() => setIsWikilinkOpen(false)}
        />

        {/* Text Selection Floating Context Menu */}
        {isSelectionToolbarOpen && (
          <TextSelectionToolbar
            position={selectionToolbarPos}
            selectedText={selectedText}
            selectedModel={selectedModel}
            onApplyTransformation={handleApplyTransformation}
            onClose={() => setIsSelectionToolbarOpen(false)}
          />
        )}

        {/* Expandable Zettelkasten Backlinks Drawer */}
        <BacklinksPanel
          activeNote={note}
          backlinks={activeBacklinks}
          unlinkedMentions={activeUnlinkedMentions}
          onSelectNote={onSelectNote}
          onLinkifyMention={handleLinkifyMention}
        />
      </div>
    </main>
  );
}
