// WikilinkAutocomplete.jsx - Inline Autocomplete for [[Note Title]]
import React, { useEffect, useState, useRef } from 'react';
import { FileText, Search, Tag, ArrowRight } from 'lucide-react';

export default function WikilinkAutocomplete({
  isOpen,
  filterQuery = '',
  notes = [],
  cursorPosition = { top: 0, left: 0 },
  onSelect,
  onClose
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef(null);

  const filteredNotes = notes
    .filter(n => !n.isDeleted && n.title && n.title.trim())
    .filter(n => {
      if (!filterQuery) return true;
      return n.title.toLowerCase().includes(filterQuery.toLowerCase());
    })
    .slice(0, 8);

  useEffect(() => {
    setSelectedIndex(0);
  }, [filterQuery]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isOpen) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredNotes.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + filteredNotes.length) % Math.max(1, filteredNotes.length));
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        if (filteredNotes[selectedIndex]) {
          onSelect(filteredNotes[selectedIndex].title);
        } else if (filterQuery.trim()) {
          onSelect(filterQuery.trim());
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, filteredNotes, selectedIndex, filterQuery, onSelect, onClose]);

  if (!isOpen || filteredNotes.length === 0) return null;

  return (
    <div
      className="wikilink-autocomplete-popup"
      style={{
        top: `${cursorPosition.top}px`,
        left: `${cursorPosition.left}px`
      }}
      ref={listRef}
    >
      <div className="autocomplete-header">
        <span>Link to note:</span>
        <span className="autocomplete-hint">↵ to insert</span>
      </div>

      <div className="autocomplete-items">
        {filteredNotes.map((note, index) => (
          <div
            key={note.id}
            className={`autocomplete-item ${index === selectedIndex ? 'selected' : ''}`}
            onClick={() => onSelect(note.title)}
            onMouseEnter={() => setSelectedIndex(index)}
          >
            <div className="autocomplete-item-left">
              <FileText size={12} className="autocomplete-icon" />
              <span className="autocomplete-title">{note.title}</span>
            </div>
            {note.tags && note.tags[0] && (
              <span className="autocomplete-tag">#{note.tags[0]}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
