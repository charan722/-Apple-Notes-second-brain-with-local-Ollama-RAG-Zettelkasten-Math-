// zettelkastenService.js - Wikilink parsing, bi-directional backlink index, and knowledge graph mapping

// Regex to match [[Note Title]] and [[Note Title|Custom Display Text]]
export const WIKILINK_REGEX = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;

/**
 * Extract all [[Wikilinks]] from a note's markdown content
 * @param {string} content 
 * @returns {Array<{ raw: string, targetTitle: string, alias: string|null, index: number }>}
 */
export function extractWikilinks(content) {
  if (!content || typeof content !== 'string') return [];
  const links = [];
  const regex = new RegExp(WIKILINK_REGEX.source, 'g');
  let match;

  while ((match = regex.exec(content)) !== null) {
    const raw = match[0];
    const targetTitle = match[1].trim();
    const alias = match[2] ? match[2].trim() : null;
    links.push({
      raw,
      targetTitle,
      alias,
      index: match.index
    });
  }

  return links;
}

/**
 * Extract snippet surrounding an index in text for backlink context preview
 */
export function extractContextSnippet(content, matchIndex, snippetLength = 120) {
  if (!content) return '';
  const start = Math.max(0, matchIndex - Math.floor(snippetLength / 2));
  const end = Math.min(content.length, matchIndex + snippetLength);
  let snippet = content.substring(start, end).replace(/\n+/g, ' ').trim();
  if (start > 0) snippet = '...' + snippet;
  if (end < content.length) snippet = snippet + '...';
  return snippet;
}

/**
 * Build a complete Bi-directional Zettelkasten Knowledge Index across all notes
 * @param {Array<{ id: string, title: string, content: string, folderId: string, tags?: string[] }>} notes
 * @returns {{
 *   forwardLinks: Map<string, Array<{ targetTitle: string, targetNoteId: string|null }>>,
 *   backlinks: Map<string, Array<{ sourceNoteId: string, sourceNoteTitle: string, snippet: string }>>,
 *   unlinkedMentions: Map<string, Array<{ sourceNoteId: string, sourceNoteTitle: string, snippet: string, matchIndex: number }>>
 * }}
 */
export function buildZettelkastenIndex(notes = []) {
  const activeNotes = notes.filter(n => !n.isDeleted);
  
  // Title -> Note lookup
  const titleToNoteMap = new Map();
  for (const n of activeNotes) {
    if (n.title && n.title.trim()) {
      titleToNoteMap.set(n.title.trim().toLowerCase(), n);
    }
  }

  const forwardLinks = new Map(); // noteId -> [ { targetTitle, targetNoteId } ]
  const backlinks = new Map();    // targetNoteId -> [ { sourceNoteId, sourceNoteTitle, snippet } ]
  const unlinkedMentions = new Map(); // targetNoteId -> [ { sourceNoteId, sourceNoteTitle, snippet, matchIndex } ]

  // Initialize maps
  for (const n of activeNotes) {
    forwardLinks.set(n.id, []);
    backlinks.set(n.id, []);
    unlinkedMentions.set(n.id, []);
  }

  // 1. Process explicit [[Wikilinks]]
  for (const note of activeNotes) {
    const links = extractWikilinks(note.content || '');
    const outgoing = [];

    for (const link of links) {
      const targetNote = titleToNoteMap.get(link.targetTitle.toLowerCase());
      const targetNoteId = targetNote ? targetNote.id : null;

      outgoing.push({
        targetTitle: link.targetTitle,
        targetNoteId,
        alias: link.alias
      });

      if (targetNoteId && targetNoteId !== note.id) {
        const snippet = extractContextSnippet(note.content, link.index);
        const existingBacklinks = backlinks.get(targetNoteId) || [];
        existingBacklinks.push({
          sourceNoteId: note.id,
          sourceNoteTitle: note.title || 'Untitled Note',
          snippet,
          matchIndex: link.index
        });
        backlinks.set(targetNoteId, existingBacklinks);
      }
    }

    forwardLinks.set(note.id, outgoing);
  }

  // 2. Process Unlinked Mentions (Note titles mentioned as plain text without [[]])
  for (const targetNote of activeNotes) {
    const targetTitle = (targetNote.title || '').trim();
    if (!targetTitle || targetTitle.length < 3) continue;

    // Word boundary regex for note title (case-insensitive)
    const escapedTitle = targetTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const mentionRegex = new RegExp(`(?<!\\[\\[.*)\\b(${escapedTitle})\\b(?![^\\[]*\\]\\])`, 'gi');

    for (const sourceNote of activeNotes) {
      if (sourceNote.id === targetNote.id) continue;
      const content = sourceNote.content || '';
      
      let match;
      while ((match = mentionRegex.exec(content)) !== null) {
        const matchIndex = match.index;
        const snippet = extractContextSnippet(content, matchIndex);

        const existingMentions = unlinkedMentions.get(targetNote.id) || [];
        // Avoid duplicate mentions from same paragraph
        if (!existingMentions.some(m => m.sourceNoteId === sourceNote.id && Math.abs(m.matchIndex - matchIndex) < 50)) {
          existingMentions.push({
            sourceNoteId: sourceNote.id,
            sourceNoteTitle: sourceNote.title || 'Untitled Note',
            snippet,
            matchIndex,
            targetTitle
          });
        }
        unlinkedMentions.set(targetNote.id, existingMentions);
      }
    }
  }

  return {
    forwardLinks,
    backlinks,
    unlinkedMentions,
    titleToNoteMap
  };
}

