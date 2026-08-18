import React, { useState, useMemo } from 'react';
import {
  Search,
  X,
  Pin,
  Clock,
  Tag,
  Sparkles,
  FileText,
  Trash2,
  Copy,
  ChevronDown,
  PanelLeftClose
} from 'lucide-react';

// Strip markdown tokens for human-readable card snippets
function stripMarkdownForSnippet(text) {
  if (!text) return '';
  return text
    .replace(/^#+\s+[^\n]+/g, '') // remove title line
    .replace(/>\s*🌐?\s*\**Source:\**\s*\[[^\]]+\]\([^)]+\)/gi, '') // remove source line
    .replace(/>\s*📅?\s*\**Ingested:\**\s*[^\n]+/gi, '') // remove ingested line
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // link to text
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, '$2' || '$1') // wikilink to text
    .replace(/[*_`#~>]/g, '') // strip markdown symbols
    .replace(/- \[[ x]\]/gi, '') // strip checklist
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 95);
}

export default function NotesList({
  isOpen = true,
  onToggleNotesList,
  notes,
  activeNoteId,
  onSelectNote,
  activeFolderId,
  folders,
  activeTag,
  onDeleteNote,
  onTogglePin,
  onDuplicateNote,
  vectorStore
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('updatedAt'); // 'updatedAt', 'createdAt', 'title'

  // Map folder ID to folder name
  const folderNameMap = useMemo(() => {
    const map = {};
    for (const f of folders) {
      map[f.id] = f.name;
    }
    return map;
  }, [folders]);

  // Map notes to their chunk counts in the vector store
  const vectorChunkCountMap = useMemo(() => {
    const map = {};
    for (const v of vectorStore) {
      map[v.noteId] = (map[v.noteId] || 0) + 1;
    }
    return map;
  }, [vectorStore]);

  // Filter notes based on folder, tag, and search query
  const filteredNotes = useMemo(() => {
    return notes.filter((note) => {
      if (note.isDeleted) return false;

      // Folder filter
      if (activeFolderId && activeFolderId !== 'all') {
        if (note.folderId !== activeFolderId) return false;
      }

      // Tag filter
      if (activeTag) {
        if (!note.tags || !note.tags.includes(activeTag)) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const titleMatch = (note.title || '').toLowerCase().includes(q);
        const contentMatch = (note.content || '').toLowerCase().includes(q);
        const tagMatch = note.tags && note.tags.some(t => t.toLowerCase().includes(q));
        if (!titleMatch && !contentMatch && !tagMatch) return false;
      }

      return true;
    });
  }, [notes, activeFolderId, activeTag, searchQuery]);

  // Sort notes
  const sortedNotes = useMemo(() => {
    const sorted = [...filteredNotes];
    sorted.sort((a, b) => {
      // Pinned notes always come first
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;

      if (sortBy === 'title') {
        return (a.title || '').localeCompare(b.title || '');
      } else if (sortBy === 'createdAt') {
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      }
      // Default: updatedAt
      return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
    });
    return sorted;
  }, [filteredNotes, sortBy]);

  // Format timestamp helper
  const formatDate = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();

    if (isToday) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <aside className={`notelist-pane ${isOpen ? '' : 'collapsed'}`}>
      {/* Search Header */}
      <div className="notelist-header">
        <div className="notelist-title-bar">
          <div className="notelist-heading-group">
            <button
              className="icon-btn notelist-collapse-btn"
              onClick={onToggleNotesList}
              title="Collapse Notes List"
            >
              <PanelLeftClose size={14} />
            </button>
            <span className="notelist-title">
              {activeTag ? `#${activeTag}` : activeFolderId && folderNameMap[activeFolderId] ? folderNameMap[activeFolderId] : 'All Notes'}
            </span>
          </div>

          <button
            className="icon-btn"
            onClick={() => {
              const modes = ['updatedAt', 'createdAt', 'title'];
              const nextIdx = (modes.indexOf(sortBy) + 1) % modes.length;
              setSortBy(modes[nextIdx]);
            }}
            title={`Sorted by ${sortBy === 'updatedAt' ? 'Date Modified' : sortBy === 'createdAt' ? 'Date Created' : 'Title'}`}
          >
            <Clock size={13} />
          </button>
        </div>

        {/* Search Box */}
        <div className="search-box">
          <Search size={13} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button className="search-clear" onClick={() => setSearchQuery('')}>
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Notes Card List */}
      <div className="notelist-cards">
        {sortedNotes.length === 0 ? (
          <div className="quiet-empty-list">
            No notes
          </div>
        ) : (
          sortedNotes.map((note) => {
            const isActive = activeNoteId === note.id;
            const chunkCount = vectorChunkCountMap[note.id] || 0;
            const snippet = stripMarkdownForSnippet(note.content);

            return (
              <div
                key={note.id}
                className={`note-card ${isActive ? 'active' : ''}`}
                onClick={() => onSelectNote(note.id)}
              >
                <div className="note-card-header">
                  <span className="note-card-title">
                    {note.title || 'Untitled Note'}
                  </span>
                  {note.isPinned && (
                    <Pin size={11} className="note-card-pin" fill="currentColor" title="Pinned" />
                  )}
                </div>

                <p className="note-card-snippet">
                  {snippet || 'Empty note'}
                </p>

                <div className="note-card-meta">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <span>{formatDate(note.updatedAt)}</span>
                    {note.folderId && folderNameMap[note.folderId] && (
                      <>
                        <span style={{ opacity: 0.3 }}>·</span>
                        <span>{folderNameMap[note.folderId]}</span>
                      </>
                    )}
                  </div>

                  {chunkCount > 0 && (
                    <span>{chunkCount} {chunkCount === 1 ? 'chunk' : 'chunks'}</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
