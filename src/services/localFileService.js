// localFileService.js - Local-First File System Access & Full Workspace Zip Export
import JSZip from 'jszip';

/**
 * Open a local directory using the browser File System Access API
 * @returns {Promise<{ handle: FileSystemDirectoryHandle, files: Array<{ name: string, content: string }> }>}
 */
export async function openLocalDirectory() {
  if (!('showDirectoryPicker' in window)) {
    throw new Error('File System Access API is not supported in this browser environment.');
  }

  const dirHandle = await window.showDirectoryPicker({
    mode: 'readwrite'
  });

  const files = [];

  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file' && (entry.name.endsWith('.md') || entry.name.endsWith('.txt'))) {
      const file = await entry.getFile();
      const content = await file.text();
      files.push({
        name: entry.name,
        handle: entry,
        content,
        lastModified: file.lastModified
      });
    }
  }

  return { dirHandle, files };
}

/**
 * Save a note directly to a markdown file in a directory handle
 */
export async function saveFileToDirectory(dirHandle, fileName, content) {
  if (!dirHandle) return;
  const safeName = fileName.endsWith('.md') ? fileName : `${fileName}.md`;
  const fileHandle = await dirHandle.getFileHandle(safeName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

/**
 * Export all workspace notes into a compressed ZIP file
 * @param {Array<{ title: string, content: string, folderId?: string, tags?: string[] }>} notes
 * @param {Array<{ id: string, name: string }>} folders
 */
export async function exportWorkspaceAsZip(notes = [], folders = []) {
  const zip = new JSZip();
  const folderMap = new Map(folders.map(f => [f.id, f.name]));

  // Metadata summary
  const metadata = {
    appName: 'Apple Notes Ollama RAG',
    exportDate: new Date().toISOString(),
    totalNotes: notes.length,
    folders: folders
  };

  zip.file('workspace_manifest.json', JSON.stringify(metadata, null, 2));

  for (const note of notes) {
    if (note.isDeleted) continue;

    const folderName = folderMap.get(note.folderId) || 'Uncategorized';
    const sanitizedFolder = folderName.replace(/[/\\?%*:|"<>]/g, '_');
    const sanitizedTitle = (note.title || 'Untitled').replace(/[/\\?%*:|"<>]/g, '_').trim();
    const fileName = `${sanitizedTitle}.md`;

    // Construct frontmatter metadata
    let frontmatter = '---\n';
    frontmatter += `title: "${note.title || 'Untitled'}"\n`;
    frontmatter += `folder: "${folderName}"\n`;
    if (note.tags && note.tags.length > 0) {
      frontmatter += `tags: [${note.tags.map(t => `"${t}"`).join(', ')}]\n`;
    }
    frontmatter += `created: "${note.createdAt || new Date().toISOString()}"\n`;
    frontmatter += `updated: "${note.updatedAt || new Date().toISOString()}"\n`;
    frontmatter += '---\n\n';

    const fullContent = frontmatter + (note.content || '');
    zip.folder(sanitizedFolder).file(fileName, fullContent);
  }

  const contentBlob = await zip.generateAsync({ type: 'blob' });
  const downloadUrl = URL.createObjectURL(contentBlob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = `notes_backup_${new Date().toISOString().slice(0, 10)}.zip`;
  link.click();
  URL.revokeObjectURL(downloadUrl);
}
