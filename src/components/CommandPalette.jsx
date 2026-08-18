// CommandPalette.jsx - Global Spotlight Command & Notes Palette (Ctrl+K)
import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  FileText,
  Plus,
  Network,
  Download,
  UploadCloud,
  Moon,
  Sun,
  Bot,
  Sparkles,
  Maximize2,
  SplitSquareHorizontal,
  Folder,
  Layers,
  ArrowRight
} from 'lucide-react';

export default function CommandPalette({
  isOpen,
  onClose,
  notes = [],
  folders = [],
  ollamaModels = [],
  selectedModel,
  onSelectModel,
  theme,
  onToggleTheme,
  onSelectNote,
  onNewNote,
  onOpenGraph,
  onOpenIngest,
  onExportZip,
  onSetSplitView,
  onSetFocusMode
}) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // System Commands
  const systemCommands = [
    {
      id: 'cmd_new_note',
      title: 'New Note',
      category: 'Actions',
      icon: Plus,
      action: () => { onNewNote(); onClose(); }
    },
    {
      id: 'cmd_open_graph',
      title: 'Open 2D Knowledge Graph',
      category: 'Views',
      icon: Network,
      action: () => { onOpenGraph(); onClose(); }
    },
    {
      id: 'cmd_ingest_url',
      title: 'Ingest Web URL / Document',
      category: 'Actions',
      icon: UploadCloud,
      action: () => { onOpenIngest(); onClose(); }
    },
    {
      id: 'cmd_split_view',
      title: 'Toggle Split View (Note + AI)',
      category: 'Views',
      icon: SplitSquareHorizontal,
      action: () => { onSetSplitView(); onClose(); }
    },
    {
      id: 'cmd_focus_mode',
      title: 'Toggle Focus Mode',
      category: 'Views',
      icon: Maximize2,
      action: () => { onSetFocusMode(); onClose(); }
    },
    {
      id: 'cmd_toggle_theme',
      title: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`,
      category: 'Settings',
      icon: theme === 'dark' ? Sun : Moon,
      action: () => { onToggleTheme(); onClose(); }
    },
    {
      id: 'cmd_export_zip',
      title: 'Export Workspace as ZIP (.md files)',
      category: 'Export',
      icon: Download,
      action: () => { onExportZip(); onClose(); }
    }
  ];

  // Filter notes & commands
  const filteredNotes = notes
    .filter(n => !n.isDeleted && n.title)
    .filter(n => !query || n.title.toLowerCase().includes(query.toLowerCase()) || (n.tags && n.tags.some(t => t.toLowerCase().includes(query.toLowerCase()))))
    .slice(0, 6)
    .map(n => ({
      id: n.id,
      title: n.title,
      category: 'Notes',
      icon: FileText,
      folderId: n.folderId,
      tags: n.tags,
      action: () => { onSelectNote(n.id); onClose(); }
    }));

  const filteredCommands = systemCommands.filter(
    cmd => !query || cmd.title.toLowerCase().includes(query.toLowerCase()) || cmd.category.toLowerCase().includes(query.toLowerCase())
  );

  const allItems = [...filteredNotes, ...filteredCommands];

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isOpen) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % Math.max(1, allItems.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + allItems.length) % Math.max(1, allItems.length));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (allItems[selectedIndex]) {
          allItems[selectedIndex].action();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, allItems, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="command-palette-card" onClick={(e) => e.stopPropagation()}>
        {/* Search Bar */}
        <div className="command-palette-header">
          <Search size={16} className="command-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="command-search-input"
            placeholder="Type a command or search notes..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
          />
          <kbd className="command-kbd">Esc</kbd>
        </div>

        {/* Results List */}
        <div className="command-results-list">
          {allItems.length > 0 ? (
            allItems.map((item, index) => {
              const Icon = item.icon;
              const isSelected = index === selectedIndex;

              return (
                <div
                  key={item.id}
                  className={`command-item ${isSelected ? 'selected' : ''}`}
                  onClick={item.action}
                  onMouseEnter={() => setSelectedIndex(index)}
                >
                  <div className="command-item-left">
                    <div className="command-item-icon">
                      <Icon size={14} />
                    </div>
                    <span className="command-item-title">{item.title}</span>
                  </div>

                  <div className="command-item-right">
                    <span className="command-category-pill">{item.category}</span>
                    {isSelected && <ArrowRight size={12} className="command-select-arrow" />}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="command-empty">No matching notes or commands found.</div>
          )}
        </div>

        {/* Footer info */}
        <div className="command-palette-footer">
          <div style={{ display: 'flex', gap: '12px' }}>
            <span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span>
            <span><kbd>↵</kbd> Select</span>
            <span><kbd>Esc</kbd> Close</span>
          </div>
          <div>
            <span style={{ color: 'var(--text-tertiary)' }}>Model: </span>
            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{selectedModel}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
