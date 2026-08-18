// Sidebar.jsx - Modern macOS Sidebar with Folders, Tags, Knowledge Graph, and Ingest Tools
import React, { useState } from 'react';
import {
  Folder,
  FolderPlus,
  Zap,
  Code,
  Compass,
  Cpu,
  User,
  Hash,
  Database,
  Settings,
  Sun,
  Moon,
  Plus,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sparkles,
  PanelLeftClose,
  ChevronDown,
  ChevronUp,
  Network,
  UploadCloud,
  Command,
  Download
} from 'lucide-react';

const FOLDER_ICONS = {
  Folder: Folder,
  Zap: Zap,
  Code: Code,
  Compass: Compass,
  Cpu: Cpu,
  User: User
};

export default function Sidebar({
  isOpen = true,
  onToggleSidebar,
  folders,
  activeFolderId,
  onSelectFolder,
  notes,
  activeTag,
  onSelectTag,
  onNewNote,
  onAddFolder,
  theme,
  onToggleTheme,
  ollamaStatus,
  vectorStore,
  onOpenVectorModal,
  onOpenSettings,
  isSyncingVectors,
  syncProgress,
  onOpenAIAssistant,
  onOpenGraph,
  onOpenIngest,
  onOpenCommandPalette
}) {
  const [newFolderName, setNewFolderName] = useState('');
  const [isAddingFolder, setIsAddingFolder] = useState(false);

  // Calculate note counts per folder
  const getNoteCount = (folderId) => {
    if (folderId === 'all') return notes.filter((n) => !n.isDeleted).length;
    return notes.filter(
      (n) =>
        !n.isDeleted &&
        (n.folderId || '').toLowerCase() === (folderId || '').toLowerCase()
    ).length;
  };

  // Collect tag frequency map across notes
  const tagFrequencyMap = React.useMemo(() => {
    const map = {};
    for (const note of notes) {
      if (!note.isDeleted && note.tags && Array.isArray(note.tags)) {
        for (const tag of note.tags) {
          map[tag] = (map[tag] || 0) + 1;
        }
      }
    }
    return map;
  }, [notes]);

  // Sort tags alphabetically for clean predictable visual alignment
  const sortedTags = React.useMemo(() => {
    return Object.keys(tagFrequencyMap).sort((a, b) => a.localeCompare(b));
  }, [tagFrequencyMap]);

  const [showAllTags, setShowAllTags] = useState(false);
  const visibleTags = showAllTags ? sortedTags : sortedTags.slice(0, 7);

  const handleCreateFolder = (e) => {
    e.preventDefault();
    if (newFolderName.trim()) {
      onAddFolder(newFolderName.trim());
      setNewFolderName('');
      setIsAddingFolder(false);
    }
  };

  return (
    <aside className={`sidebar ${isOpen ? '' : 'collapsed'}`}>
      {/* Brand Header */}
      <div className="sidebar-header">
        <div className="brand-badge">
          <button
            className="icon-btn"
            onClick={onToggleSidebar}
            title="Collapse Sidebar"
            style={{ padding: '2px' }}
          >
            <PanelLeftClose size={15} />
          </button>
          <div className="brand-text">
            <h1>Notes</h1>
          </div>
        </div>

        <div className="sidebar-footer-actions">
          <button
            className="icon-btn"
            onClick={onOpenCommandPalette}
            title="Command Palette (Ctrl+K)"
            style={{ fontSize: '11px', gap: '3px' }}
          >
            <Command size={14} />
          </button>
          <button
            className="icon-btn"
            onClick={onNewNote}
            title="New Note (Ctrl+N)"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>

      {/* Main Navigation Scroll Area */}
      <div className="sidebar-scroll">
        {/* Quick Tools Section */}
        <div>
          <div className="sidebar-section-title">
            <span>Tools</span>
          </div>
          <div className="sidebar-quick-tools">
            <button
              className="quick-tool-btn"
              onClick={onOpenGraph}
              title="Interactive 2D Force-Directed Knowledge Graph"
            >
              <Network size={13} color="#eab308" />
              <span>Knowledge Graph</span>
            </button>
            <button
              className="quick-tool-btn"
              onClick={onOpenIngest}
              title="Ingest Web URL or Upload Markdown/Documents"
            >
              <UploadCloud size={13} color="#3b82f6" />
              <span>Ingest URL / Docs</span>
            </button>
          </div>
        </div>

        {/* Folders Section */}
        <div>
          <div className="sidebar-section-title">
            <span>Folders</span>
            <button
              className="icon-btn"
              onClick={() => setIsAddingFolder(!isAddingFolder)}
              title="Add New Folder"
            >
              <FolderPlus size={13} />
            </button>
          </div>

          {isAddingFolder && (
            <form onSubmit={handleCreateFolder} style={{ padding: '4px 6px', display: 'flex', gap: '4px' }}>
              <input
                type="text"
                className="search-input"
                placeholder="Folder name..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                autoFocus
                style={{ padding: '4px 8px', fontSize: '11px' }}
              />
              <button type="submit" className="icon-btn" style={{ padding: '4px' }}>
                <Plus size={12} />
              </button>
            </form>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', marginTop: '2px' }}>
            {folders.map((folder) => {
              const IconComponent = FOLDER_ICONS[folder.icon] || Folder;
              const isActive = activeFolderId === folder.id;
              const count = getNoteCount(folder.id);

              return (
                <div
                  key={folder.id}
                  className={`nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => onSelectFolder(folder.id)}
                >
                  <div className="nav-item-left">
                    <IconComponent size={14} />
                    <span>{folder.name}</span>
                  </div>
                  {count > 0 && <span className="nav-badge">{count}</span>}
                </div>
              );
            })}
          </div>
        </div>

        {/* Tags Section */}
        {sortedTags.length > 0 && (
          <div>
            <div className="sidebar-section-title">
              <span>Tags</span>
              {activeTag && (
                <button
                  className="icon-btn"
                  style={{ fontSize: '10px', padding: '0 2px' }}
                  onClick={() => onSelectTag(null)}
                >
                  Clear
                </button>
              )}
            </div>

            <div className="tag-cloud">
              {visibleTags.map((tag) => {
                const isSelected = activeTag === tag;
                const count = tagFrequencyMap[tag] || 1;
                return (
                  <button
                    key={tag}
                    className={`tag-pill ${isSelected ? 'active' : ''}`}
                    onClick={() => onSelectTag(isSelected ? null : tag)}
                    title={`${count} note${count === 1 ? '' : 's'} with #${tag}`}
                  >
                    <span>#{tag}</span>
                    {count >= 3 && <span className="tag-count">{count}</span>}
                  </button>
                );
              })}
            </div>

            {sortedTags.length > 7 && (
              <button
                className="tag-expand-btn"
                onClick={() => setShowAllTags(!showAllTags)}
                title={showAllTags ? 'Show fewer tags' : 'Show all tags'}
              >
                <span>{showAllTags ? 'Show less' : `+${sortedTags.length - 7} more`}</span>
                {showAllTags ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Merged Single Status Line & Footer Controls */}
      <div className="sidebar-footer">
        {/* Single Compact Status Line */}
        <div
          className="merged-status-line"
          onClick={onOpenVectorModal}
          title="Click to view Vector Embeddings Inspector"
        >
          <div className={`status-dot ${ollamaStatus.online ? (isSyncingVectors ? 'syncing' : '') : 'offline'}`} />
          <span>
            {isSyncingVectors
              ? `Syncing (${syncProgress}%)...`
              : ollamaStatus.online
              ? `${vectorStore.length} chunks indexed`
              : 'Ollama Offline'}
          </span>
        </div>

        {/* Footer Actions Group with Distinct Hover States */}
        <div className="sidebar-footer-actions">
          <button
            className="icon-btn footer-action-btn"
            onClick={onOpenVectorModal}
            title="Inspect Vector Store"
          >
            <Sparkles size={13} />
          </button>
          <button
            className="icon-btn footer-action-btn"
            onClick={onToggleTheme}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          >
            {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
          </button>
          <button
            className="icon-btn footer-action-btn"
            onClick={onOpenSettings}
            title="Ollama & App Settings"
          >
            <Settings size={13} />
          </button>
        </div>
      </div>
    </aside>
  );
}
