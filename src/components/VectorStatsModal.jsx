import React, { useState } from 'react';
import {
  Database,
  X,
  RefreshCw,
  Search,
  CheckCircle2,
  Cpu,
  Layers,
  Sparkles
} from 'lucide-react';

export default function VectorStatsModal({
  isOpen,
  onClose,
  vectorStore = [],
  notes = [],
  onForceReindex,
  isSyncing,
  syncProgress
}) {
  const [filterQuery, setFilterQuery] = useState('');

  if (!isOpen) return null;

  const filteredChunks = vectorStore.filter((chunk) => {
    if (!filterQuery) return true;
    const q = filterQuery.toLowerCase();
    return (
      (chunk.noteTitle || '').toLowerCase().includes(q) ||
      (chunk.text || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: '640px' }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Database size={18} color="var(--accent-primary)" />
            <h3 className="modal-title">Vector Store & Embeddings Inspector</h3>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="modal-body">
          {/* Summary Stats Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '10px'
            }}
          >
            <div
              style={{
                padding: '12px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Total Chunks</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
                {vectorStore.length}
              </div>
            </div>

            <div
              style={{
                padding: '12px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Embedding Dimensions</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--accent-primary)', marginTop: '4px' }}>
                768d
              </div>
            </div>

            <div
              style={{
                padding: '12px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Embedding Model</div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', marginTop: '6px' }}>
                nomic-embed-text
              </div>
            </div>
          </div>

          {/* Sync Progress Banner */}
          {isSyncing && (
            <div
              style={{
                padding: '12px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--accent-subtle)',
                border: '1px solid var(--accent-primary)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', fontWeight: 600, color: 'var(--accent-primary)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <RefreshCw size={13} className="spin-animation" />
                  <span>Computing Vector Embeddings via Ollama...</span>
                </div>
                <span>{syncProgress}%</span>
              </div>
              <div style={{ width: '100%', height: '6px', backgroundColor: 'var(--bg-input)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                <div style={{ width: `${syncProgress}%`, height: '100%', backgroundColor: 'var(--accent-primary)', transition: 'width 0.2s ease' }} />
              </div>
            </div>
          )}

          {/* Search Chunks Bar */}
          <div className="search-box">
            <Search size={14} className="search-icon" />
            <input
              type="text"
              className="search-input"
              placeholder="Search indexed vector chunks..."
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
            />
          </div>

          {/* Chunks List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '300px', overflowY: 'auto' }}>
            {filteredChunks.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-tertiary)', fontSize: '12px' }}>
                No vector chunks match your filter
              </div>
            ) : (
              filteredChunks.map((chunk) => {
                const vectorPreview = chunk.vector
                  ? `[${chunk.vector.slice(0, 5).map((n) => n.toFixed(4)).join(', ')}, ... (${chunk.vector.length} dims)]`
                  : '[0, 0, 0, ...]';

                return (
                  <div key={chunk.id} className="vector-chunk-item">
                    <div className="chunk-meta">
                      <span style={{ fontWeight: 600, color: 'var(--accent-primary)' }}>
                        {chunk.noteTitle} (Chunk #{chunk.chunkIndex + 1})
                      </span>
                      <span>Hash: {chunk.chunkHash}</span>
                    </div>

                    <div style={{ color: 'var(--text-secondary)', fontSize: '12px', lineHeight: 1.4 }}>
                      "{chunk.text}"
                    </div>

                    <div className="vector-preview">
                      Vector: {vectorPreview}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button
            className="btn btn-secondary"
            onClick={onForceReindex}
            disabled={isSyncing}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={13} className={isSyncing ? 'spin-animation' : ''} />
            <span>Re-Index All Notes</span>
          </button>
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
