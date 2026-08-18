// TextSelectionToolbar.jsx - Floating Selection Context Menu for Agentic AI Actions
import React, { useState } from 'react';
import {
  Sparkles,
  Wand2,
  Table,
  HelpCircle,
  BookOpen,
  ListFilter,
  Check,
  X,
  Loader2
} from 'lucide-react';
import { transformSelectedText } from '../services/ollamaService';

export default function TextSelectionToolbar({
  position = { top: 0, left: 0 },
  selectedText = '',
  selectedModel = 'qwen2.5-coder:7b',
  onApplyTransformation,
  onClose
}) {
  const [loadingAction, setLoadingAction] = useState(null);
  const [resultText, setResultText] = useState('');
  const [showResultModal, setShowResultModal] = useState(false);

  if (!selectedText || !selectedText.trim()) return null;

  const handleAction = async (actionKey) => {
    setLoadingAction(actionKey);
    setResultText('');
    setShowResultModal(true);

    try {
      let accumulated = '';
      await transformSelectedText({
        action: actionKey,
        selectedText,
        model: selectedModel,
        onToken: (token, fullText) => {
          accumulated = fullText;
          setResultText(fullText);
        }
      });
    } catch (err) {
      setResultText(`⚠️ Error: ${err.message}`);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleApply = (mode = 'replace') => {
    onApplyTransformation(resultText, mode);
    setShowResultModal(false);
    onClose();
  };

  return (
    <>
      {/* Floating Toolbar */}
      {!showResultModal && (
        <div
          className="text-selection-toolbar"
          style={{
            top: `${position.top}px`,
            left: `${position.left}px`
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="selection-toolbar-inner">
            <button
              className="selection-btn"
              onClick={() => handleAction('polish')}
              title="Improve clarity, grammar, and style"
            >
              <Wand2 size={12} color="#eab308" />
              <span>Polish</span>
            </button>

            <button
              className="selection-btn"
              onClick={() => handleAction('explain')}
              title="Explain selected concept or code"
            >
              <HelpCircle size={12} color="#3b82f6" />
              <span>Explain</span>
            </button>

            <button
              className="selection-btn"
              onClick={() => handleAction('table')}
              title="Convert list or data into Markdown Table"
            >
              <Table size={12} color="#10b981" />
              <span>To Table</span>
            </button>

            <button
              className="selection-btn"
              onClick={() => handleAction('flashcards')}
              title="Generate Study Flashcards / Q&A"
            >
              <BookOpen size={12} color="#8b5cf6" />
              <span>Flashcards</span>
            </button>

            <button
              className="selection-btn"
              onClick={() => handleAction('summarize')}
              title="Summarize selected text"
            >
              <ListFilter size={12} color="#ec4899" />
              <span>Summarize</span>
            </button>
          </div>
        </div>
      )}

      {/* Result Preview Modal */}
      {showResultModal && (
        <div className="modal-backdrop" onClick={() => setShowResultModal(false)}>
          <div className="selection-result-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={16} color="#eab308" />
                <span className="modal-title">AI Selection Output</span>
                {loadingAction && (
                  <div className="selection-loading-pill">
                    <Loader2 size={11} className="spin" />
                    <span>Processing...</span>
                  </div>
                )}
              </div>
              <button className="icon-btn" onClick={() => setShowResultModal(false)}>
                <X size={15} />
              </button>
            </div>

            <div className="selection-result-body">
              <div className="selection-original-box">
                <div className="selection-section-label">Selected Text:</div>
                <div className="selection-text-preview">{selectedText}</div>
              </div>

              <div className="selection-transformed-box">
                <div className="selection-section-label">AI Output:</div>
                <textarea
                  className="selection-result-textarea"
                  value={resultText || (loadingAction ? 'Generating...' : '')}
                  onChange={(e) => setResultText(e.target.value)}
                />
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowResultModal(false)}>
                Cancel
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => handleApply('append')}
                disabled={!resultText.trim() || !!loadingAction}
              >
                Insert Below
              </button>
              <button
                className="btn btn-primary"
                onClick={() => handleApply('replace')}
                disabled={!resultText.trim() || !!loadingAction}
              >
                Replace Selection
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
