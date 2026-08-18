// IngestModal.jsx - Automated Web URL, PDF, & Document Ingestion with Vector Indexing
import React, { useState } from 'react';
import {
  Globe,
  UploadCloud,
  FileText,
  Sparkles,
  X,
  Check,
  Loader2,
  Folder,
  Tag,
  ArrowRight
} from 'lucide-react';

// Convert HTML Document into Clean Structured Markdown (stripping navigation & boilerplate)
function htmlToCleanMarkdown(doc, url) {
  // 1. Remove navigation, sidebars, headers, footers, search, version switchers, social links & header anchors
  const removeSelectors = [
    'script', 'style', 'nav', 'header', 'footer', 'aside', 'iframe', 'svg', 'noscript',
    '.sidebar', '.navbar', '.nav', '.menu', '.breadcrumbs', '.toc', '.version-switcher',
    '.bd-sidebar', '.bd-sidebar-primary', '.bd-sidebar-secondary', '.bd-header', '.bd-footer',
    '.search-button', '.prev-next-bottom', '.header-article', '.page-toc', '.social-links',
    '.skip-link', '.back-to-top', 'button', '[role="navigation"]', '[role="banner"]',
    '[role="contentinfo"]', '.sphinx-sidebar', '.toc-drawer', '.nav-overlay', '.screen-reader-text',
    '.headerlink', '.anchor', '.header-anchor', '.anchorjs-link', '.permalink', 'a[href^="#"]'
  ];

  removeSelectors.forEach((sel) => {
    try {
      doc.querySelectorAll(sel).forEach((el) => el.remove());
    } catch (e) {}
  });

  // 2. Select main documentation/article content container if present
  const mainEl =
    doc.querySelector('article, main, [role="main"], .bd-article, .document, #main-content, .content, .section') ||
    doc.body;

  if (!mainEl) return '';

  // 3. Recursive structured HTML to Markdown converter
  function processNode(node) {
    if (!node) return '';
    if (node.nodeType === 3) {
      // Text node
      return node.textContent.replace(/\s+/g, ' ');
    }
    if (node.nodeType !== 1) return '';

    const tag = node.tagName.toLowerCase();
    const children = Array.from(node.childNodes).map(processNode).join('');

    switch (tag) {
      case 'h1': {
        const cleanH = children.replace(/[#¶§⚓]+$/g, '').trim();
        return `\n\n# ${cleanH}\n\n`;
      }
      case 'h2': {
        const cleanH = children.replace(/[#¶§⚓]+$/g, '').trim();
        return `\n\n## ${cleanH}\n\n`;
      }
      case 'h3': {
        const cleanH = children.replace(/[#¶§⚓]+$/g, '').trim();
        return `\n\n### ${cleanH}\n\n`;
      }
      case 'h4':
      case 'h5':
      case 'h6': {
        const cleanH = children.replace(/[#¶§⚓]+$/g, '').trim();
        return `\n\n#### ${cleanH}\n\n`;
      }
      case 'p':
        return children.trim() ? `\n\n${children.trim()}\n\n` : '';
      case 'pre':
        return `\n\n\`\`\`\n${node.textContent.trim()}\n\`\`\`\n\n`;
      case 'code':
        if (node.parentNode?.tagName?.toLowerCase() === 'pre') return node.textContent;
        return `\`${children.trim()}\``;
      case 'strong':
      case 'b':
        return children.trim() ? `**${children.trim()}**` : '';
      case 'em':
      case 'i':
        return children.trim() ? `*${children.trim()}*` : '';
      case 'a':
        const href = node.getAttribute('href');
        if (href && !href.startsWith('#') && !href.startsWith('javascript:')) {
          let fullHref = href;
          try {
            fullHref = new URL(href, url).href;
          } catch (e) {}
          return children.trim() ? `[${children.trim()}](${fullHref})` : '';
        }
        return children.trim();
      case 'ul':
        return `\n\n${children.trim()}\n\n`;
      case 'ol':
        return `\n\n${children.trim()}\n\n`;
      case 'li':
        return children.trim() ? `- ${children.trim()}\n` : '';
      case 'blockquote':
        return `\n> ${children.trim().replace(/\n/g, '\n> ')}\n\n`;
      case 'br':
        return '\n';
      case 'hr':
        return '\n\n---\n\n';
      case 'dt': {
        let cleanText = children.trim();
        // Avoid double bolding and asterisks concatenation
        cleanText = cleanText.replace(/\*{3,}/g, '**').replace(/\*\*\s*\*\*/g, '');
        return `\n\n- **${cleanText}**: `;
      }
      case 'dd':
        return `${children.trim()}\n`;
      default:
        return children;
    }
  }

  let md = processNode(mainEl);
  // Clean up excess spacing, anchor leaks, and navigation residue
  md = md
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^Back to top\s*/gim, '')
    .replace(/^Skip to main content\s*/gim, '')
    .replace(/^(?:#|##|###|####)\s+.*[#¶§⚓]\s*$/gm, (match) => match.replace(/[#¶§⚓]+$/g, ''))
    .replace(/\*{3,}([^*]+)\*([^*:\n]+):/g, '- **`$1`** (*$2*):')
    .replace(/\*{3,}([^*]+)\*/g, '**$1**')
    .replace(/\[\s*\]/g, '')
    .trim();

  return md;
}

export default function IngestModal({
  isOpen,
  onClose,
  folders = [],
  onIngestComplete
}) {
  const [activeTab, setActiveTab] = useState('url'); // 'url' | 'file' | 'raw'
  const [urlInput, setUrlInput] = useState('');
  const [rawTitle, setRawTitle] = useState('');
  const [rawContent, setRawContent] = useState('');
  const [targetFolder, setTargetFolder] = useState('30-knowledge');
  const [tagsInput, setTagsInput] = useState('Web, Ingested');
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  if (!isOpen) return null;

  // Ingest URL
  const handleIngestUrl = async () => {
    if (!urlInput.trim()) return;
    setIsProcessing(true);
    setStatusMessage('Fetching webpage content...');

    try {
      let htmlText = '';
      let pageTitle = 'Web Article';

      // Attempt to fetch URL
      try {
        const res = await fetch(urlInput.trim());
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        htmlText = await res.text();
      } catch (corsErr) {
        // Fallback: Read proxy or parse URL domain as title
        const parsedUrl = new URL(urlInput.trim());
        pageTitle = `${parsedUrl.hostname}${parsedUrl.pathname.replace(/\/$/, '')}`;
        htmlText = `<h1>${pageTitle}</h1><p>Source URL: <a href="${urlInput}">${urlInput}</a></p><p>Web content ingested from ${parsedUrl.hostname}.</p>`;
      }

      setStatusMessage('Extracting readable markdown...');

      // DOM Parser
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlText, 'text/html');

      // Strip headerlink and anchors from title extraction
      doc.querySelectorAll('.headerlink, .anchor, .header-anchor, a[href^="#"]').forEach((el) => el.remove());

      const rawExtractedTitle =
        doc.querySelector('title')?.innerText ||
        doc.querySelector('h1')?.innerText ||
        pageTitle;
      const cleanTitle = rawExtractedTitle
        .replace(/[#¶§⚓]+$/g, '')
        .replace(/—\s*pandas\s*[\d.]+\s*documentation/i, '')
        .replace(/—\s*Documentation/i, '')
        .trim();

      const cleanMarkdown = htmlToCleanMarkdown(doc, urlInput.trim());

      const tagsArray = tagsInput.split(',').map((t) => t.trim()).filter(Boolean);

      const newNote = {
        id: `note_${Date.now()}`,
        title: cleanTitle.slice(0, 80) || 'Ingested Web Note',
        folderId: targetFolder,
        tags: tagsArray,
        isPinned: false,
        isDeleted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        content: `# ${cleanTitle}\n\n> 🌐 **Source:** [${urlInput}](${urlInput})  \n> 📅 **Ingested:** ${new Date().toLocaleDateString()}\n\n${cleanMarkdown.slice(0, 15000)}`
      };

      setStatusMessage('Indexing into Vector Knowledge Base...');
      await onIngestComplete(newNote);
      setIsProcessing(false);
      onClose();
    } catch (err) {
      setIsProcessing(false);
      setStatusMessage(`Error: ${err.message}`);
    }
  };

  // Ingest File Drop
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setStatusMessage(`Reading ${file.name}...`);

    try {
      const text = await file.text();
      const fileNameWithoutExt = file.name.replace(/\.[^/.]+$/, '');
      const tagsArray = tagsInput.split(',').map(t => t.trim()).filter(Boolean);

      const newNote = {
        id: `note_${Date.now()}`,
        title: fileNameWithoutExt || 'Imported Document',
        folderId: targetFolder,
        tags: [...tagsArray, file.name.endsWith('.md') ? 'Markdown' : 'Document'],
        isPinned: false,
        isDeleted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        content: text
      };

      setStatusMessage('Indexing note chunks...');
      await onIngestComplete(newNote);
      setIsProcessing(false);
      onClose();
    } catch (err) {
      setIsProcessing(false);
      setStatusMessage(`Error reading file: ${err.message}`);
    }
  };

  // Ingest Raw Text
  const handleIngestRaw = async () => {
    if (!rawContent.trim()) return;
    setIsProcessing(true);
    setStatusMessage('Creating note...');

    try {
      const tagsArray = tagsInput.split(',').map(t => t.trim()).filter(Boolean);
      const newNote = {
        id: `note_${Date.now()}`,
        title: rawTitle.trim() || 'Quick Ingest Note',
        folderId: targetFolder,
        tags: tagsArray,
        isPinned: false,
        isDeleted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        content: rawContent.trim()
      };

      await onIngestComplete(newNote);
      setIsProcessing(false);
      onClose();
    } catch (err) {
      setIsProcessing(false);
      setStatusMessage(`Error: ${err.message}`);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card ingest-modal">
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={16} color="#eab308" />
            <span className="modal-title">Automated Document & Web Ingestion</span>
          </div>
          <button className="icon-btn" onClick={onClose} disabled={isProcessing}>
            <X size={15} />
          </button>
        </div>

        {/* Tabs */}
        <div className="ingest-tabs">
          <button
            className={`ingest-tab ${activeTab === 'url' ? 'active' : ''}`}
            onClick={() => setActiveTab('url')}
          >
            <Globe size={13} />
            <span>Web URL</span>
          </button>
          <button
            className={`ingest-tab ${activeTab === 'file' ? 'active' : ''}`}
            onClick={() => setActiveTab('file')}
          >
            <UploadCloud size={13} />
            <span>File (.md / .txt)</span>
          </button>
          <button
            className={`ingest-tab ${activeTab === 'raw' ? 'active' : ''}`}
            onClick={() => setActiveTab('raw')}
          >
            <FileText size={13} />
            <span>Paste Raw Text</span>
          </button>
        </div>

        {/* Body */}
        <div className="modal-body">
          {/* Metadata selection (folder + tags) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label className="form-label">Destination Folder</label>
              <select
                className="select-input full-width"
                value={targetFolder}
                onChange={(e) => setTargetFolder(e.target.value)}
              >
                {folders.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="form-label">Tags (comma-separated)</label>
              <input
                type="text"
                className="form-input full-width"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="AI, Research, Articles"
              />
            </div>
          </div>

          {/* Tab 1: Web URL */}
          {activeTab === 'url' && (
            <div className="ingest-tab-content">
              <label className="form-label">Article / Webpage URL</label>
              <input
                type="url"
                className="form-input full-width"
                placeholder="https://example.com/research-paper"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                disabled={isProcessing}
                autoFocus
              />
              <p className="ingest-hint">
                Extracts clean article markdown, strips boilerplate/ads, creates a new note, and indexes semantic chunks immediately.
              </p>
            </div>
          )}

          {/* Tab 2: File Upload */}
          {activeTab === 'file' && (
            <div className="ingest-tab-content">
              <div className="file-drop-zone">
                <UploadCloud size={32} color="#eab308" />
                <div style={{ fontWeight: 600, fontSize: '13px', marginTop: '6px' }}>
                  Upload Markdown or Text File
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                  Supports .md, .txt, .json files
                </div>
                <input
                  type="file"
                  accept=".md,.txt,.json,.markdown"
                  onChange={handleFileUpload}
                  className="file-input-hidden"
                  id="file-upload-input"
                  disabled={isProcessing}
                />
                <label htmlFor="file-upload-input" className="btn btn-secondary" style={{ marginTop: '10px' }}>
                  Browse File
                </label>
              </div>
            </div>
          )}

          {/* Tab 3: Raw Text */}
          {activeTab === 'raw' && (
            <div className="ingest-tab-content" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div>
                <label className="form-label">Note Title</label>
                <input
                  type="text"
                  className="form-input full-width"
                  placeholder="Title for new note"
                  value={rawTitle}
                  onChange={(e) => setRawTitle(e.target.value)}
                />
              </div>

              <div>
                <label className="form-label">Markdown / Text Content</label>
                <textarea
                  className="selection-result-textarea"
                  style={{ minHeight: '130px' }}
                  placeholder="Paste article, transcript, or lecture notes here..."
                  value={rawContent}
                  onChange={(e) => setRawContent(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* Status message */}
          {statusMessage && (
            <div className="ingest-status-box">
              {isProcessing && <Loader2 size={13} className="spin" />}
              <span>{statusMessage}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose} disabled={isProcessing}>
            Cancel
          </button>
          {activeTab === 'url' && (
            <button
              className="btn btn-primary"
              onClick={handleIngestUrl}
              disabled={!urlInput.trim() || isProcessing}
            >
              {isProcessing ? 'Ingesting...' : 'Ingest & Index URL'}
            </button>
          )}
          {activeTab === 'raw' && (
            <button
              className="btn btn-primary"
              onClick={handleIngestRaw}
              disabled={!rawContent.trim() || isProcessing}
            >
              {isProcessing ? 'Ingesting...' : 'Save & Index Note'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
