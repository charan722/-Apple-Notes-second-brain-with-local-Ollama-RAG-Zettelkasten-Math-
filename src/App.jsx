// App.jsx - Root Application Controller
import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from './components/Sidebar';
import NotesList from './components/NotesList';
import Editor from './components/Editor';
import AIAssistant from './components/AIAssistant';
import VectorStatsModal from './components/VectorStatsModal';
import SettingsModal from './components/SettingsModal';
import GraphView from './components/GraphView';
import CommandPalette from './components/CommandPalette';
import IngestModal from './components/IngestModal';
import Toast from './components/Toast';

import {
  loadNotesFromStorage,
  saveNotesToStorage,
  loadVectorsFromStorage,
  saveVectorsToStorage,
  loadFoldersFromStorage,
  saveFoldersToStorage,
  INITIAL_SAMPLE_NOTES,
  DEFAULT_FOLDERS
} from './services/storageService';

import { checkOllamaHealth } from './services/ollamaService';
import { syncVectorStore } from './services/ragService';
import { exportWorkspaceAsZip } from './services/localFileService';

export default function App() {
  const [notes, setNotes] = useState([]);
  const [activeNoteId, setActiveNoteId] = useState(null);
  const [folders, setFolders] = useState(DEFAULT_FOLDERS);
  const [activeFolderId, setActiveFolderId] = useState('all');
  const [activeTag, setActiveTag] = useState(null);

  const [vectorStore, setVectorStore] = useState([]);
  const [isSyncingVectors, setIsSyncingVectors] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);

  const [ollamaStatus, setOllamaStatus] = useState({ online: false, models: [] });
  const [selectedModel, setSelectedModel] = useState('qwen2.5-coder:7b');

  const [theme, setTheme] = useState('dark');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isNotesListOpen, setIsNotesListOpen] = useState(true);
  const [isAIAssistantOpen, setIsAIAssistantOpen] = useState(false);
  const [aiViewMode, setAiViewMode] = useState('drawer'); // 'drawer', 'split', 'fullscreen'

  // Modals & Panels State
  const [isVectorModalOpen, setIsVectorModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGraphOpen, setIsGraphOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isIngestOpen, setIsIngestOpen] = useState(false);
  const [targetCitation, setTargetCitation] = useState(null);

  const [toasts, setToasts] = useState([]);
  const syncTimeoutRef = useRef(null);

  // Layout View Mode switchers
  const toggleSidebar = () => setIsSidebarOpen((prev) => !prev);
  const toggleNotesList = () => setIsNotesListOpen((prev) => !prev);
  const toggleAIAssistant = () => {
    setIsAIAssistantOpen((prev) => !prev);
    if (!isAIAssistantOpen && aiViewMode === 'fullscreen') {
      setAiViewMode('drawer');
    }
  };

  // Switch to Focus Mode (Note full screen)
  const setFocusMode = () => {
    setIsSidebarOpen(false);
    setIsNotesListOpen(false);
    setIsAIAssistantOpen(false);
    setAiViewMode('drawer');
    addToast('Focus Mode: Full screen note editor', 'info');
  };

  // Switch to Split View (Note + AI 50/50)
  const setSplitView = () => {
    setIsSidebarOpen(false);
    setIsNotesListOpen(false);
    setIsAIAssistantOpen(true);
    setAiViewMode('split');
    addToast('Split View: Note and AI side-by-side', 'info');
  };

  // Switch to Fullscreen AI Mode
  const setAIFullscreen = () => {
    setIsSidebarOpen(false);
    setIsNotesListOpen(false);
    setIsAIAssistantOpen(true);
    setAiViewMode('fullscreen');
    addToast('AI Full Screen Mode', 'info');
  };

  // Reset to Standard 3-Pane View
  const setStandardView = () => {
    setIsSidebarOpen(true);
    setIsNotesListOpen(true);
    setIsAIAssistantOpen(false);
    setAiViewMode('drawer');
  };

  // Helper for toasts
  const addToast = (message, type = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // 1. Initial Load: Notes, Folders, Vectors, and Ollama Connection
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);

    async function initialize() {
      // Load folders
      const storedFolders = await loadFoldersFromStorage();
      setFolders(storedFolders);

      // Load notes
      const storedNotes = await loadNotesFromStorage();
      setNotes(storedNotes);
      if (storedNotes.length > 0) {
        setActiveNoteId(storedNotes[0].id);
      }

      // Load cached vectors
      const cachedVectors = await loadVectorsFromStorage();
      setVectorStore(cachedVectors);

      // Check Ollama status
      const health = await checkOllamaHealth();
      setOllamaStatus(health);
      if (health.online) {
        const generationModels = (health.models || []).filter((m) => !m.includes('embed'));
        if (generationModels.length > 0) {
          // Prioritize second-brain model if available
          const secondBrainModel = generationModels.find(m => m.includes('second-brain'));
          setSelectedModel(secondBrainModel || generationModels[0]);
        }
        addToast(`Connected to Ollama (${health.models.length} models ready)`, 'success');
      } else {
        addToast('Ollama is not responding on localhost:11434', 'error');
      }
    }

    initialize();
  }, []);

  // Sync theme changes
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Periodic health check
  const refreshOllamaHealth = useCallback(async () => {
    const health = await checkOllamaHealth();
    setOllamaStatus(health);
    return health;
  }, []);

  // 2. Debounced Vector Store Indexing whenever notes change
  const triggerVectorSync = useCallback(
    async (currentNotes, currentVectorStore) => {
      if (isSyncingVectors) return;
      setIsSyncingVectors(true);
      setSyncProgress(0);

      try {
        const updatedStore = await syncVectorStore(
          currentNotes,
          currentVectorStore,
          (percent) => {
            setSyncProgress(percent);
          }
        );

        setVectorStore(updatedStore);
        saveVectorsToStorage(updatedStore);
      } catch (err) {
        console.error('Vector sync error:', err);
      } finally {
        setIsSyncingVectors(false);
      }
    },
    [isSyncingVectors]
  );

  // Trigger sync on note updates with 1.2s debounce
  useEffect(() => {
    if (notes.length === 0) return;

    if (syncTimeoutRef.current) {
      clearTimeout(syncTimeoutRef.current);
    }

    syncTimeoutRef.current = setTimeout(() => {
      triggerVectorSync(notes, vectorStore);
    }, 1200);

    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, [notes]);

  // Handle Note Selection (Supports rich citation navigation)
  const handleSelectNoteWithCitation = (noteId, citationMeta = null) => {
    setActiveNoteId(noteId);
    if (citationMeta) {
      setTargetCitation(citationMeta);
    }
  };

  const activeNote = notes.find((n) => n.id === activeNoteId) || null;

  // Create New Note
  const handleNewNote = () => {
    const newNote = {
      id: `note_${Date.now()}`,
      title: 'Untitled Note',
      folderId: activeFolderId === 'all' ? 'quick' : activeFolderId,
      tags: activeTag ? [activeTag] : [],
      isPinned: false,
      isDeleted: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      content: ''
    };

    const updatedNotes = [newNote, ...notes];
    setNotes(updatedNotes);
    saveNotesToStorage(updatedNotes);
    setActiveNoteId(newNote.id);
    addToast('New note created', 'success');
  };

  // Ingest completed note (from IngestModal)
  const handleIngestComplete = async (newNote) => {
    const updatedNotes = [newNote, ...notes];
    setNotes(updatedNotes);
    saveNotesToStorage(updatedNotes);
    setActiveNoteId(newNote.id);
    addToast(`"${newNote.title}" ingested and indexed!`, 'success');
    await triggerVectorSync(updatedNotes, vectorStore);
  };

  // Update Note
  const handleUpdateNote = (updatedNote) => {
    const exists = notes.some(n => n.id === updatedNote.id);
    let updatedNotes;
    if (exists) {
      updatedNotes = notes.map((n) => (n.id === updatedNote.id ? updatedNote : n));
    } else {
      updatedNotes = [updatedNote, ...notes];
    }
    setNotes(updatedNotes);
    saveNotesToStorage(updatedNotes);
    triggerVectorSync(updatedNotes, vectorStore);
  };

  // Delete Note
  const handleDeleteNote = (noteId) => {
    const updatedNotes = notes.filter((n) => n.id !== noteId);
    setNotes(updatedNotes);
    saveNotesToStorage(updatedNotes);

    // Clean vector store
    const updatedVectors = vectorStore.filter((v) => v.noteId !== noteId);
    setVectorStore(updatedVectors);
    saveVectorsToStorage(updatedVectors);

    if (activeNoteId === noteId) {
      setActiveNoteId(updatedNotes.length > 0 ? updatedNotes[0].id : null);
    }
    addToast('Note deleted', 'info');
  };

  // Toggle Pin
  const handleTogglePin = (noteId) => {
    const updatedNotes = notes.map((n) =>
      n.id === noteId ? { ...n, isPinned: !n.isPinned, updatedAt: new Date().toISOString() } : n
    );
    setNotes(updatedNotes);
    saveNotesToStorage(updatedNotes);
  };

  // Duplicate Note
  const handleDuplicateNote = (noteId) => {
    const target = notes.find((n) => n.id === noteId);
    if (!target) return;

    const dup = {
      ...target,
      id: `note_${Date.now()}`,
      title: `${target.title || 'Untitled'} (Copy)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const updatedNotes = [dup, ...notes];
    setNotes(updatedNotes);
    saveNotesToStorage(updatedNotes);
    setActiveNoteId(dup.id);
    addToast('Note duplicated', 'success');
  };

  // Add Folder
  const handleAddFolder = (name) => {
    const newFolder = {
      id: `folder_${Date.now()}`,
      name,
      icon: 'Folder',
      system: false
    };
    const updated = [...folders, newFolder];
    setFolders(updated);
    saveFoldersToStorage(updated);
    setActiveFolderId(newFolder.id);
    addToast(`Folder "${name}" created`, 'success');
  };

  // Export Workspace as ZIP
  const handleExportWorkspace = () => {
    exportWorkspaceAsZip(notes, folders);
    addToast('Exporting workspace notes as ZIP...', 'info');
  };

  // Force Re-Index All Notes
  const handleForceReindex = async () => {
    addToast('Starting full vector store re-indexing...', 'info');
    await triggerVectorSync(notes, []);
    addToast('Vector store re-indexed successfully!', 'success');
  };

  // Reset to Sample Notes
  const handleResetSampleNotes = () => {
    setNotes(INITIAL_SAMPLE_NOTES);
    saveNotesToStorage(INITIAL_SAMPLE_NOTES);
    setActiveNoteId(INITIAL_SAMPLE_NOTES[0].id);
    setVectorStore([]);
    saveVectorsToStorage([]);
    triggerVectorSync(INITIAL_SAMPLE_NOTES, []);
    addToast('Sample notes restored and indexed', 'success');
    setIsSettingsOpen(false);
  };

  // Clear Vector Cache
  const handleClearVectorCache = () => {
    setVectorStore([]);
    saveVectorsToStorage([]);
    addToast('Vector cache cleared', 'info');
  };

  // Insert AI text into active note
  const handleInsertTextIntoNote = (textToInsert) => {
    if (!activeNote) return;
    const newContent = (activeNote.content || '') + textToInsert;
    handleUpdateNote({
      ...activeNote,
      content: newContent,
      updatedAt: new Date().toISOString()
    });
    addToast('Inserted response into active note', 'success');
  };

  // Second Brain: Save AI Response as New Structured Note
  const handleCreateNoteFromAI = ({ title, content, folderId = '00-inbox' }) => {
    // Determine folder
    let targetFolder = folderId;
    if (!folders.some(f => f.id === targetFolder)) {
      targetFolder = 'quick';
    }

    const newNote = {
      id: `note_${Date.now()}`,
      title: title || 'Captured Note',
      folderId: targetFolder,
      tags: ['SecondBrain', 'Captured'],
      isPinned: false,
      isDeleted: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      content: content || ''
    };

    const updatedNotes = [newNote, ...notes];
    setNotes(updatedNotes);
    saveNotesToStorage(updatedNotes);
    setActiveNoteId(newNote.id);
    triggerVectorSync(updatedNotes, vectorStore);
    addToast(`Saved as new note: "${newNote.title}"`, 'success');
  };

  // Second Brain: Add task to Upcoming.md tracker
  const handleAddToUpcoming = (taskLine) => {
    if (!taskLine || !taskLine.trim()) return;
    const cleanTask = taskLine.trim();

    let upcomingNote = notes.find(n => n.title.toLowerCase() === 'upcoming' || n.title.toLowerCase() === 'upcoming.md');
    if (upcomingNote) {
      const existingContent = upcomingNote.content || '';
      // Deduplicate: check if this task is already listed
      if (existingContent.includes(cleanTask)) {
        return;
      }
      const updatedContent = `${existingContent}\n${cleanTask}`.trim();
      handleUpdateNote({
        ...upcomingNote,
        content: updatedContent,
        updatedAt: new Date().toISOString()
      });
      addToast('Added deadline to Upcoming.md', 'success');
    } else {
      const newNote = {
        id: `note_${Date.now()}`,
        title: 'Upcoming.md',
        folderId: 'all',
        tags: ['Tracker', 'Deadlines', 'SecondBrain', 'Upcoming'],
        isPinned: true,
        isDeleted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        content: `# Upcoming Deadlines & Tracker\n\n## ${new Date().getFullYear()}\n${cleanTask}`
      };
      const updatedNotes = [newNote, ...notes];
      setNotes(updatedNotes);
      saveNotesToStorage(updatedNotes);
      triggerVectorSync(updatedNotes, vectorStore);
      addToast('Created Upcoming.md with new deadline', 'success');
    }
  };

  // Global Keyboard Shortcuts (Ctrl+K for Command Palette, Ctrl+N for New Note, Ctrl+G for Graph)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewNote();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setIsGraphOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [notes, activeFolderId, activeTag]);

  // Count vectors for active note
  const activeNoteChunksCount = activeNote
    ? vectorStore.filter((v) => v.noteId === activeNote.id).length
    : 0;

  return (
    <div className="app-container">
      {/* 1. Left Sidebar */}
      <Sidebar
        isOpen={isSidebarOpen}
        onToggleSidebar={toggleSidebar}
        folders={folders}
        activeFolderId={activeFolderId}
        onSelectFolder={(id) => {
          setActiveFolderId(id);
          setActiveTag(null);
        }}
        notes={notes}
        activeTag={activeTag}
        onSelectTag={(tag) => {
          setActiveTag(tag);
          setActiveFolderId('all');
        }}
        onNewNote={handleNewNote}
        onAddFolder={handleAddFolder}
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        ollamaStatus={ollamaStatus}
        vectorStore={vectorStore}
        onOpenVectorModal={() => setIsVectorModalOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        isSyncingVectors={isSyncingVectors}
        syncProgress={syncProgress}
        onOpenAIAssistant={toggleAIAssistant}
        onOpenGraph={() => setIsGraphOpen(true)}
        onOpenIngest={() => setIsIngestOpen(true)}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
      />

      {/* 2. Middle Notes List */}
      <NotesList
        isOpen={isNotesListOpen}
        onToggleNotesList={toggleNotesList}
        notes={notes}
        activeNoteId={activeNoteId}
        onSelectNote={(id) => setActiveNoteId(id)}
        activeFolderId={activeFolderId}
        folders={folders}
        activeTag={activeTag}
        onDeleteNote={handleDeleteNote}
        onTogglePin={handleTogglePin}
        onDuplicateNote={handleDuplicateNote}
        vectorStore={vectorStore}
      />

      {/* 3. Main Content Editor */}
      {aiViewMode !== 'fullscreen' && (
        <Editor
          note={activeNote}
          notes={notes}
          onUpdateNote={handleUpdateNote}
          onDeleteNote={handleDeleteNote}
          onTogglePin={handleTogglePin}
          onDuplicateNote={handleDuplicateNote}
          onSelectNote={handleSelectNoteWithCitation}
          folders={folders}
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={toggleSidebar}
          isNotesListOpen={isNotesListOpen}
          onToggleNotesList={toggleNotesList}
          isAIAssistantOpen={isAIAssistantOpen}
          onToggleAIAssistant={toggleAIAssistant}
          aiViewMode={aiViewMode}
          onSetFocusMode={setFocusMode}
          onSetSplitView={setSplitView}
          onSetStandardView={setStandardView}
          onSetAIFullscreen={setAIFullscreen}
          onOpenGraph={() => setIsGraphOpen(true)}
          selectedModel={selectedModel}
          vectorChunksCount={activeNoteChunksCount}
          isSyncing={isSyncingVectors}
          syncProgress={syncProgress}
          targetCitation={targetCitation}
        />
      )}

      {/* 4. Apple Intelligence Assistant */}
      <AIAssistant
        isOpen={isAIAssistantOpen}
        viewMode={aiViewMode}
        onSetViewMode={setAiViewMode}
        onClose={() => {
          setIsAIAssistantOpen(false);
          setAiViewMode('drawer');
        }}
        notes={notes}
        activeNote={activeNote}
        activeFolderId={activeFolderId}
        folders={folders}
        vectorStore={vectorStore}
        ollamaModels={ollamaStatus.models || []}
        selectedModel={selectedModel}
        onSelectModel={(m) => setSelectedModel(m)}
        onSelectNote={handleSelectNoteWithCitation}
        onInsertTextIntoNote={handleInsertTextIntoNote}
        onCreateNoteFromAI={handleCreateNoteFromAI}
        onAddToUpcoming={handleAddToUpcoming}
      />

      {/* 5. 2D Interactive Force-Directed Knowledge Graph */}
      <GraphView
        isOpen={isGraphOpen}
        onClose={() => setIsGraphOpen(false)}
        notes={notes}
        folders={folders}
        activeNoteId={activeNoteId}
        onSelectNote={(id) => {
          setActiveNoteId(id);
          setIsGraphOpen(false);
        }}
      />

      {/* 6. Spotlight Command Palette (Ctrl+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        notes={notes}
        folders={folders}
        ollamaModels={ollamaStatus.models || []}
        selectedModel={selectedModel}
        onSelectModel={(m) => setSelectedModel(m)}
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onSelectNote={(id) => setActiveNoteId(id)}
        onNewNote={handleNewNote}
        onOpenGraph={() => setIsGraphOpen(true)}
        onOpenIngest={() => setIsIngestOpen(true)}
        onExportZip={handleExportWorkspace}
        onSetSplitView={setSplitView}
        onSetFocusMode={setFocusMode}
      />

      {/* 7. Automated Web URL & Document Ingest Modal */}
      <IngestModal
        isOpen={isIngestOpen}
        onClose={() => setIsIngestOpen(false)}
        folders={folders}
        onIngestComplete={handleIngestComplete}
      />

      {/* 8. Vector Store Inspector Modal */}
      <VectorStatsModal
        isOpen={isVectorModalOpen}
        onClose={() => setIsVectorModalOpen(false)}
        vectorStore={vectorStore}
        notes={notes}
        onForceReindex={handleForceReindex}
        isSyncing={isSyncingVectors}
        syncProgress={syncProgress}
      />

      {/* 9. Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        ollamaStatus={ollamaStatus}
        onRefreshOllama={refreshOllamaHealth}
        selectedModel={selectedModel}
        onSelectModel={(m) => setSelectedModel(m)}
        onResetSampleNotes={handleResetSampleNotes}
        onClearVectorCache={handleClearVectorCache}
      />

      {/* 10. Toast Notifications */}
      <Toast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
