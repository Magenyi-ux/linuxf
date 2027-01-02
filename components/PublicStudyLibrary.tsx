import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronRight, Search, X, Image as ImageIcon } from 'lucide-react';

type NoteImage = { caption?: string; image_data_uri?: string; image?: string; data_uri?: string };
type Subtopic = {
  subtopic_title?: string;
  notes?: string | string[];
  key_points?: string[];
  key_terms?: (string | { term?: string; definition?: string })[];
  diagrams?: (NoteImage | string)[];
  worked_examples?: (string | { question?: string; solution?: string; answer?: string })[];
  practice_questions?: (string | { question?: string; answer?: string })[];
  common_mistakes?: string[];
};
type Topic = {
  topic_number?: number;
  topic_title?: string;
  class_level?: string;
  term?: string;
  introduction?: string;
  subtopics?: Subtopic[];
  diagram_image?: NoteImage;
};
type SubjectNotes = { subject?: string; topics?: Topic[] };
type NotesDataset = { title?: string; level?: string; total_topics?: number; total_subtopics?: number; subjects?: SubjectNotes[] };

const DATA_URL = 'https://raw.githubusercontent.com/Magenyi-ux/linuxf/main/SS1-SS3_x5f_All_x5f_Subjects_x5f_Combined_x5f_Student_x5f_Notes.json';

function plainText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(plainText).filter(Boolean).join('\n');
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return String(obj.text ?? obj.notes ?? obj.content ?? obj.description ?? [obj.question ? 'Question: ' + obj.question : '', obj.solution ? 'Solution: ' + obj.solution : '', obj.answer ? 'Answer: ' + obj.answer : ''].filter(Boolean).join('\\n'));
  }
  return '';
}
function imageInfo(value: NoteImage | string): { src: string; caption: string } | null {
  if (typeof value === 'string') return value.startsWith('data:image/') ? { src: value, caption: '' } : null;
  const src = value.image_data_uri || value.data_uri || value.image || '';
  return src.startsWith('data:image/') ? { src, caption: value.caption || '' } : null;
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mt-6"><h3 className="mb-2 text-base font-bold text-slate-900">{title}</h3><div className="space-y-2 text-sm leading-7 text-slate-700">{children}</div></section>;
}
function TextContent({ value }: { value: unknown }) {
  const text = plainText(value);
  if (!text) return null;
  return <div className="whitespace-pre-wrap">{text}</div>;
}

