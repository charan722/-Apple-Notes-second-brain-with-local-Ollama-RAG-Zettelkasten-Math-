// BacklinksPanel.jsx - Collapsible Bottom Drawer for Linked References & Unlinked Mentions
import React, { useState } from 'react';
import {
  Link2,
  ChevronDown,
  ChevronUp,
  FileText,
  Plus,
  ExternalLink,
  Sparkles,
  Layers
} from 'lucide-react';

export default function BacklinksPanel({
  activeNote,
  backlinks = [],
  unlinkedMentions = [],
  onSelectNote,
  onLinkifyMention
}) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState('linked'); // 'linked' | 'unlinked'

  if (!activeNote) return null;

  const totalLinked = backlinks.length;
  const totalUnlinked = unlinkedMentions.length;

  if (totalLinked === 0 && totalUnlinked === 0) {
    return null;
  }

  return (
    <div className={`backlinks-drawer ${isExpanded ? 'expanded' : 'collapsed'}`}>
      {/* Header Bar */}
      <div className="backlinks-header" onClick={() => setIsExpanded(!isExpanded)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Link2 size={13} color="#eab308" />
          <span className="backlinks-title">Zettelkasten Backlinks</span>
          <div className="backlinks-badges">
            <span className="backlinks-badge">
              {totalLinked} Linked Reference{totalLinked !== 1 ? 's' : ''}
            </span>
            {totalUnlinked > 0 && (
              <span className="backlinks-badge unlinked">
                {totalUnlinked} Unlinked Mention{totalUnlinked !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>

        <button className="icon-btn" title={isExpanded ? 'Collapse Drawer' : 'Expand Drawer'}>
          {isExpanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
      </div>

      {/* Drawer Body */}
      {isExpanded && (
        <div className="backlinks-body">
          {/* Sub Tabs */}
          <div className="backlinks-tabs">
            <button
              className={`backlinks-tab ${activeTab === 'linked' ? 'active' : ''}`}
              onClick={() => setActiveTab('linked')}
            >
              <span>Linked References ({totalLinked})</span>
            </button>
            <button
              className={`backlinks-tab ${activeTab === 'unlinked' ? 'active' : ''}`}
              onClick={() => setActiveTab('unlinked')}
            >
              <span>Unlinked Mentions ({totalUnlinked})</span>
            </button>
          </div>

          {/* Tab Content */}
          <div className="backlinks-list">
            {activeTab === 'linked' ? (
              totalLinked > 0 ? (
                backlinks.map((link, idx) => (
                  <div key={idx} className="backlink-card">
                    <div className="backlink-card-header">
                      <button
                        className="backlink-note-link"
                        onClick={() => onSelectNote(link.sourceNoteId)}
                      >
                        <FileText size={12} />
                        <span>{link.sourceNoteTitle}</span>
                        <ExternalLink size={10} style={{ opacity: 0.6 }} />
                      </button>
                    </div>
                    <div className="backlink-snippet">
                      "{link.snippet}"
                    </div>
                  </div>
                ))
              ) : (
                <div className="backlinks-empty">
                  No other notes link to this note with [[{activeNote.title}]].
                </div>
              )
            ) : (
              totalUnlinked > 0 ? (
                unlinkedMentions.map((mention, idx) => (
                  <div key={idx} className="backlink-card">
                    <div className="backlink-card-header">
                      <button
                        className="backlink-note-link"
                        onClick={() => onSelectNote(mention.sourceNoteId)}
                      >
                        <FileText size={12} />
                        <span>{mention.sourceNoteTitle}</span>
                      </button>
                      <button
                        className="linkify-btn"
                        onClick={() => onLinkifyMention(mention.sourceNoteId, activeNote.title)}
                        title="Convert mention to [[Wikilink]]"
                      >
                        <Plus size={11} />
                        <span>Linkify</span>
                      </button>
                    </div>
                    <div className="backlink-snippet">
                      "{mention.snippet}"
                    </div>
                  </div>
                ))
              ) : (
                <div className="backlinks-empty">
                  No unlinked mentions found across your notes.
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
