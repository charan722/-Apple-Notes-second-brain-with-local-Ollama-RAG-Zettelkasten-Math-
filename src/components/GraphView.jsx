// GraphView.jsx - Interactive 2D Force-Directed Knowledge Graph (D3.js)
import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as d3 from 'd3';
import {
  X,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Search,
  Filter,
  Layers,
  FileText,
  Link2,
  Sparkles
} from 'lucide-react';
import { generateGraphData } from '../services/zettelkastenService';

export default function GraphView({
  isOpen,
  onClose,
  notes = [],
  folders = [],
  activeNoteId = null,
  onSelectNote
}) {
  const svgRef = useRef(null);
  const containerRef = useRef(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState('all');
  const [hoveredNode, setHoveredNode] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Compute graph data
  const graphData = useMemo(() => {
    return generateGraphData(notes, folders);
  }, [notes, folders]);

  // Filtered nodes and links
  const filteredData = useMemo(() => {
    let nodes = graphData.nodes;
    if (selectedFolder !== 'all') {
      nodes = nodes.filter(n => n.folderId === selectedFolder);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      nodes = nodes.filter(n => n.title.toLowerCase().includes(q) || (n.tags && n.tags.some(t => t.toLowerCase().includes(q))));
    }

    const nodeIds = new Set(nodes.map(n => n.id));
    const links = graphData.links.filter(
      l => nodeIds.has(typeof l.source === 'object' ? l.source.id : l.source) &&
           nodeIds.has(typeof l.target === 'object' ? l.target.id : l.target)
    );

    return {
      nodes: nodes.map(d => ({ ...d })),
      links: links.map(d => ({ ...d }))
    };
  }, [graphData, selectedFolder, searchQuery]);

  // D3 Force Graph Simulation
  useEffect(() => {
    if (!isOpen || !svgRef.current || !containerRef.current) return;

    const width = containerRef.current.clientWidth || 800;
    const height = containerRef.current.clientHeight || 600;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove(); // Clear previous render

    svg.attr('viewBox', [0, 0, width, height]);

    // Zoom container
    const g = svg.append('g');

    const zoom = d3.zoom()
      .scaleExtent([0.2, 5])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
      });

    svg.call(zoom);

    // Initial transform centered
    svg.call(zoom.transform, d3.zoomIdentity.translate(width / 2, height / 2).scale(1));

    const nodes = filteredData.nodes;
    const links = filteredData.links;

    // Simulation Setup
    const simulation = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(d => d.id).distance(90))
      .force('charge', d3.forceManyBody().strength(-280))
      .force('center', d3.forceCenter(0, 0))
      .force('collide', d3.forceCollide().radius(d => d.radius + 12));

    // Draw Links
    const link = g.append('g')
      .attr('class', 'graph-links')
      .selectAll('line')
      .data(links)
      .join('line')
      .attr('stroke', 'rgba(255, 255, 255, 0.18)')
      .attr('stroke-width', 1.5)
      .attr('stroke-opacity', 0.6);

    // Draw Nodes Container
    const node = g.append('g')
      .attr('class', 'graph-nodes')
      .selectAll('g')
      .data(nodes)
      .join('g')
      .attr('cursor', 'pointer')
      .call(
        d3.drag()
          .on('start', (event, d) => {
            if (!event.active) simulation.alphaTarget(0.3).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on('drag', (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on('end', (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          })
      );

    // Outer Glow Ring for Active Note
    node.filter(d => d.id === activeNoteId)
      .append('circle')
      .attr('r', d => d.radius + 6)
      .attr('fill', 'none')
      .attr('stroke', '#eab308')
      .attr('stroke-width', 2)
      .attr('stroke-dasharray', '3,3')
      .attr('opacity', 0.8);

    // Node Circle
    node.append('circle')
      .attr('r', d => d.radius)
      .attr('fill', d => d.folderColor)
      .attr('stroke', '#ffffff')
      .attr('stroke-width', d => d.id === activeNoteId ? 2.5 : 1)
      .attr('stroke-opacity', 0.8)
      .attr('filter', 'drop-shadow(0px 2px 6px rgba(0,0,0,0.4))');

    // Node Title Label
    node.append('text')
      .text(d => d.title.length > 20 ? d.title.slice(0, 18) + '...' : d.title)
      .attr('x', 0)
      .attr('y', d => d.radius + 13)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--text-secondary, #d1d5db)')
      .attr('font-size', '11px')
      .attr('font-family', 'var(--font-sans)')
      .attr('pointer-events', 'none');

    // Interactions
    node
      .on('mouseover', (event, d) => {
        setHoveredNode(d);
        // Highlight connected links
        link
          .attr('stroke', l => (l.source.id === d.id || l.target.id === d.id) ? '#eab308' : 'rgba(255, 255, 255, 0.08)')
          .attr('stroke-width', l => (l.source.id === d.id || l.target.id === d.id) ? 2.5 : 1)
          .attr('stroke-opacity', l => (l.source.id === d.id || l.target.id === d.id) ? 1 : 0.2);
      })
      .on('mouseout', () => {
        setHoveredNode(null);
        link
          .attr('stroke', 'rgba(255, 255, 255, 0.18)')
          .attr('stroke-width', 1.5)
          .attr('stroke-opacity', 0.6);
      })
      .on('click', (event, d) => {
        onSelectNote(d.id);
        onClose();
      });

    // Simulation Tick
    simulation.on('tick', () => {
      link
        .attr('x1', d => d.source.x)
        .attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x)
        .attr('y2', d => d.target.y);

      node.attr('transform', d => `translate(${d.x},${d.y})`);
    });

    return () => simulation.stop();
  }, [isOpen, filteredData, activeNoteId]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop">
      <div className={`graph-modal-card ${isFullscreen ? 'fullscreen' : ''}`}>
        {/* Header HUD */}
        <div className="graph-header-hud">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="graph-hud-title">
              <Sparkles size={16} color="#eab308" />
              <span>Knowledge Graph</span>
              <span className="graph-count-pill">{filteredData.nodes.length} Notes · {filteredData.links.length} Links</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* Search Input */}
            <div className="graph-search-box">
              <Search size={13} className="search-icon" />
              <input
                type="text"
                placeholder="Filter graph notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="graph-search-input"
              />
              {searchQuery && (
                <button className="search-clear" onClick={() => setSearchQuery('')}>×</button>
              )}
            </div>

            {/* Folder Filter */}
            <select
              className="select-input"
              value={selectedFolder}
              onChange={(e) => setSelectedFolder(e.target.value)}
              style={{ padding: '5px 8px', fontSize: '12px' }}
            >
              <option value="all">All Folders</option>
              {folders.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>

            <button
              className="icon-btn"
              onClick={() => setIsFullscreen(!isFullscreen)}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>

            <button className="icon-btn" onClick={onClose} title="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Graph SVG Canvas */}
        <div className="graph-canvas-container" ref={containerRef}>
          <svg ref={svgRef} className="graph-svg"></svg>

          {/* Hover Tooltip Card */}
          {hoveredNode && (
            <div className="graph-tooltip-card">
              <div className="tooltip-title">{hoveredNode.title}</div>
              <div className="tooltip-meta">
                <span style={{ color: hoveredNode.folderColor }}>{hoveredNode.folderName}</span>
                <span>·</span>
                <span>{hoveredNode.connectionDegree} connections</span>
                <span>·</span>
                <span>{hoveredNode.wordCount} words</span>
              </div>
              {hoveredNode.tags && hoveredNode.tags.length > 0 && (
                <div className="tooltip-tags">
                  {hoveredNode.tags.map(t => (
                    <span key={t} className="tooltip-tag-pill">#{t}</span>
                  ))}
                </div>
              )}
              <div className="tooltip-hint">Click node to open note</div>
            </div>
          )}

          {/* Legend HUD */}
          <div className="graph-legend-hud">
            {folders.slice(0, 5).map(f => (
              <div key={f.id} className="legend-item">
                <span className="legend-dot" style={{ backgroundColor: f.id === 'engineering' ? '#3b82f6' : f.id === 'product' ? '#10b981' : f.id === 'research' ? '#8b5cf6' : f.id === 'personal' ? '#ec4899' : '#eab308' }} />
                <span>{f.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