export function PublicStudyLibrary({ onClose }: { onClose: () => void }) {
  const [dataset, setDataset] = useState<NotesDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [topicIndex, setTopicIndex] = useState<number | null>(null);
  const [subtopicIndex, setSubtopicIndex] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const cacheKey = 'spherelearn_public_study_notes_v1';
    let hasCachedDataset = false;

    // Show a previously downloaded copy immediately so repeat visits can work offline.
    try {
      const cached = window.localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as NotesDataset;
        if (Array.isArray(parsed.subjects)) {
          hasCachedDataset = true;
          setDataset(parsed);
          setLoading(false);
          setError('');
        }
      }
    } catch {
      // Ignore unavailable storage or invalid cached data and try the network.
    }

    fetch(DATA_URL)
      .then(response => {
        if (!response.ok) throw new Error('The notes file could not be loaded.');
        return response.json();
      })
      .then(data => {
        if (!active || !data || !Array.isArray(data.subjects)) return;
        setDataset(data as NotesDataset);
        setError('');
        try { window.localStorage.setItem(cacheKey, JSON.stringify(data)); } catch {
          // The library remains usable if device storage is full or disabled.
        }
      })
      .catch(() => {
        if (!active) return;
        if (!hasCachedDataset) {
          setError('We could not load the study notes. Connect to the internet and try again. If you have opened the library before, try reloading once to use its saved copy.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const readRoute = () => {
      const params = new URLSearchParams(window.location.search);
      setSubjectName(params.get('notesSubject') || '');
      const topic = params.get('notesTopic');
      const subtopic = params.get('notesSubtopic');
      setTopicIndex(topic === null ? null : Number(topic));
      setSubtopicIndex(subtopic === null ? null : Number(subtopic));
    };
    const handlePopState = () => {
      readRoute();
      if (!new URLSearchParams(window.location.search).has('notesSubject')) onClose();
    };
    readRoute();
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const subjects = dataset?.subjects || [];
  const currentSubject = subjects.find(item => item.subject === subjectName) || null;
  const topics = currentSubject?.topics || [];
  const currentTopic = topicIndex === null ? null : topics[topicIndex] || null;
  const currentSubtopic = currentTopic && subtopicIndex !== null ? (currentTopic.subtopics || [])[subtopicIndex] || null : null;

  const navigate = (subject: string, topic: number | null = null, subtopic: number | null = null) => {
    const params = new URLSearchParams(window.location.search);
    params.delete('notesSubject'); params.delete('notesTopic'); params.delete('notesSubtopic');
    if (subject) params.set('notesSubject', subject);
    if (topic !== null) params.set('notesTopic', String(topic));
    if (subtopic !== null) params.set('notesSubtopic', String(subtopic));
    const search = params.toString();
    window.history.pushState({}, '', window.location.pathname + (search ? '?' + search : '') + window.location.hash);
    setSubjectName(subject); setTopicIndex(topic); setSubtopicIndex(subtopic); setQuery('');
  };
  const close = () => {
    const params = new URLSearchParams(window.location.search);
    params.delete('notesSubject'); params.delete('notesTopic'); params.delete('notesSubtopic');
    const search = params.toString();
    window.history.pushState({}, '', window.location.pathname + (search ? '?' + search : '') + window.location.hash);
    onClose();
  };

  const filteredSubjects = useMemo(() => subjects.map(subject => ({
    ...subject,
    topics: (subject.topics || []).map((topic, index) => ({ topic, index })).filter(({ topic }) =>
      !query || [subject.subject, topic.topic_title, topic.class_level, topic.term, topic.introduction]
        .some(value => String(value || '').toLowerCase().includes(query.toLowerCase()))
    )
  })).filter(subject => subject.topics.length > 0), [subjects, query]);

  const renderImage = (item: NoteImage | string, key: string) => {
    const info = imageInfo(item);
    if (info) {
      return <figure key={key} className="my-4 overflow-hidden rounded-xl border border-slate-200 bg-white"><img src={info.src} alt={info.caption || 'Study diagram'} loading="lazy" className="mx-auto max-h-[420px] w-auto max-w-full object-contain" /><figcaption className="px-3 py-2 text-center text-xs text-slate-500">{info.caption}</figcaption></figure>;
    }
    if (typeof item === 'string' || !item || typeof item !== 'object') return null;
    const diagram = item as NoteImage & { ascii_diagram?: string; labels?: string[]; how_to_draw?: string };
    if (!diagram.ascii_diagram && !diagram.how_to_draw && !diagram.labels?.length) return null;
    return <figure key={key} className="my-4 overflow-hidden rounded-xl border border-slate-200 bg-white p-4">
      {diagram.caption && <figcaption className="mb-3 text-sm font-semibold text-slate-800">{diagram.caption}</figcaption>}
      {diagram.ascii_diagram && <pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-800">{diagram.ascii_diagram}</pre>}
      {diagram.labels?.length ? <div className="mt-3"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Labels</p><p className="mt-1 text-sm text-slate-700">{diagram.labels.join(' · ')}</p></div> : null}
      {diagram.how_to_draw && <div className="mt-3"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">How to draw</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{diagram.how_to_draw}</p></div>}
    </figure>;
  };

  return <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-50" role="dialog" aria-modal="true" aria-label="Public study notes library">
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3"><span className="rounded-xl bg-slate-900 p-2 text-white"><BookOpen className="h-5 w-5" /></span><div className="min-w-0"><p className="truncate text-sm font-extrabold text-slate-900">SphereLearn Study Library</p><p className="text-xs text-slate-500">SS1–SS3 · Biology, Chemistry, Mathematics and Physics</p></div></div>
        <button onClick={close} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close study library"><X className="h-5 w-5" /></button>
      </div>
    </header>
    <main className="mx-auto max-w-5xl px-4 py-6 pb-20 sm:px-6 sm:py-8">
      {(subjectName || topicIndex !== null) && <button onClick={() => topicIndex !== null ? navigate(subjectName) : navigate('')} className="mb-5 inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200"><ArrowLeft className="h-4 w-4" /> Back {topicIndex !== null ? 'to topics' : 'to subjects'}</button>}
      {loading && <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center"><div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" /><p className="text-sm text-slate-600">Loading study notes…</p><p className="mt-1 text-xs text-slate-400">The library includes illustrated notes, so the first load may take a moment.</p></div>}
      {!loading && error && <div className="rounded-2xl border border-slate-200 bg-white p-6"><p className="font-semibold text-slate-900">{error}</p><button onClick={() => { setLoading(true); setError(''); fetch(DATA_URL).then(r => { if (!r.ok) throw new Error(); return r.json(); }).then(setDataset).catch(() => setError('We could not load the study notes. Check your connection and try again.')).finally(() => setLoading(false)); }} className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Try again</button></div>}
      {!loading && !error && !currentSubject && <><div className="mb-6"><p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Learn at your pace</p><h1 className="mt-2 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">Study notes for SS1–SS3</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Browse structured classroom notes, key points, worked examples and diagrams. Select a subject to get started.</p></div><label className="mb-5 flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"><Search className="h-5 w-5 shrink-0 text-slate-400" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search subjects and topics…" className="w-full bg-transparent text-sm outline-none" /></label><div className="grid gap-3 sm:grid-cols-2">{filteredSubjects.map(subject => <article key={subject.subject} className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-extrabold text-slate-900">{subject.subject}</h2><p className="mt-1 text-sm text-slate-500">{subject.topics.length} matching topics</p><div className="mt-4 space-y-2">{subject.topics.slice(0, query ? 12 : 4).map(({ topic, index }) => <button key={index} onClick={() => navigate(subject.subject || '', index)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-3 text-left text-sm font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50"><span>{topic.topic_title || 'Untitled topic'}<span className="mt-1 block text-xs font-normal text-slate-400">{topic.class_level || 'SS1–SS3'}{topic.term ? ' · ' + topic.term : ''}</span></span><ChevronRight className="h-4 w-4 shrink-0" /></button>)}</div><button onClick={() => navigate(subject.subject || '')} className="mt-4 text-sm font-bold text-slate-900 underline underline-offset-4">View all topics</button></article>)}</div></>}
      {!loading && !error && currentSubject && !currentTopic && <><div className="mb-6"><p className="text-xs font-bold uppercase tracking-widest text-slate-500">Subject</p><h1 className="mt-2 text-3xl font-black text-slate-950">{currentSubject.subject}</h1><p className="mt-2 text-sm text-slate-600">{topics.length} topics in this subject.</p></div><label className="mb-5 flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"><Search className="h-5 w-5 text-slate-400" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Find a topic…" className="w-full bg-transparent text-sm outline-none" /></label><div className="space-y-2">{topics.map((topic, index) => ({ topic, index })).filter(({ topic }) => !query || String(topic.topic_title || '').toLowerCase().includes(query.toLowerCase())).map(({ topic, index }) => <button key={index} onClick={() => navigate(subjectName, index)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-slate-400"><span><span className="block font-bold text-slate-900">{topic.topic_title || 'Untitled topic'}</span><span className="mt-1 block text-xs text-slate-500">{topic.class_level || ''}{topic.term ? ' · ' + topic.term : ''} · {(topic.subtopics || []).length} subtopics</span></span><ChevronRight className="h-5 w-5 text-slate-400" /></button>)}</div></>}
      {!loading && !error && currentTopic && !currentSubtopic && <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8"><p className="text-xs font-bold uppercase tracking-widest text-slate-500">{currentSubject?.subject} · {currentTopic.class_level || 'SS1–SS3'}{currentTopic.term ? ' · ' + currentTopic.term : ''}</p><h1 className="mt-2 text-2xl font-black text-slate-950 sm:text-3xl">{currentTopic.topic_title}</h1>{currentTopic.introduction && <Section title="Introduction"><TextContent value={currentTopic.introduction} /></Section>}{currentTopic.diagram_image && renderImage(currentTopic.diagram_image, 'topic-diagram')}<Section title="Subtopics"><div className="space-y-2">{(currentTopic.subtopics || []).map((subtopic, index) => <button key={index} onClick={() => navigate(subjectName, topicIndex, index)} className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left font-semibold text-slate-800 hover:bg-slate-50"><span>{subtopic.subtopic_title || 'Subtopic ' + (index + 1)}</span><ChevronRight className="h-4 w-4" /></button>)}</div></Section></article>}
      {!loading && !error && currentTopic && currentSubtopic && <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8"><p className="text-xs font-bold uppercase tracking-widest text-slate-500">{currentSubject?.subject} · {currentTopic.topic_title}</p><h1 className="mt-2 text-2xl font-black text-slate-950 sm:text-3xl">{currentSubtopic.subtopic_title || 'Study notes'}</h1>{currentTopic.diagram_image && renderImage(currentTopic.diagram_image, 'topic-diagram')}{currentSubtopic.notes && <Section title="Notes"><TextContent value={currentSubtopic.notes} /></Section>}{currentSubtopic.key_points?.length ? <Section title="Key points"><ul className="list-disc space-y-1 pl-5">{currentSubtopic.key_points.map((item, i) => <li key={i}>{item}</li>)}</ul></Section> : null}{currentSubtopic.key_terms?.length ? <Section title="Key terms"><dl className="space-y-2">{currentSubtopic.key_terms.map((item, i) => <div key={i} className="rounded-lg bg-slate-50 p-3">{typeof item === 'string' ? item : <><dt className="font-bold">{item.term}</dt><dd>{item.definition}</dd></>}</div>)}</dl></Section> : null}{currentSubtopic.diagrams?.map((item, i) => renderImage(item, 'subtopic-diagram-' + i))}{currentSubtopic.worked_examples?.length ? <Section title="Worked examples">{currentSubtopic.worked_examples.map((item, i) => <div key={i} className="rounded-xl bg-slate-50 p-4"><TextContent value={item} /></div>)}</Section> : null}{currentSubtopic.practice_questions?.length ? <Section title="Practice questions"><ol className="list-decimal space-y-2 pl-5">{currentSubtopic.practice_questions.map((item, i) => <li key={i}><TextContent value={item} /></li>)}</ol></Section> : null}{currentSubtopic.common_mistakes?.length ? <Section title="Common mistakes"><ul className="list-disc space-y-1 pl-5">{currentSubtopic.common_mistakes.map((item, i) => <li key={i}>{item}</li>)}</ul></Section> : null}</article>}
      {!loading && !error && !currentSubject && subjects.length === 0 && <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">No notes are available right now.</div>}
      {!loading && !error && currentTopic && !currentSubtopic && <div className="mt-4 flex justify-between gap-3"><button disabled={topicIndex === 0} onClick={() => navigate(subjectName, Math.max(0, (topicIndex || 0) - 1))} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold disabled:opacity-40">Previous topic</button><button disabled={(topicIndex || 0) >= topics.length - 1} onClick={() => navigate(subjectName, (topicIndex || 0) + 1)} className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40">Next topic</button></div>}
    </main>
  </div>;
}