/**
 * Format Notes & Connections into a D3-compatible Force-Directed Graph dataset
 * @param {Array} notes
 * @param {Array} folders
 * @returns {{ nodes: Array, links: Array }}
 */
export function generateGraphData(notes = [], folders = []) {
  const activeNotes = notes.filter(n => !n.isDeleted);
  const { forwardLinks, backlinks } = buildZettelkastenIndex(activeNotes);

  const folderColorMap = {
    engineering: '#3b82f6', // blue
    product: '#10b981',     // emerald
    research: '#8b5cf6',    // purple
    personal: '#ec4899',    // pink
    quick: '#f59e0b',       // amber
    all: '#64748b'          // slate
  };

  // Build Node objects
  const nodes = activeNotes.map((note) => {
    const outgoing = forwardLinks.get(note.id) || [];
    const incoming = backlinks.get(note.id) || [];
    const connectionDegree = outgoing.length + incoming.length;
    const wordCount = (note.content || '').trim().split(/\s+/).filter(Boolean).length;

    const folder = folders.find(f => f.id === note.folderId);
    const folderColor = folderColorMap[note.folderId] || '#eab308';

    return {
      id: note.id,
      title: note.title || 'Untitled Note',
      folderId: note.folderId || 'all',
      folderName: folder ? folder.name : 'All Notes',
      folderColor,
      tags: note.tags || [],
      wordCount,
      connectionDegree,
      radius: Math.min(24, Math.max(7, 7 + Math.sqrt(connectionDegree) * 4)),
      isPinned: !!note.isPinned,
      updatedAt: note.updatedAt || new Date().toISOString()
    };
  });

  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  const linkSet = new Set();
  const links = [];

  // Build Link objects from forward links
  for (const [sourceId, outgoing] of forwardLinks.entries()) {
    if (!nodeMap.has(sourceId)) continue;

    for (const target of outgoing) {
      if (target.targetNoteId && nodeMap.has(target.targetNoteId)) {
        const linkKey = `${sourceId}->${target.targetNoteId}`;
        const reverseKey = `${target.targetNoteId}->${sourceId}`;

        if (!linkSet.has(linkKey) && !linkSet.has(reverseKey)) {
          linkSet.add(linkKey);
          links.push({
            source: sourceId,
            target: target.targetNoteId,
            value: 1
          });
        }
      }
    }
  }

  return { nodes, links };
}
