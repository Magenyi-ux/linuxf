import React, { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Plus, RotateCcw } from 'lucide-react';
import { getStudyReturnActivity, saveStudyReturnActivity } from '../services/studyReturnActivity';

type Flashcard = { id: string; front: string; back: string };
type FlashcardReturn = { cards?: Flashcard[]; currentIndex?: number; knownIds?: string[] };

interface FlashcardStudyProps { onBack: () => void; }

export const FlashcardStudy: React.FC<FlashcardStudyProps> = ({ onBack }) => {
  const saved = getStudyReturnActivity('flashcards');
  const payload = saved?.payload as FlashcardReturn | undefined;
  const [cards, setCards] = useState<Flashcard[]>(() => Array.isArray(payload?.cards) ? payload!.cards!.filter(card => card && typeof card.front === 'string' && typeof card.back === 'string').slice(0, 300) : []);
  const [currentIndex, setCurrentIndex] = useState(() => Math.max(0, Math.min(Number(payload?.currentIndex) || 0, Math.max((payload?.cards?.length || 1) - 1, 0))));
  const [knownIds, setKnownIds] = useState<string[]>(() => Array.isArray(payload?.knownIds) ? payload!.knownIds! : []);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [showAnswer, setShowAnswer] = useState(false);

  useEffect(() => {
    if (!cards.length) return;
    saveStudyReturnActivity({
      activityType: 'flashcards',
      title: 'Continue flashcard review',
      summary: `${cards.length} cards · ${knownIds.length} marked known`,
      payload: { cards, currentIndex, knownIds },
    });
  }, [cards, currentIndex, knownIds]);

  const addCard = (event: React.FormEvent) => {
    event.preventDefault();
    const question = front.trim();
    const answer = back.trim();
    if (!question || !answer || cards.length >= 300) return;
    const next = [...cards, { id: crypto.randomUUID(), front: question.slice(0, 1500), back: answer.slice(0, 3000) }];
    setCards(next);
    setCurrentIndex(next.length - 1);
    setShowAnswer(false);
    setFront('');
    setBack('');
  };

  const current = cards[currentIndex];
  const known = Boolean(current && knownIds.includes(current.id));
  const move = (index: number) => {
    setCurrentIndex(Math.max(0, Math.min(index, cards.length - 1)));
    setShowAnswer(false);
  };

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <header className="flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label="Back to home" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"><ArrowLeft className="h-5 w-5" /></button>
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-50 text-primary-700"><BookOpen className="h-5 w-5" /></div>
        <div><h1 className="text-xl font-extrabold text-slate-900">Flashcards</h1><p className="text-sm text-slate-500">Create cards and review them offline. Your deck and position are saved on this device.</p></div>
      </header>

      {current ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Card {currentIndex + 1} of {cards.length}</p>
            <p className="text-xs text-slate-500">{knownIds.length} marked known</p>
          </div>
          <button type="button" onClick={() => setShowAnswer(value => !value)} aria-label={showAnswer ? 'Show question side' : 'Reveal answer'} className="flex min-h-56 w-full flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center transition hover:bg-slate-100">
            <span className="mb-3 text-xs font-bold uppercase tracking-wide text-primary-700">{showAnswer ? 'Answer' : 'Question'}</span>
            <span className="whitespace-pre-wrap text-lg font-semibold leading-relaxed text-slate-900">{showAnswer ? current.back : current.front}</span>
            <span className="mt-5 inline-flex items-center gap-2 text-xs text-slate-500"><RotateCcw className="h-3.5 w-3.5" /> Tap to flip</span>
          </button>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <button type="button" disabled={currentIndex === 0} onClick={() => move(currentIndex - 1)} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /> Previous</button>
            <button type="button" onClick={() => setKnownIds(ids => known ? ids.filter(id => id !== current.id) : [...ids, current.id])} className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">{known ? <CheckCircle2 className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4 opacity-40" />}{known ? 'Known' : 'Mark known'}</button>
            <button type="button" disabled={currentIndex >= cards.length - 1} onClick={() => move(currentIndex + 1)} className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">Next <ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 font-bold text-slate-900">Create your first flashcard</h2>
          <p className="mt-1 text-sm text-slate-500">Add a question or term on the front and its answer on the back.</p>
        </div>
      )}

      <form onSubmit={addCard} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="font-bold text-slate-900">Add a card</h2>
        <label className="mt-3 block text-sm font-semibold text-slate-700">Front / question
          <textarea value={front} onChange={event => setFront(event.target.value)} maxLength={1500} required rows={2} className="mt-1 w-full rounded-xl border border-slate-200 p-3 font-normal outline-none focus:border-primary-500" placeholder="e.g. What is Newton's second law?" />
        </label>
        <label className="mt-3 block text-sm font-semibold text-slate-700">Back / answer
          <textarea value={back} onChange={event => setBack(event.target.value)} maxLength={3000} required rows={3} className="mt-1 w-full rounded-xl border border-slate-200 p-3 font-normal outline-none focus:border-primary-500" placeholder="Write the answer or explanation…" />
        </label>
        <button type="submit" disabled={!front.trim() || !back.trim() || cards.length >= 300} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-primary-700 px-4 py-3 text-sm font-bold text-white hover:bg-primary-800 disabled:opacity-40"><Plus className="h-4 w-4" /> Add flashcard</button>
        {cards.length >= 300 && <p className="mt-2 text-xs text-slate-500">This local deck has reached the 300-card limit.</p>}
      </form>
    </section>
  );
};
