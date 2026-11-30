import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkX,
  BookOpen,
  ChevronRight,
  Clock3,
  FileText,
  LoaderCircle,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { StudyNoteContent } from './StudyNoteContent';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';

type StudyNote = {
  id: string;
  title: string;
  subject: string;
  question: string;
  content: string;
  created_at: string;
};

interface StudyNotesLibraryProps {
  onClose: () => void;
}

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Saved note';
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
};

export const StudyNotesLibrary: React.FC<StudyNotesLibraryProps> = ({ onClose }) => {
  const { user } = useAuth();
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('All subjects');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotes = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setError('Sign in while connected to access your saved study notes.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    const { data, error: queryError } = await supabase
      .from('study_notes')
      .select('id,title,subject,question,content,created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100);

    if (queryError) {
      setError('Could not load study notes. Check your connection and confirm the study_notes SQL migration has been applied.');
    } else {
      setNotes((data ?? []) as StudyNote[]);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const subjects = useMemo(
    () => ['All subjects', ...Array.from(new Set(notes.map(note => note.subject).filter(Boolean))).sort((a, b) => a.localeCompare(b))],
    [notes],
  );

  const filteredNotes = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    return notes.filter(note => {
      const matchesSubject = subjectFilter === 'All subjects' || note.subject === subjectFilter;
      const matchesQuery = !query || [note.title, note.subject, note.question, note.content]
        .some(value => value.toLocaleLowerCase().includes(query));
      return matchesSubject && matchesQuery;
    });
  }, [notes, searchQuery, subjectFilter]);

  const selectedNote = notes.find(note => note.id === selectedNoteId) ?? null;

  const deleteNote = async (id: string) => {
    if (!user) return;
    const { error: deleteError } = await supabase
      .from('study_notes')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (deleteError) {
      setError('Could not delete this note. Check your connection and try again.');
      return;
    }

    setNotes(current => current.filter(note => note.id !== id));
    setSelectedNoteId(current => current === id ? null : current);
  };

  return (
    <div className="fixed inset-0 z-[60] flex min-h-0 flex-col overflow-hidden bg-white text-slate-900" role="dialog" aria-modal="true" aria-labelledby="study-notes-title">
      <header className="shrink-0 border-b border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6 sm:py-4">
          <button
            type="button"
            onClick={selectedNote ? () => setSelectedNoteId(null) : onClose}
            aria-label={selectedNote ? 'Back to notes library' : 'Close notes'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
              {selectedNote ? <BookOpen className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <h1 id="study-notes-title" className="truncate text-base font-extrabold tracking-tight sm:text-lg">
                {selectedNote ? 'Read note' : 'My study notes'}
              </h1>
              <p className="truncate text-xs text-slate-500">
                {selectedNote ? selectedNote.subject : loading ? 'Loading your library…' : `${notes.length} saved ${notes.length === 1 ? 'note' : 'notes'}`}
              </p>
            </div>
          </div>
          {selectedNote && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Delete this saved note? This cannot be undone.')) void deleteNote(selectedNote.id);
              }}
              aria-label="Delete note"
              title="Delete note"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-red-50 hover:text-red-600 focus:outline-none focus:ring-2 focus:ring-red-400"
            >
              <Trash2 className="h-5 w-5" />
            </button>
          )}
          {!selectedNote && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close study notes"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </header>

      {selectedNote ? (
        <main className="min-h-0 flex-1 overflow-y-auto bg-slate-50">
          <article className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-8 sm:py-10">
            <div className="mb-6 flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="rounded-full bg-primary-50 px-3 py-1.5 text-primary-800">{selectedNote.subject}</span>
              <span className="inline-flex items-center gap-1.5 text-slate-500"><Clock3 className="h-3.5 w-3.5" /> Saved {formatDate(selectedNote.created_at)}</span>
            </div>
            <h2 className="break-words text-2xl font-black leading-tight tracking-tight text-slate-950 sm:text-4xl">{selectedNote.title}</h2>
            <div className="my-6 h-px bg-slate-200" />
            <details className="group mb-7 rounded-2xl border border-slate-200 bg-white">
              <summary className="cursor-pointer list-none px-4 py-4 text-sm font-bold text-slate-700 marker:hidden">
                <span className="inline-flex items-center gap-2"><FileText className="h-4 w-4 text-primary-700" /> Original question</span>
                <span className="float-right text-xs font-medium text-slate-400 group-open:hidden">Show</span>
                <span className="float-right hidden text-xs font-medium text-slate-400 group-open:inline">Hide</span>
              </summary>
              <div className="whitespace-pre-wrap break-words border-t border-slate-100 px-4 py-4 text-sm leading-7 text-slate-600">{selectedNote.question}</div>
            </details>
            <div className="deep-dive-markdown min-w-0 break-words text-base leading-7 text-slate-800 sm:text-[17px] sm:leading-8">
              <StudyNoteContent content={selectedNote.content} />
            </div>
            <div className="mt-10 border-t border-slate-200 pt-5">
              <button type="button" onClick={() => setSelectedNoteId(null)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100">
                <ArrowLeft className="h-4 w-4" /> Back to all notes
              </button>
            </div>
          </article>
        </main>
      ) : (
        <main className="min-h-0 flex-1 overflow-y-auto bg-slate-50">
          <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
            <div className="mb-6">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary-700">Your learning library</p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">Pick up where you left off.</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">Open a note for a focused, distraction-free reading view. Search by topic, subject, or a phrase in the note.</p>
            </div>

            <div className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
              <label className="flex min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm focus-within:border-primary-400 focus-within:ring-2 focus-within:ring-primary-100">
                <Search className="h-5 w-5 shrink-0 text-slate-400" />
                <span className="sr-only">Search saved notes</span>
                <input
                  value={searchQuery}
                  onChange={event => setSearchQuery(event.target.value)}
                  placeholder="Search notes, topics, or questions"
                  className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-slate-400"
                />
                {searchQuery && <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>}
              </label>
              <label className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
                <span className="sr-only">Filter by subject</span>
                <select value={subjectFilter} onChange={event => setSubjectFilter(event.target.value)} className="w-full bg-transparent text-sm font-semibold text-slate-700 outline-none">
                  {subjects.map(subject => <option key={subject} value={subject}>{subject}</option>)}
                </select>
              </label>
            </div>

            {error && (
              <div role="alert" className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700">
                <p>{error}</p>
                {user && isSupabaseConfigured && <button type="button" onClick={() => void loadNotes()} className="mt-2 font-bold underline underline-offset-2">Try again</button>}
              </div>
            )}

            {loading && (
              <div className="flex min-h-48 items-center justify-center gap-3 text-sm font-medium text-slate-500">
                <LoaderCircle className="h-5 w-5 animate-spin" /> Loading saved notes…
              </div>
            )}

            {!loading && !error && notes.length === 0 && (
              <div className="flex min-h-64 flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><BookmarkX className="h-7 w-7" /></div>
                <h3 className="text-lg font-extrabold text-slate-900">Your notes will appear here</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">Generate and save a study note to build your personal revision library.</p>
                <button type="button" onClick={onClose} className="mt-5 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-700">Return to Examply</button>
              </div>
            )}

            {!loading && !error && notes.length > 0 && filteredNotes.length === 0 && (
              <div className="rounded-3xl border border-slate-200 bg-white px-6 py-12 text-center">
                <Search className="mx-auto mb-3 h-8 w-8 text-slate-300" />
                <h3 className="font-bold text-slate-800">No matching notes</h3>
                <p className="mt-1 text-sm text-slate-500">Try a different search or subject.</p>
                <button type="button" onClick={() => { setSearchQuery(''); setSubjectFilter('All subjects'); }} className="mt-4 text-sm font-bold text-primary-700 hover:underline">Clear filters</button>
              </div>
            )}

            {!loading && !error && filteredNotes.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredNotes.map(note => (
                  <button
                    type="button"
                    key={note.id}
                    onClick={() => setSelectedNoteId(note.id)}
                    className="group flex min-h-48 flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
                  >
                    <div className="mb-4 flex w-full items-center justify-between gap-3">
                      <span className="rounded-full bg-primary-50 px-3 py-1 text-xs font-bold text-primary-800">{note.subject}</span>
                      <span className="text-xs text-slate-400">{formatDate(note.created_at)}</span>
                    </div>
                    <h3 className="line-clamp-2 break-words text-base font-extrabold leading-6 text-slate-900 group-hover:text-primary-800">{note.title}</h3>
                    <p className="mt-2 line-clamp-3 break-words text-sm leading-6 text-slate-500">{note.question || note.content.replace(/[#*_\x60]/g, '').slice(0, 150)}</p>
                    <span className="mt-auto inline-flex items-center gap-1 pt-5 text-sm font-bold text-primary-700">Read note <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" /></span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </main>
      )}
    </div>
  );
};
