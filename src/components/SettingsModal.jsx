import React, { useState } from 'react';
import {
  Settings,
  X,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  Trash2,
  Cpu,
  Database
} from 'lucide-react';
import { checkOllamaHealth } from '../services/ollamaService';

export default function SettingsModal({
  isOpen,
  onClose,
  ollamaStatus,
  onRefreshOllama,
  selectedModel,
  onSelectModel,
  onResetSampleNotes,
  onClearVectorCache
}) {
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  if (!isOpen) return null;

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    const health = await checkOllamaHealth();
    setIsTesting(false);
    setTestResult(health);
    onRefreshOllama();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Settings size={18} color="var(--accent-primary)" />
            <h3 className="modal-title">Settings & Ollama Configuration</h3>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="modal-body">
          {/* Ollama Runtime Section */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="sidebar-section-title" style={{ padding: 0 }}>
              <span>Ollama Runtime Connection</span>
            </div>

            <div
              style={{
                padding: '12px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div className={`status-dot ${ollamaStatus.online ? '' : 'offline'}`} />
                  <span>{ollamaStatus.online ? 'Connected to Local Ollama' : 'Ollama Unreachable'}</span>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                  Host: <code>http://localhost:11434</code> (Proxied via <code>/ollama</code>)
                </div>
              </div>

              <button
                className="btn btn-secondary"
                style={{ padding: '6px 12px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                onClick={handleTestConnection}
                disabled={isTesting}
              >
                <RefreshCw size={12} className={isTesting ? 'spin-animation' : ''} />
                <span>{isTesting ? 'Testing...' : 'Test Health'}</span>
              </button>
            </div>

            {testResult && (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: 'var(--radius-xs)',
                  fontSize: '11px',
                  backgroundColor: testResult.online ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                  color: testResult.online ? '#22c55e' : '#ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                {testResult.online ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                <span>
                  {testResult.online
                    ? `Connected! Found models: ${testResult.models.join(', ')}`
                    : `Connection error: ${testResult.error}`}
                </span>
              </div>
            )}
          </div>

          {/* Model Selection Section */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="sidebar-section-title" style={{ padding: 0 }}>
              <span>Models Configuration</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div className="control-row">
                <div>
                  <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>Embedding Model</div>
                  <div style={{ fontSize: '10px', color: 'var(--text-tertiary)' }}>Generates 768-dim semantic vectors</div>
                </div>
                <input
                  type="text"
                  className="search-input"
                  value="nomic-embed-text"
                  readOnly
                  style={{ width: '160px', padding: '4px 8px', fontSize: '11px' }}
                />
              </div>

              <div className="control-row">
                <div>
                  <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>Default Inference LLM</div>
                  <div style={{ fontSize: '10px', color: 'var(--text-tertiary)' }}>Generates RAG streaming responses</div>
                </div>
                <select
                  className="select-input"
                  value={selectedModel}
                  onChange={(e) => onSelectModel(e.target.value)}
                  style={{ width: '160px' }}
                >
                  {ollamaStatus.models?.length > 0 ? (
                    ollamaStatus.models
                      .filter((m) => !m.includes('embed'))
                      .map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))
                  ) : (
                    <option value="qwen2.5-coder:7b">qwen2.5-coder:7b</option>
                  )}
                </select>
              </div>
            </div>
          </div>

          {/* Data & Storage Management Section */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="sidebar-section-title" style={{ padding: 0 }}>
              <span>Data Management</span>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                className="btn btn-secondary"
                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '11px' }}
                onClick={onResetSampleNotes}
              >
                <RotateCcw size={12} />
                <span>Reload Sample Notes</span>
              </button>

              <button
                className="btn btn-secondary"
                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '11px', color: '#ef4444' }}
                onClick={onClearVectorCache}
              >
                <Trash2 size={12} />
                <span>Clear Vector Cache</span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
