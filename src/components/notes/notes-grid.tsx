'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Pin, Trash2, Pencil, Search, X, Building2, Users } from 'lucide-react';
import { NoteItem } from '@/app/api/notes/route';
import { useTeam } from '@/context/team-context';
import styles from './notes.module.css';

export default function NotesGrid() {
  const { activeTeam, activeTeamId, setActiveTeamId, teams } = useTeam();
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('Ideas');
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [isPinned, setIsPinned] = useState(false);

  const fetchNotes = async () => {
    try {
      const url = activeTeam ? `/api/notes?teamId=${activeTeam.id}` : '/api/notes';
      const res = await fetch(url);
      const data = await res.json();
      if (Array.isArray(data)) {
        setNotes(data);
      }
    } catch (e) {
      console.error('Failed to load notes', e);
    }
  };

  useEffect(() => {
    fetchNotes();
  }, [activeTeamId]);

  const openCreateModal = () => {
    setEditingNoteId(null);
    setTitle('');
    setContent('');
    setCategory('Ideas');
    setSelectedTeamId(activeTeam ? activeTeam.id : '');
    setIsPinned(false);
    setModalOpen(true);
  };

  const openEditModal = (note: NoteItem) => {
    setEditingNoteId(note.id);
    setTitle(note.title);
    setContent(note.content);
    setCategory(note.category || 'General');
    setSelectedTeamId(note.teamId || '');
    setIsPinned(note.isPinned);
    setModalOpen(true);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const matchedTeam = teams.find((t) => t.id === selectedTeamId);

    if (editingNoteId) {
      // Update existing note
      const res = await fetch(`/api/notes/${editingNoteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          content,
          category,
          isPinned,
          teamId: selectedTeamId || undefined,
          teamName: matchedTeam?.name,
        }),
      });

      if (res.ok) {
        setModalOpen(false);
        setEditingNoteId(null);
        setTitle('');
        setContent('');
        fetchNotes();
      }
    } else {
      // Create new note
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          content,
          category,
          isPinned,
          teamId: selectedTeamId || undefined,
          teamName: matchedTeam?.name,
        }),
      });

      if (res.ok) {
        setModalOpen(false);
        setTitle('');
        setContent('');
        setIsPinned(false);
        fetchNotes();
      }
    }
  };

  const handleDeleteNote = async (id: string) => {
    await fetch(`/api/notes/${id}`, { method: 'DELETE' });
    fetchNotes();
  };

  const filteredNotes = notes.filter((n) => {
    const matchesSearch =
      n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      Boolean(n.teamName && n.teamName.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;

    if (activeTeam) {
      return n.teamId === activeTeam.id || !n.teamId;
    }
    return true;
  });

  return (
    <div className={styles.notesContainer}>
      {activeTeam && (
        <div className={styles.activeTeamScopeBar}>
          <div className={styles.scopeLeft}>
            <Building2 size={16} />
            <span>
              Team Knowledge Base: <strong>{activeTeam.name}</strong>
            </span>
          </div>
          <button
            type="button"
            className={styles.clearScopeBtn}
            onClick={() => setActiveTeamId('ALL')}
          >
            Show All Notes
          </button>
        </div>
      )}

      <div className={styles.notesHeader}>
        <div className={styles.searchBar}>
          <Search size={16} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search notes or team knowledge..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <button
          type="button"
          className={styles.addNoteButton}
          onClick={openCreateModal}
        >
          <Plus size={16} />
          <span>New Note</span>
        </button>
      </div>

      {filteredNotes.length === 0 ? (
        <div className={styles.emptyNotesNotice}>
          No notes created yet. Click &quot;New Note&quot; to write your first note.
        </div>
      ) : (
        <div className={styles.notesGrid}>
          {filteredNotes.map((note) => (
            <div key={note.id} className={styles.noteCard}>
              <div className={styles.noteTop}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span className={styles.categoryBadge}>{note.category}</span>
                  {note.teamName && (
                    <span className={styles.teamBadgePill}>
                      <Users size={10} />
                      <span>{note.teamName}</span>
                    </span>
                  )}
                </div>
                {note.isPinned && <Pin size={16} className={styles.notePin} />}
              </div>

              <h3 className={styles.noteTitle}>{note.title}</h3>
              <p className={styles.noteContent}>{note.content}</p>

              <div className={styles.noteFooter}>
                <span>
                  {note.createdAt
                    ? new Date(note.createdAt).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : ''}
                </span>
                <div className={styles.noteActions}>
                  <button
                    type="button"
                    className={styles.editNoteButton}
                    onClick={() => openEditModal(note)}
                    aria-label="Edit note"
                    title="Edit note"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    className={styles.deleteNoteButton}
                    onClick={() => handleDeleteNote(note.id)}
                    aria-label="Delete note"
                    title="Delete note"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Note Modal */}
      {modalOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                {editingNoteId ? 'Edit Note' : 'Create Note'}
              </h3>
              <button
                type="button"
                className={styles.closeButton}
                onClick={() => setModalOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveNote} className={styles.formGroup}>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Note Title</label>
                <input
                  type="text"
                  className={styles.formInput}
                  placeholder="e.g. Architecture decisions"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Team Knowledge Scope (Optional)</label>
                <select
                  className={styles.formInput}
                  value={selectedTeamId}
                  onChange={(e) => setSelectedTeamId(e.target.value)}
                >
                  <option value="">Personal / General (No Team)</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Category</label>
                <select
                  className={styles.formInput}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="Ideas">Ideas</option>
                  <option value="Development">Development</option>
                  <option value="Strategy">Strategy</option>
                  <option value="Design">Design</option>
                  <option value="General">General</option>
                </select>
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Note Content</label>
                <textarea
                  className={styles.formTextarea}
                  placeholder="Write your note markdown or text..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={5}
                />
              </div>

              <div className={styles.checkboxGroup}>
                <input
                  type="checkbox"
                  id="pinNote"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                />
                <label htmlFor="pinNote">Pin this note to top</label>
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.cancelButton}
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.submitButton}>
                  {editingNoteId ? 'Save Changes' : 'Create Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
