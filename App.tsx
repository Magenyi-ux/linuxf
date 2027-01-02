
import React, { useState, useEffect } from 'react';
// Vercel production deployment trigger: keep deployment aligned with latest main.
import { ScreenState, ExamType, Subject, Question, Book, UserProfile } from './types';
import { ExamCard } from './components/ExamCard';
import { LoadingScreen } from './components/LoadingScreen';
import { Results } from './components/Results';
import { PracticeSession } from './components/PracticeSession';
import { FailureRoom, type FailedQuestionRecord } from './components/FailureRoom';
import { Profile } from './components/Profile';
import { AdminDashboard } from './components/AdminDashboard';
import { StudyNotesLibrary } from './components/StudyNotesLibrary';
import { PublicStudyLibrary } from './components/PublicStudyLibrary';
import { StudyChat } from './components/StudyChat';
import { StudyNoteGenerator } from './components/StudyNoteGenerator';
import { FlashcardStudy } from './components/FlashcardStudy';
import { Auth } from './components/Auth';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { enqueueAchievement, enqueueProgress } from './services/offlineQueue';
import { deleteRemoteStudyPack, getRemoteAchievementKeys, getRemoteProgressTotals, getRemoteStudyPacks, syncUserData, upsertRemoteStudyPack } from './services/syncService';
import { fetchExamQuestions } from './services/questionService';
import { fetchWoundsToWingsRecords } from './services/woundsToWingsSource';
import { selectWoundsToWingsQuestions } from './services/woundsToWingsPractice';
import { getStudyReturnSessionForDashboard, dismissStudyReturnSession, type StudyReturnSession } from './services/studyReturn';
import { dismissStudyReturnActivity, getStudyReturnActivities, type StudyReturnActivity } from './services/studyReturnActivity';
import { trackEvent } from './services/analytics';
import { isSupabaseConfigured, supabase } from './services/supabaseClient';
import { captureReferralKeyFromUrl, fetchMyReferralSummary, type ReferralSummary } from './services/referralService';
import { 
  GraduationCap, ArrowRight, Library, DownloadCloud, BookOpen, MessageCircle, 
  Trash2, Calculator, BookA, Atom, FlaskConical, Dna, Bookmark, 
  TrendingUp, Landmark, Feather, WifiOff, Play,
  Leaf, Briefcase, Globe, Scale, ScrollText, BookHeart, Moon, Sun, Map, X, Trophy, Home, ArrowLeft, Search, User, LogOut, LogIn, FileText, Menu, AlertCircle
} from 'lucide-react';

// Stream Definitions
type StreamType = 'SCIENCE' | 'ARTS' | 'COMMERCIAL';

const STREAMS: { id: StreamType; label: string; icon: React.ElementType; color: string; description: string }[] = [
  { 
    id: 'SCIENCE', 
    label: 'Science', 
    icon: Atom, 
    color: 'bg-brand-600',
    description: 'Engineering, Medicine, Technology'
  }, 
  { 
    id: 'COMMERCIAL', 
    label: 'Commercial', 
    icon: TrendingUp, 
    color: 'bg-brand-600',
    description: 'Business, Accounting, Economics' 
  },
  { 
    id: 'ARTS', 
    label: 'Arts & Humanities', 
    icon: Feather, 
    color: 'bg-brand-600',
    description: 'Law, History, Languages' 
  }
];

const SUBJECTS_BY_STREAM: Record<StreamType, Subject[]> = {
  SCIENCE: [
    Subject.ENGLISH, Subject.MATHEMATICS, 
    Subject.PHYSICS, Subject.CHEMISTRY, Subject.BIOLOGY, 
    Subject.FURTHER_MATHS, Subject.AGRIC_SCIENCE, Subject.GEOGRAPHY,
    Subject.ECONOMICS, Subject.COMPUTER_STUDIES, Subject.DIGITAL_TECHNOLOGIES,
    Subject.FOODS_NUTRITION, Subject.TECHNICAL_DRAWING
  ],
  ARTS: [
    Subject.ENGLISH, Subject.MATHEMATICS,
    Subject.LITERATURE, Subject.GOVERNMENT, Subject.HISTORY, 
    Subject.CIVIC_EDUCATION, Subject.CRS, Subject.IRS, 
    Subject.FRENCH, Subject.ARABIC, Subject.GEOGRAPHY, Subject.VISUAL_ART, Subject.WOUNDS_TO_WINGS
  ],
  COMMERCIAL: [
    Subject.ENGLISH, Subject.MATHEMATICS,
    Subject.ECONOMICS, Subject.COMMERCE, Subject.GOVERNMENT,
    Subject.CRS, Subject.IRS, Subject.FINANCIAL_ACCOUNTING, Subject.MARKETING
  ]
};

const AppShell: React.FC = () => {
  const { user: supabaseUser, profile: authProfile, loading: authLoading, signOut } = useAuth();
  const [screen, setScreen] = useState<ScreenState>('HOME');
  const [resumeSession, setResumeSession] = useState<StudyReturnSession | null>(() => getStudyReturnSessionForDashboard());
  const [resumeActivities, setResumeActivities] = useState<StudyReturnActivity[]>(() => getStudyReturnActivities());
  const [studyReminderEnabled, setStudyReminderEnabled] = useState(() => {
    try { return localStorage.getItem('examply_study_reminder_enabled') === 'true'; } catch { return false; }
  });
  const [studyReminderTime, setStudyReminderTime] = useState(() => {
    try { return localStorage.getItem('examply_study_reminder_time') || '19:00'; } catch { return '19:00'; }
  });
  const [studyReminderStatus, setStudyReminderStatus] = useState('Reminders are off by default. Notifications can fire while Examply is open.');
  const [selectedExam, setSelectedExam] = useState<ExamType | null>(null);
  const [selectedStream, setSelectedStream] = useState<StreamType | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [selectedRandSubjects, setSelectedRandSubjects] = useState<Subject[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentSources, setCurrentSources] = useState<string[]>([]);
  const [practiceMode, setPracticeMode] = useState<'STUDY' | 'TEST'>('STUDY');
  const [woundsToWingsChapters, setWoundsToWingsChapters] = useState<number[]>([1]);
  const [isLoadingWoundsToWings, setIsLoadingWoundsToWings] = useState(false);
  const [woundsToWingsAccess, setWoundsToWingsAccess] = useState<'checking' | 'allowed' | 'denied'>('checking');
  const [woundsToWingsError, setWoundsToWingsError] = useState('');
  const [showLibrary, setShowLibrary] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showSavedNotes, setShowSavedNotes] = useState(false);
  const [showPublicNotes, setShowPublicNotes] = useState(() => new URLSearchParams(window.location.search).has('notesSubject'));
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  
  const [lastScore, setLastScore] = useState(0);
  const [lastTotal, setLastTotal] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  const [books, setBooks] = useState<Record<string, Book>>({}); 
  const [userProfile, setUserProfile] = useState<UserProfile>({
    level: 1,
    xp: 0,
    streak: 0,
    role: 'USER',
    timeSpent: 0,
    isBanned: false,
    showChatBot: true,
    chatBotPosition: null
  });
  const isLoggedIn = Boolean(supabaseUser);
  const [referralSummary, setReferralSummary] = useState<ReferralSummary | null>(null);
  const [cloudProgress, setCloudProgress] = useState({
    xp: 0,
    attempted: 0,
    correct: 0,
    streak: 0,
  });
  const [apkMetadata, setApkMetadata] = useState<{ version: string; updatedAt: string } | null>(null);
  const [offlineDarkMode, setOfflineDarkMode] = useState(() => {
    try {
      return localStorage.getItem('spherelearn_offline_dark_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [dismissInstallHelp, setDismissInstallHelp] = useState(() => {
    try { return localStorage.getItem('examply_install_help_dismissed') === 'true'; } catch { return false; }
  });
  const isIOSDevice = /iphone|ipad|ipod/i.test(window.navigator.userAgent);

  useEffect(() => {
    const syncResumeSession = (event: Event) => {
      setResumeSession((event as CustomEvent<StudyReturnSession | null>).detail);
    };
    const syncActivities = () => setResumeActivities(getStudyReturnActivities());
    window.addEventListener('examply:study-return-updated', syncResumeSession);
    window.addEventListener('examply:study-return-activity-updated', syncActivities);
    return () => {
      window.removeEventListener('examply:study-return-updated', syncResumeSession);
      window.removeEventListener('examply:study-return-activity-updated', syncActivities);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('examply_study_reminder_enabled', String(studyReminderEnabled));
      localStorage.setItem('examply_study_reminder_time', studyReminderTime);
    } catch { /* local storage may be unavailable */ }
    if (!studyReminderEnabled) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      setStudyReminderStatus('Allow notifications to receive reminders while Examply is open.');
      return;
    }
    setStudyReminderStatus('Reminder enabled for ' + studyReminderTime + '. Keep Examply open for the reminder to fire.');
    const checkReminder = () => {
      const now = new Date();
      const currentTime = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      if (currentTime !== studyReminderTime) return;
      const dateKey = 'examply_study_reminder_last_notified';
      const today = String(now.getFullYear()) + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      try { if (localStorage.getItem(dateKey) === today) return; } catch { /* continue */ }
      try {
        new Notification('Time to study with Examply', { body: 'Pick up where you left off and complete a short study session.' });
        localStorage.setItem(dateKey, today);
      } catch { setStudyReminderStatus('Could not show a notification on this device.'); }
    };
    checkReminder();
    const timer = window.setInterval(checkReminder, 30_000);
    return () => window.clearInterval(timer);
  }, [studyReminderEnabled, studyReminderTime]);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredInstallPrompt(event);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredInstallPrompt(null);
    };

    setIsInstalled(
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true
    );

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    setDeferredInstallPrompt(null);
  };

  const dismissInstallBanner = () => {
    setDismissInstallHelp(true);
    try { localStorage.setItem('examply_install_help_dismissed', 'true'); } catch { /* storage may be unavailable */ }
  };

  const offlineStudySurface = offlineDarkMode && !['AUTH', 'ADMIN', 'PROFILE'].includes(screen);

  useEffect(() => {
    localStorage.setItem('spherelearn_offline_dark_mode', String(offlineDarkMode));
  }, [offlineDarkMode]);

  useEffect(() => {
    captureReferralKeyFromUrl();
    fetch('/builds/metadata.json')
      .then(res => res.json())
      .then(data => setApkMetadata(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    trackEvent('app_session_start');
  }, []);

  useEffect(() => {
    try {
      // Legacy local accounts could contain plaintext passwords. Remove only the old
      // account/session records; downloaded question packs remain available offline.
      localStorage.removeItem('waExamPrep_users');
      localStorage.removeItem('waExamPrep_session');
      const savedProfile = localStorage.getItem('waExamPrep_profile');
      if (savedProfile) setUserProfile(JSON.parse(savedProfile));

      const savedBooks = localStorage.getItem('waExamPrep_books');
      if (savedBooks) setBooks(JSON.parse(savedBooks));
    } catch (error) {
      console.error('Failed to load local study data:', error);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;

    if (supabaseUser) {
      if (authProfile) {
        setUserProfile((previous) => ({ ...previous, ...authProfile }));
      } else {
        setUserProfile((previous) => ({ ...previous, id: supabaseUser.id, email: supabaseUser.email || undefined }));
      }
      return;
    }

    setUserProfile((previous) => ({
      ...previous,
      id: undefined,
      name: undefined,
      email: undefined,
      role: 'USER',
      xp: 0,
      level: 1,
      streak: 0,
    }));
  }, [authLoading, authProfile, supabaseUser]);

  useEffect(() => {
    if (!supabaseUser || !isLoggedIn) {
      setReferralSummary(null);
      return;
    }

    let active = true;
    void fetchMyReferralSummary()
      .then((summary) => {
        if (active) setReferralSummary(summary);
      })
      .catch((error) => console.warn('Referral summary unavailable:', error));

    const reconcile = async () => {
      try {
        await syncUserData(supabaseUser.id);
        const [totals, remoteAchievementKeys, fetchedRemotePacks] = await Promise.all([
          getRemoteProgressTotals(supabaseUser.id),
          getRemoteAchievementKeys(supabaseUser.id),
          getRemoteStudyPacks(supabaseUser.id),
        ]);
        if (!active) return;

        const achievementStorageKey = `examply_achievements_${supabaseUser.id}`;
        const localAchievementKeys = JSON.parse(localStorage.getItem(achievementStorageKey) || '[]') as string[];
        const mergedAchievementKeys = Array.from(new Set([...localAchievementKeys, ...remoteAchievementKeys]));
        localStorage.setItem(achievementStorageKey, JSON.stringify(mergedAchievementKeys));

        let remotePacks = fetchedRemotePacks;

        // Backfill packs downloaded before cloud library sync existed.
        const localBookKey = `waExamPrep_books_${userProfile.email || supabaseUser.email || supabaseUser.id}`;
        const localBooks = JSON.parse(localStorage.getItem(localBookKey) || '{}') as Record<string, Book>;
        if (Object.keys(localBooks).length > 0) {
          await Promise.all(Object.values(localBooks).map((book) => upsertRemoteStudyPack(supabaseUser.id, {
            packId: book.id,
            examType: String(book.examType),
            subject: String(book.subject),
            examYear: Number(book.year),
            bestScore: book.bestScore || 0,
            lastScore: book.lastScore || 0,
            attempts: book.attempts || 0,
            dateCreated: book.dateCreated,
          }).catch((error) => console.warn('Could not backfill study pack:', error))));
          remotePacks = await getRemoteStudyPacks(supabaseUser.id);
        }

        // Restore cloud-saved study packs on a new phone. Question content is fetched
        // from the same question service, while scores/attempt counts come from Supabase.
        if (remotePacks.length > 0) {
          const existingBooks = JSON.parse(localStorage.getItem(localBookKey) || '{}') as Record<string, Book>;
          const mergedBooks = { ...existingBooks };

          for (const remotePack of remotePacks) {
            const existing = mergedBooks[remotePack.packId];
            if (existing) {
              mergedBooks[remotePack.packId] = {
                ...existing,
                bestScore: Math.max(existing.bestScore || 0, remotePack.bestScore),
                lastScore: remotePack.lastScore,
                attempts: Math.max(existing.attempts || 0, remotePack.attempts),
                dateCreated: Math.min(existing.dateCreated || remotePack.dateCreated, remotePack.dateCreated),
              };
              continue;
            }

            try {
              const result = await fetchExamQuestions(
                remotePack.examType as ExamType,
                remotePack.subject as Subject,
                String(remotePack.examYear),
                remotePack.examType === ExamType.JAMB && remotePack.subject === Subject.ENGLISH ? 60 : 50
              );
              mergedBooks[remotePack.packId] = {
                id: remotePack.packId,
                examType: remotePack.examType as ExamType,
                subject: remotePack.subject as Subject,
                year: String(remotePack.examYear),
                questions: result.questions,
                sources: result.sources,
                dateCreated: remotePack.dateCreated,
                bestScore: remotePack.bestScore,
                lastScore: remotePack.lastScore,
                attempts: remotePack.attempts,
              };
            } catch (error) {
              console.warn(`Could not restore study pack ${remotePack.packId} yet:`, error);
            }
          }

          localStorage.setItem(localBookKey, JSON.stringify(mergedBooks));
          setBooks(mergedBooks);
        }

        setCloudProgress(totals);
        setUserProfile((previous) => ({
          ...previous,
          xp: totals.xp,
          level: Math.floor(totals.xp / 1000) + 1,
          streak: totals.streak,
        }));
      } catch (error) {
        console.warn('Progress sync deferred until the next connection:', error);
      }
    };

    const onOnline = () => { void reconcile(); };
    window.addEventListener('online', onOnline);
    void reconcile();

    return () => {
      active = false;
      window.removeEventListener('online', onOnline);
    };
  }, [isLoggedIn, supabaseUser]);

  // Effect to reload books when login state or user changes
  useEffect(() => {
    if (isLoggedIn && userProfile.email) {
      const bookKey = `waExamPrep_books_${userProfile.email}`;
      const savedBooks = localStorage.getItem(bookKey);
      if (savedBooks) {
        setBooks(JSON.parse(savedBooks));
      } else {
        setBooks({});
      }
    } else if (!isLoggedIn) {
       const savedBooks = localStorage.getItem('waExamPrep_books');
       if (savedBooks) setBooks(JSON.parse(savedBooks));
       else setBooks({});
    }
  }, [isLoggedIn, userProfile.email]);

  useEffect(() => {
    localStorage.setItem('waExamPrep_profile', JSON.stringify(userProfile));
  }, [userProfile]);

  // Time Tracking Effect
  useEffect(() => {
    let interval: any;
    if (isLoggedIn) {
      interval = setInterval(() => {
        setUserProfile(prev => ({
          ...prev,
          timeSpent: (prev.timeSpent || 0) + 10
        }));
      }, 10000); // Update every 10 seconds
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isLoggedIn]);

  const saveBook = (book: Book) => {
    try {
      const newBooks = { ...books, [book.id]: book };
      setBooks(newBooks);
      const bookKey = isLoggedIn && userProfile.email ? `waExamPrep_books_${userProfile.email}` : 'waExamPrep_books';
      localStorage.setItem(bookKey, JSON.stringify(newBooks));

      if (supabaseUser) {
        void upsertRemoteStudyPack(supabaseUser.id, {
          packId: book.id,
          examType: String(book.examType),
          subject: String(book.subject),
          examYear: Number(book.year),
          bestScore: book.bestScore || 0,
          lastScore: book.lastScore || 0,
          attempts: book.attempts || 0,
          dateCreated: book.dateCreated,
        }).catch((error) => console.warn('Study pack cloud sync deferred:', error));
      }
    } catch (e) {
      alert("Storage Full! Your device storage is full. Please delete some old question packs from the Library to save new ones.");
    }
  };

  const deleteBook = (bookId: string) => {
    const { [bookId]: removed, ...rest } = books;
    setBooks(rest);
    const bookKey = isLoggedIn && userProfile.email ? `waExamPrep_books_${userProfile.email}` : 'waExamPrep_books';
    localStorage.setItem(bookKey, JSON.stringify(rest));
    if (supabaseUser) {
      void deleteRemoteStudyPack(supabaseUser.id, bookId).catch((error) => console.warn('Study pack cloud delete deferred:', error));
    }
  };

  const getBookId = (exam: ExamType, subject: Subject, year: string) => `${exam}-${subject}-${year}`;

  const getSubjectIcon = (subject: Subject) => {
    switch (subject) {
      // Compulsory
      case Subject.MATHEMATICS: return <Calculator className="w-5 h-5" />;
      case Subject.ENGLISH: return <BookA className="w-5 h-5" />;
      
      // Science
      case Subject.PHYSICS: return <Atom className="w-5 h-5" />;
      case Subject.CHEMISTRY: return <FlaskConical className="w-5 h-5" />;
      case Subject.BIOLOGY: return <Dna className="w-5 h-5" />;
      case Subject.FURTHER_MATHS: return <Calculator className="w-5 h-5 text-indigo-500" />;
      case Subject.AGRIC_SCIENCE: return <Leaf className="w-5 h-5" />;
      case Subject.GEOGRAPHY: return <Map className="w-5 h-5" />;
      
      // Commercial
      case Subject.ECONOMICS: return <TrendingUp className="w-5 h-5" />;
      case Subject.COMMERCE: return <Briefcase className="w-5 h-5" />;
      
      // Arts
      case Subject.GOVERNMENT: return <Landmark className="w-5 h-5" />;
      case Subject.LITERATURE: return <Feather className="w-5 h-5" />;
      case Subject.HISTORY: return <ScrollText className="w-5 h-5" />;
      case Subject.CIVIC_EDUCATION: return <Scale className="w-5 h-5" />;
      case Subject.CRS: return <BookHeart className="w-5 h-5" />;
      case Subject.IRS: return <Moon className="w-5 h-5" />;
      case Subject.FRENCH: 
      case Subject.ARABIC: return <Globe className="w-5 h-5" />;
      
      default: return <BookOpen className="w-5 h-5" />;
    }
  };

  const years = Array.from({ length: 16 }, (_, i) => (2026 - i).toString());

  const allSubjectsWithExams = Object.values(ExamType).flatMap(exam =>
    Object.values(Subject).map(subject => ({ exam, subject }))
  );

  const filteredResults = searchQuery.trim().length > 0
    ? allSubjectsWithExams.filter(item =>
        item.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.exam.toLowerCase().includes(searchQuery.toLowerCase())
      ).slice(0, 6)
    : [];

  const handleStart = async (bookId: string) => {
     const savedBook = books[bookId];
     if (!savedBook) return;

     const previousScreen = screen;
     setScreen('LOADING');
     try {
       // Refresh saved packs through the UnifiedQuestions v2 loader. Its encrypted
       // IndexedDB cache keeps this working offline after the v2 pack has been saved.
       const questionCount = savedBook.examType === ExamType.JAMB && savedBook.subject === Subject.ENGLISH ? 60 : 50;
       const result = await fetchExamQuestions(savedBook.examType, savedBook.subject, savedBook.year, questionCount);
       const book: Book = {
         ...savedBook,
         questions: result.questions,
         sources: result.sources,
       };
       saveBook(book);

       // Increment global usage for admin tracking.
       const globalUsage = JSON.parse(localStorage.getItem('waExamPrep_global_usage') || '{}');
       const bookTitle = `${book.examType} ${book.subject} ${book.year}`;
       globalUsage[bookTitle] = (globalUsage[bookTitle] || 0) + 1;
       localStorage.setItem('waExamPrep_global_usage', JSON.stringify(globalUsage));

       trackEvent('feature_used', { name: 'practice_start', examType: book.examType, subject: book.subject, year: book.year });
       setQuestions(book.questions);
       setCurrentSources(book.sources || []);
       setActiveBookId(bookId);
       setScreen('PRACTICE');
     } catch (error) {
       console.error('Could not refresh saved pack from UnifiedQuestions v2:', error);
       setScreen(previousScreen);
       alert('Could not update this saved pack from UnifiedQuestions v2. Connect once to download the new pack, then it will be available offline.');
     }
  };

  const checkWoundsToWingsAccess = async (): Promise<boolean> => {
    if (!isSupabaseConfigured || !supabaseUser) {
      setWoundsToWingsAccess('denied');
      return false;
    }
    try {
      const { data, error } = await supabase.rpc('check_feature_access', { p_feature: 'wounds-to-wings' });
      if (error) throw error;
      const allowed = data === true;
      setWoundsToWingsAccess(allowed ? 'allowed' : 'denied');
      return allowed;
    } catch (error) {
      console.error('Wounds to Wings entitlement check failed:', error);
      setWoundsToWingsAccess('denied');
      return false;
    }
  };

  useEffect(() => {
    if (screen !== 'WOUNDS_TO_WINGS_CONFIG') return;
    let active = true;
    setWoundsToWingsAccess('checking');
    const check = async () => {
      if (!isSupabaseConfigured || !supabaseUser) {
        if (active) setWoundsToWingsAccess('denied');
        return;
      }
      try {
        const { data, error } = await supabase.rpc('check_feature_access', { p_feature: 'wounds-to-wings' });
        if (error) throw error;
        if (active) setWoundsToWingsAccess(data === true ? 'allowed' : 'denied');
      } catch (error) {
        console.error('Wounds to Wings entitlement check failed:', error);
        if (active) setWoundsToWingsAccess('denied');
      }
    };
    void check();
    return () => { active = false; };
  }, [screen, supabaseUser?.id]);

  const handleStartWoundsToWings = async () => {
    if (selectedExam !== ExamType.JAMB || selectedSubject !== Subject.WOUNDS_TO_WINGS || woundsToWingsChapters.length === 0 || isLoadingWoundsToWings) return;
    const hasAccess = await checkWoundsToWingsAccess();
    if (!hasAccess) {
      setWoundsToWingsError(supabaseUser ? 'Wounds to Wings is a premium feature. Your account does not have active premium access.' : 'Wounds to Wings is a premium feature. Sign in and activate premium access to continue.');
      return;
    }
    setIsLoadingWoundsToWings(true);
    setWoundsToWingsError('');
    try {
      const records = await fetchWoundsToWingsRecords();
      const selected = selectWoundsToWingsQuestions(records, woundsToWingsChapters);
      if (selected.length === 0) throw new Error('No valid questions were found for the selected chapters.');
      setQuestions(selected);
      setCurrentSources([
        'Wounds to Wings · curated chapter practice set',
        'JAMB-style practice; not official JAMB past questions',
        `Chapters: ${woundsToWingsChapters.slice().sort((a, b) => a - b).join(', ')}`,
      ]);
      setSelectedExam(ExamType.JAMB);
      setSelectedSubject(Subject.WOUNDS_TO_WINGS);
      setActiveBookId(null);
      setScreen('PRACTICE');
    } catch (error) {
      setWoundsToWingsError(error instanceof Error ? error.message : 'Could not load Wounds to Wings questions.');
    } finally {
      setIsLoadingWoundsToWings(false);
    }
  };

  const handleRetryFailedQuestion = (record: FailedQuestionRecord) => {
    setSelectedExam(record.examType);
    setSelectedSubject(record.subject);
    setSelectedStream(
      ([Subject.PHYSICS, Subject.CHEMISTRY, Subject.BIOLOGY, Subject.FURTHER_MATHS, Subject.AGRIC_SCIENCE] as Subject[]).includes(record.subject)
        ? 'SCIENCE'
        : ([Subject.ECONOMICS, Subject.COMMERCE] as Subject[]).includes(record.subject)
          ? 'COMMERCIAL'
          : 'ARTS'
    );
    setQuestions([record.question]);
    setCurrentSources([]);
    setActiveBookId(null);
    setPracticeMode('STUDY');
    setScreen('PRACTICE');
  };

  const handleDownload = async (year: string) => {
     if (!selectedExam || !selectedSubject) return;
     
     const bookId = getBookId(selectedExam, selectedSubject, year);
     
     setScreen('LOADING');
     try {
        const questionCount = selectedExam === ExamType.JAMB && selectedSubject === Subject.ENGLISH ? 60 : 50;
        const result = await fetchExamQuestions(selectedExam, selectedSubject, year, questionCount);
        
        const newBook: Book = {
            id: bookId,
            examType: selectedExam,
            subject: selectedSubject,
            year: year,
            questions: result.questions,
            sources: result.sources,
            dateCreated: Date.now(),
            bestScore: 0,
            lastScore: 0,
            attempts: 0,
        };
        saveBook(newBook);
        setScreen('YEAR_SELECT');
     } catch (error) {
        console.error(error);
        setScreen('YEAR_SELECT');
        alert('Failed to load questions. Please check your connection and try again.');
     }
  };

  const resetApp = () => {
    setScreen('HOME');
    setSelectedExam(null);
    setSelectedStream(null);
    setSelectedSubject(null);
    setSelectedRandSubjects([]);
    setQuestions([]);
    setCurrentSources([]);
    setPracticeMode('STUDY');
  };

  const handleFinishPractice = (score: number, total: number) => {
    setLastScore(score);
    setLastTotal(total);
    setScreen('RESULTS');

    if (activeBookId && books[activeBookId]) {
      const currentBook = books[activeBookId];
      const updatedBook = {
        ...currentBook,
        attempts: (currentBook.attempts || 0) + 1,
        lastScore: score,
        bestScore: Math.max(currentBook.bestScore || 0, score),
      };
      saveBook(updatedBook);
    }

    const xpGained = score * 10;
    setUserProfile((prev) => ({
      ...prev,
      xp: prev.xp + xpGained,
      level: Math.floor((prev.xp + xpGained) / 1000) + 1,
      streak: prev.streak + 1,
    }));

    if (supabaseUser) {
      enqueueProgress(supabaseUser.id, {
        subject: selectedSubject || 'Mixed',
        examType: selectedExam || 'Mixed',
        examYear: selectedExam === ExamType.STUDY_RAND ? 0 : Number((books[activeBookId || '']?.year || '0')),
        questionsAttempted: total,
        questionsCorrect: score,
        xpEarned: xpGained,
      });

      if (navigator.onLine) {
        void syncUserData(supabaseUser.id)
          .then(async () => {
            const totals = await getRemoteProgressTotals(supabaseUser.id);
            setCloudProgress(totals);
            setUserProfile((previous) => ({
              ...previous,
              xp: totals.xp,
              level: Math.floor(totals.xp / 1000) + 1,
              streak: totals.streak,
            }));
          })
          .catch((error) => console.warn('Post-practice cloud progress refresh deferred:', error));
      }
    }
  };

  const handleLogout = async () => {
    try {
      await signOut();
      setScreen('HOME');
      setCloudProgress({ xp: 0, attempted: 0, correct: 0, streak: 0 });
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  const handleDeleteAccount = async () => {
    if (!supabaseUser) return;
    const confirmed = window.confirm('Delete your account? This cannot be undone.');
    if (!confirmed) return;
    alert('Account deletion requires administrator confirmation. Please contact support.');
  };

  return (
    <div className={offlineStudySurface ? 'offline-dark-surface min-h-screen' : 'min-h-screen'}>
      <header className="sticky top-0 z-40 border-b border-brand-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:px-8">
          <button onClick={resetApp} className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-900">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight text-brand-900">Examply</span>
          </button>

          <div className="flex items-center gap-2">
            {<button onClick={() => setScreen('STUDY_CHAT')} className="hidden sm:flex items-center gap-2 rounded-xl p-3 text-primary-700 transition-colors hover:bg-primary-50" aria-label="Study Chat" title="Study Chat"><MessageCircle className="h-5 w-5" /><span className="hidden text-sm font-semibold sm:inline">Study Chat</span></button>}
            {<button onClick={() => setScreen('NOTE_GENERATOR')} className="hidden sm:flex items-center gap-2 rounded-xl p-3 text-primary-700 transition-colors hover:bg-primary-50" aria-label="Note Generator" title="Note Generator"><FileText className="h-5 w-5" /><span className="hidden text-sm font-semibold sm:inline">Note Generator</span></button>}
            {isLoggedIn && <button onClick={() => setShowSavedNotes(true)} className="hidden sm:flex items-center gap-2 rounded-xl p-3 text-primary-700 transition-colors hover:bg-primary-50" aria-label="Saved study notes" title="Saved study notes"><Bookmark className="h-5 w-5" /><span className="hidden text-sm font-semibold sm:inline">Study notes</span></button>}
            <button onClick={() => setScreen(isLoggedIn ? 'PROFILE' : 'AUTH')} className="p-3 hover:bg-gray-50 rounded-xl transition-colors">
              {isLoggedIn ? <User className="w-5 h-5 text-gray-700" /> : <LogIn className="w-5 h-5 text-gray-700" />}
            </button>
          </div>
        </div>
      </header>

      {!isInstalled && !dismissInstallHelp && (
        <aside className="mx-auto mt-4 max-w-6xl px-4 md:px-8" aria-label="Install Examply">
          <div className="flex items-start gap-3 rounded-2xl border border-primary-100 bg-primary-50 p-4 text-primary-950">
            <DownloadCloud className="mt-1 h-5 w-5 shrink-0 text-primary-700" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">Install Examply on your phone</p>
              <p className="mt-1 text-sm text-primary-900">
                {deferredInstallPrompt
                  ? 'Add Examply to your home screen for quicker access.'
                  : isIOSDevice
                    ? 'In Safari, tap Share, then choose “Add to Home Screen”.'
                    : 'In your browser menu (⋮), choose “Install app” or “Add to Home screen”. The wording varies by browser.'}
              </p>
              {deferredInstallPrompt && (
                <button onClick={handleInstallApp} className="mt-3 rounded-xl bg-primary-700 px-4 py-2 text-sm font-bold text-white hover:bg-primary-800">
                  Install Examply
                </button>
              )}
            </div>
            <button onClick={dismissInstallBanner} className="rounded-lg p-1 text-primary-700 hover:bg-primary-100" aria-label="Dismiss install instructions">
              <X className="h-5 w-5" />
            </button>
          </div>
        </aside>
      )}

      <main className="mx-auto max-w-6xl px-4 py-6 pb-28 md:px-8 md:py-8">
        {screen === 'HOME' && (
          <div className="mx-auto max-w-5xl space-y-7">
            <section className="px-1 py-1">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-600">Your study space</p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-brand-900 sm:text-3xl">
                Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}{isLoggedIn && supabaseUser?.email ? `, ${supabaseUser.email.split('@')[0]}` : ''}
              </h1>
              <p className="mt-1 text-sm text-brand-600">Pick up where you left off or start a focused session.</p>
            </section>

            {resumeActivities.length > 0 && (
              <section className="space-y-3" aria-label="Resume other study activities">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">Continue where you left off</h2>
                  <p className="mt-1 text-sm text-slate-500">Your tutor, note-generation, and flashcard progress are saved on this device.</p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {resumeActivities.map(activity => {
                    const isTutor = activity.activityType === 'ai_tutor';
                    const destination: ScreenState = isTutor ? 'STUDY_CHAT' : activity.activityType === 'flashcards' ? 'FLASHCARDS' : 'NOTE_GENERATOR';
                    const title = isTutor ? 'AI tutor conversation' : activity.activityType === 'notes' ? 'Study note in progress' : 'Flashcard review';
                    return (
                      <article key={activity.activityType} className="rounded-2xl border border-slate-200 bg-white p-4">
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{title} · saved locally</p>
                        <h3 className="mt-2 font-bold text-slate-900">{activity.title}</h3>
                        <p className="mt-1 line-clamp-2 text-sm text-slate-600">{activity.summary}</p>
                        <p className="mt-2 text-xs text-slate-400">Updated {new Date(activity.updatedAt).toLocaleString()}</p>
                        <div className="mt-3 flex gap-2">
                          <button onClick={() => setScreen(destination)} className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-bold text-white hover:bg-slate-700">Resume</button>
                          <button onClick={() => dismissStudyReturnActivity(activity.activityType)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Hide card</button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" aria-label="Study reminders">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-bold text-slate-900">Study reminders</h2>
                  <p className="mt-1 text-sm text-slate-500">Optional daily reminder. It runs while Examply is open and this browser supports notifications.</p>
                  <p className="mt-1 text-xs text-slate-500" role="status">{studyReminderStatus}</p>
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <input type="checkbox" checked={studyReminderEnabled} onChange={async event => {
                      if (!event.target.checked) { setStudyReminderEnabled(false); setStudyReminderStatus('Study reminders are off.'); return; }
                      if (!('Notification' in window)) { setStudyReminderStatus('This browser does not support notifications.'); return; }
                      const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
                      if (permission !== 'granted') { setStudyReminderStatus('Notifications were not allowed. Reminders remain off.'); return; }
                      setStudyReminderEnabled(true);
                      setStudyReminderStatus('Reminder enabled.');
                    }} />
                    Enable
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    <span className="sr-only">Reminder time</span>
                    <input aria-label="Reminder time" type="time" value={studyReminderTime} onChange={event => setStudyReminderTime(event.target.value)} className="rounded-lg border border-slate-200 px-2 py-2" />
                  </label>
                </div>
              </div>
            </section>

            {resumeSession && (
              <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5" aria-label="Resume your last study session">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Study return · saved locally</p>
                    <h2 className="mt-1 text-lg font-extrabold text-slate-900">Continue {String(resumeSession.subject)}</h2>
                    <p className="mt-1 text-sm text-slate-600">{String(resumeSession.examType)} · {resumeSession.mode === 'TEST' ? 'Test mode' : 'Study mode'} · Question {resumeSession.currentIndex + 1} of {resumeSession.questions.length}</p>
                    <p className="mt-1 text-xs text-slate-500">Updated {new Date(resumeSession.updatedAt).toLocaleString()}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={() => { setQuestions(resumeSession.questions); setCurrentSources(resumeSession.sources || []); setSelectedExam(resumeSession.examType); setSelectedSubject(resumeSession.subject); setPracticeMode(resumeSession.mode); if (resumeSession.metadata?.woundsToWingsChapters?.length) setWoundsToWingsChapters(resumeSession.metadata.woundsToWingsChapters); setScreen('PRACTICE'); }} className="rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700">Resume session</button>
                    <button onClick={() => { dismissStudyReturnSession(); setResumeSession(null); }} className="rounded-xl border border-emerald-300 px-3 py-3 text-sm font-semibold text-emerald-900">Dismiss</button>
                  </div>
                </div>
              </section>
            )}

            <section className="overflow-hidden rounded-2xl border border-brand-200 bg-white p-5 sm:p-7">
              <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
                <div className="max-w-xl">
                  <div className="mb-3 inline-flex items-center gap-2 rounded-md bg-brand-100 px-2.5 py-1.5 text-xs font-semibold text-brand-700">
                    <WifiOff className="h-4 w-4" /> OFFLINE-FIRST LEARNING
                  </div>
                  <h2 className="text-xl font-bold leading-tight text-brand-900 sm:text-2xl">{Object.keys(books).length ? 'Continue studying' : 'Start your preparation'}</h2>
                  <p className="mt-2 max-w-lg text-sm leading-relaxed text-brand-600 sm:text-base">
                    {Object.keys(books).length ? 'Pick up with your downloaded question packs and keep learning, even without data.' : 'Build your first study session with JAMB, WAEC and NECO past questions.'}
                  </p>
                </div>
                <button onClick={() => setScreen('STREAM_SELECT')} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-brand-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2">
                  Practice now <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </section>

            <section className="grid grid-cols-2 gap-3 sm:gap-4" aria-label="Study statistics">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <p className="text-xs font-semibold text-slate-500">Accuracy</p>
                <p className="mt-2 text-2xl font-extrabold text-slate-900">{cloudProgress.attempted ? `${Math.round((cloudProgress.correct / cloudProgress.attempted) * 100)}%` : '—'}</p>
                <p className="mt-1 text-xs text-slate-500">Across synced attempts</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <p className="text-xs font-semibold text-slate-500">Study streak</p>
                <p className="mt-2 text-2xl font-extrabold text-slate-900">{cloudProgress.streak}<span className="ml-1 text-sm font-semibold text-slate-500">days</span></p>
                <p className="mt-1 text-xs text-slate-500">Keep your routine going</p>
              </div>
            </section>

            <section>
              <div className="mb-3 flex items-end justify-between gap-3">
                <div><h2 className="text-lg font-extrabold text-slate-900">Quick start</h2><p className="mt-1 text-sm text-slate-500">Jump straight into your next study session.</p></div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <button onClick={() => setScreen('EXAM_SELECT')} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-primary-300 hover:shadow-sm">
                  <span className="rounded-xl bg-primary-50 p-3 text-primary-700"><BookOpen className="h-5 w-5" /></span><span><span className="block font-bold text-slate-900">Past questions</span><span className="mt-1 block text-xs text-slate-500">JAMB · WAEC · NECO</span></span>
                </button>
                <button onClick={() => setShowLibrary(true)} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-primary-300 hover:shadow-sm">
                  <span className="rounded-xl bg-primary-50 p-3 text-primary-700"><Library className="h-5 w-5" /></span><span><span className="block font-bold text-slate-900">My library</span><span className="mt-1 block text-xs text-slate-500">Your downloaded packs</span></span>
                </button>
                <button onClick={() => setShowPublicNotes(true)} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-primary-300 hover:shadow-sm">
                  <span className="rounded-xl bg-slate-100 p-3 text-slate-800"><BookOpen className="h-5 w-5" /></span><span><span className="block font-bold text-slate-900">Study notes</span><span className="mt-1 block text-xs text-slate-500">Browse SS1–SS3 subject notes</span></span>
                </button>
                <button onClick={() => setScreen('STUDY_RAND_SUBJECTS')} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-primary-300 hover:shadow-sm">
                  <span className="rounded-xl bg-primary-50 p-3 text-primary-700"><GraduationCap className="h-5 w-5" /></span><span><span className="block font-bold text-slate-900">Random practice</span><span className="mt-1 block text-xs text-slate-500">Mix your subjects</span></span>
                </button>
                <button onClick={() => setScreen('STUDY_CHAT')} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-primary-300 hover:shadow-sm">
                  <span className="rounded-xl bg-primary-50 p-3 text-primary-700"><MessageCircle className="h-5 w-5" /></span><span><span className="block font-bold text-slate-900">Study Chat</span><span className="mt-1 block text-xs text-slate-500">Chat with AI and create notes</span></span>
                </button>
                <button onClick={() => setScreen('FLASHCARDS')} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-primary-300 hover:shadow-sm">
                  <span className="rounded-xl bg-primary-50 p-3 text-primary-700"><BookA className="h-5 w-5" /></span><span><span className="block font-bold text-slate-900">Flashcards</span><span className="mt-1 block text-xs text-slate-500">Create and review offline</span></span>
                </button>
              </div>
            </section>

            <FailureRoom userId={supabaseUser?.id} books={books} compact onOpen={() => setScreen('FAILURE_ROOM')} onRetry={handleRetryFailedQuestion} />

          </div>
        )}

        {screen === 'FAILURE_ROOM' && (
          <div className="mx-auto max-w-5xl animate-fade-in">
            <button onClick={() => setScreen('HOME')} className="mb-6 inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-900">
              <ArrowLeft className="h-4 w-4" /> Back to Home
            </button>
            <div className="mb-5">
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Failure Room</h1>
              <p className="mt-1 text-sm text-slate-500">Review missed questions, understand mistakes, and retry them when ready.</p>
            </div>
            <FailureRoom userId={supabaseUser?.id} books={books} onRetry={handleRetryFailedQuestion} />
          </div>
        )}

        {screen === 'STREAM_SELECT' && (
          <div className="animate-fade-in mx-auto max-w-4xl">
            <button onClick={() => setScreen('HOME')} className="mb-8 flex items-center gap-2 text-sm font-bold text-gray-400 transition-colors hover:text-primary-600"><ArrowLeft className="h-4 w-4" /> Back to Home</button>
            <h2 className="mb-3 text-3xl font-black text-gray-900 sm:text-4xl">Choose your stream</h2>
            <p className="mb-8 text-gray-500">Choose your subject group to find the right exam question packs.</p>
            <div className="grid gap-4 sm:grid-cols-3">
              {STREAMS.map(stream => (
                <button key={stream.id} onClick={() => { setSelectedStream(stream.id); setScreen('EXAM_SELECT'); }} className="rounded-2xl border border-gray-100 bg-white p-6 text-left transition-all hover:border-primary-300 hover:shadow-lg">
                  <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${stream.color} text-white`}><stream.icon className="h-6 w-6" /></div>
                  <h3 className="font-black text-gray-900">{stream.label}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-500">{stream.description}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {screen === 'EXAM_SELECT' && selectedStream && (
          <div className="animate-fade-in max-w-4xl mx-auto">
            <button onClick={() => setScreen('HOME')} className="mb-8 flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-primary-600 transition-colors"><ArrowLeft className="w-4 h-4" /> Back</button>
            <h2 className="text-4xl font-black text-gray-900 mb-3">Choose your exam</h2>
            <p className="text-gray-500 mb-10">Select a past-question bank to download for offline study.</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Object.values(ExamType).filter(e => e !== ExamType.STUDY_RAND).map(exam => (
                <button key={exam} onClick={() => { setSelectedExam(exam); setScreen('SUBJECT_SELECT'); }} className="min-h-32 rounded-2xl border border-gray-200 bg-white p-5 text-left transition-all hover:border-primary-300 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2">
                  <h3 className="text-xl font-black text-gray-900">{exam}</h3>
                  <p className="mt-2 text-sm text-gray-500">Past questions and offline practice.</p>
                </button>
              ))}
              <button
                onClick={() => {
                  setSelectedExam(ExamType.JAMB);
                  setSelectedSubject(Subject.WOUNDS_TO_WINGS);
                  setWoundsToWingsChapters([1]);
                  setPracticeMode('STUDY');
                  setWoundsToWingsError('');
                  setScreen('WOUNDS_TO_WINGS_CONFIG');
                }}
                className="min-h-32 rounded-2xl border border-primary-200 bg-primary-50 p-5 text-left transition-all hover:border-primary-400 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
                aria-label="Open Wounds to Wings revision"
              >
                <span className="text-xs font-bold uppercase tracking-wider text-primary-700">Revision material</span>
                <h3 className="mt-2 text-xl font-black text-gray-900">Wounds to Wings</h3>
                <p className="mt-2 text-sm text-gray-600">Chapter-based JAMB-style practice.</p>
              </button>
            </div>
          </div>
        )}

        {screen === 'SUBJECT_SELECT' && selectedExam && selectedStream && (
          <div className="animate-fade-in max-w-4xl mx-auto">
            <button onClick={() => setScreen('EXAM_SELECT')} className="mb-8 flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-primary-600 transition-colors"><ArrowLeft className="w-4 h-4" /> Back to Exams</button>
            <h2 className="text-4xl font-black text-gray-900 mb-8">Select a subject</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {SUBJECTS_BY_STREAM[selectedStream].filter(subject => selectedExam === ExamType.JAMB || subject !== Subject.WOUNDS_TO_WINGS).map(subject => (
                <button key={subject} onClick={() => { setSelectedSubject(subject); if (selectedExam === ExamType.JAMB && subject === Subject.WOUNDS_TO_WINGS) { setWoundsToWingsChapters([1]); setPracticeMode('STUDY'); setScreen('WOUNDS_TO_WINGS_CONFIG'); } else { setScreen('YEAR_SELECT'); } }} className="p-5 bg-white border border-gray-100 rounded-2xl text-left hover:border-primary-300 hover:shadow-lg transition-all flex items-center gap-4">
                  <div className="w-11 h-11 bg-primary-50 text-primary-600 rounded-xl flex items-center justify-center">{getSubjectIcon(subject)}</div>
                  <span className="font-black text-gray-900">{subject}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {screen === 'WOUNDS_TO_WINGS_CONFIG' && selectedExam === ExamType.JAMB && selectedSubject === Subject.WOUNDS_TO_WINGS && (
          <div className="mx-auto max-w-3xl animate-fade-in">
            <button onClick={() => setScreen('SUBJECT_SELECT')} className="mb-6 flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-primary-600"><ArrowLeft className="h-4 w-4" /> Back to JAMB subjects</button>
            <p className="text-xs font-bold uppercase tracking-widest text-primary-600">JAMB UTME · Independent subject</p>
            <h1 className="mt-2 text-3xl font-black text-gray-900">Wounds to Wings</h1>
            <p className="mt-2 text-sm text-gray-500">Choose chapters for a mixed-question practice session. Chapter 1 is selected by default.</p>
            {woundsToWingsAccess !== 'allowed' ? (
              <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5" aria-live="polite">
                <h2 className="font-bold text-amber-950">Premium feature</h2>
                <p className="mt-2 text-sm text-amber-900">Wounds to Wings requires active premium access. Sign in and have your premium entitlement activated to unlock the chapters and questions.</p>
                {woundsToWingsAccess === 'checking' && <p className="mt-3 text-sm text-amber-800">Checking premium access…</p>}
                {!supabaseUser && <button onClick={() => setScreen('AUTH')} className="mt-4 rounded-xl bg-primary-700 px-5 py-3 text-sm font-bold text-white hover:bg-primary-800">Sign in</button>}
                {woundsToWingsAccess === 'denied' && supabaseUser && <p className="mt-3 text-sm text-amber-800">No active premium entitlement was found for this account.</p>}
              </section>
            ) : (
            <section className="mt-6 rounded-2xl border border-gray-200 bg-white p-5">
              <h2 className="font-bold text-gray-900">Select chapters</h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {Array.from({ length: 11 }, (_, index) => index + 1).map(chapter => (
                  <label key={chapter} className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-200 p-3 text-sm font-medium text-gray-800 hover:border-primary-300">
                    <input type="checkbox" checked={woundsToWingsChapters.includes(chapter)} onChange={event => setWoundsToWingsChapters(current => event.target.checked ? [...current, chapter].sort((a, b) => a - b) : current.filter(value => value !== chapter))} />
                    Chapter {chapter}{chapter === 1 ? ' · Reality Check' : ''}
                  </label>
                ))}
              </div>
              <div className="mt-6">
                <h2 className="font-bold text-gray-900">Question focus</h2>
                <p className="mt-1 text-sm text-gray-600">Mixed questions</p>
              </div>
              <div className="mt-5">
                <h2 className="font-bold text-gray-900">Mode</h2>
                <div className="mt-3 flex gap-3">
                  {(['STUDY', 'TEST'] as const).map(mode => <button key={mode} onClick={() => setPracticeMode(mode)} aria-pressed={practiceMode === mode} className={`rounded-xl border px-5 py-3 text-sm font-bold transition ${practiceMode === mode ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`}>{mode === 'STUDY' ? 'Practice with explanations' : 'Test mode'}</button>)}
                </div>
              </div>
              <p className="mt-4 text-sm text-gray-600" aria-live="polite">Expected question count: {woundsToWingsChapters.length * 30}. The set is mixed across the chapters you select.</p>
              {woundsToWingsError && <div role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{woundsToWingsError}</div>}
              <button disabled={woundsToWingsChapters.length === 0 || isLoadingWoundsToWings} onClick={handleStartWoundsToWings} className="mt-5 w-full rounded-xl bg-primary-700 px-5 py-4 font-bold text-white hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-50">{isLoadingWoundsToWings ? 'Loading questions…' : `Start ${practiceMode === 'STUDY' ? 'study' : 'test'} session`}</button>
            </section>
            )}
          </div>
        )}

        {screen === 'YEAR_SELECT' && selectedExam && selectedSubject && (
            <div className="animate-fade-in max-w-4xl mx-auto">
                <button onClick={() => setScreen('SUBJECT_SELECT')} className="mb-8 flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-primary-600 transition-colors">
                    <ArrowLeft className="w-4 h-4" /> Back to Subjects
                </button>

                <div className="relative mb-8 overflow-hidden rounded-2xl border border-brand-200 bg-brand-900 p-5 sm:p-7">
                    <div className="relative z-10 flex items-center justify-between">
                        <div>
                            <span className="mb-3 inline-block rounded-md bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-white">
                                {selectedExam} Question Bank
                            </span>
                            <h2 className="text-4xl font-black text-white">{selectedSubject}</h2>
                        </div>
                        <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                            <div className="text-white">
                                {getSubjectIcon(selectedSubject)}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="flex items-center justify-between mb-8">
                     <h3 className="text-xl font-black text-gray-900">Yearly Packs</h3>
                     <div className="flex bg-gray-100 p-1.5 rounded-2xl">
                        <button 
                            onClick={() => setPracticeMode('STUDY')}
                            className={`px-5 py-2 text-xs font-black rounded-xl transition-all ${practiceMode === 'STUDY' ? 'bg-white shadow-md text-primary-600' : 'text-gray-500'}`}
                        >
                            STUDY
                        </button>
                        <button 
                            onClick={() => setPracticeMode('TEST')}
                            className={`px-5 py-2 text-xs font-black rounded-xl transition-all ${practiceMode === 'TEST' ? 'bg-white shadow-md text-primary-600' : 'text-gray-500'}`}
                        >
                            TEST
                        </button>
                     </div>
                </div>
                
                <div className="grid grid-cols-1 gap-4">
                    {years.map((year) => {
                        const bookId = getBookId(selectedExam, selectedSubject, year);
                        const isDownloaded = !!books[bookId];
                        const book = books[bookId];

                        return (
                            <div key={year} className="group bg-white p-5 rounded-xl border border-gray-100 hover:border-primary-200 hover:shadow-sm transition-all flex items-center justify-between">
                                <div className="flex items-center gap-5">
                                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center font-black text-xl shadow-inner ${isDownloaded ? 'bg-primary-50 text-primary-600' : 'bg-gray-50 text-gray-300'}`}>
                                        {year.slice(2)}
                                    </div>
                                    <div>
                                        <div className="font-black text-gray-900 text-lg">{year} Papers</div>
                                        <div className="text-xs font-bold flex items-center gap-3">
                                            {isDownloaded ? (
                                                <>
                                                    <span className="text-primary-600 flex items-center gap-1"><WifiOff className="w-3.5 h-3.5"/> OFFLINE READY</span>
                                                    {book.bestScore !== undefined && (book.attempts || 0) > 0 && (
                                                        <span className="text-primary-500 flex items-center gap-1">
                                                            <Trophy className="w-3.5 h-3.5" /> Best: {book.bestScore}/{book.questions.length}
                                                        </span>
                                                    )}
                                                </>
                                            ) : (
                                                <span className="text-gray-400">Not Downloaded</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3">
                                    {isDownloaded ? (
                                        <>
                                            <button 
                                                onClick={() => handleStart(bookId)}
                                                className="px-6 py-3 bg-primary-600 text-white font-black rounded-2xl hover:bg-primary-700 shadow-lg shadow-primary-500/20 transition-all flex items-center gap-2"
                                            >
                                                <Play className="w-4 h-4 fill-current" /> START
                                            </button>
                                            <button 
                                                onClick={() => { if(confirm('Delete this pack?')) deleteBook(bookId); }}
                                                className="p-3 text-gray-300 hover:text-red-600 hover:bg-red-50 rounded-2xl transition-all"
                                            >
                                                <Trash2 className="w-5 h-5" />
                                            </button>
                                        </>
                                    ) : (
                                        <button 
                                            onClick={() => handleDownload(year)}
                                            className="px-6 py-3 bg-gray-50 text-gray-600 font-black rounded-2xl hover:bg-primary-600 hover:text-white transition-all flex items-center gap-2 group-hover:shadow-md"
                                        >
                                            <DownloadCloud className="w-4 h-4" /> DOWNLOAD
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        )}

        {screen === 'LOADING' && (
             <LoadingScreen message={`Downloading ${selectedExam} ${selectedSubject} question pack...`} />
        )}

        {screen === 'PRACTICE' && selectedExam && selectedSubject && (
            <PracticeSession 
                questions={questions}
                books={books}
                onRetryFailedQuestion={handleRetryFailedQuestion}
                sources={currentSources}
                examType={selectedExam}
                subject={selectedSubject}
                mode={practiceMode}
                woundsToWingsChapters={selectedSubject === Subject.WOUNDS_TO_WINGS ? woundsToWingsChapters : undefined}
                onFinish={handleFinishPractice}
                onBack={() => setScreen(selectedExam === ExamType.STUDY_RAND ? 'STUDY_RAND_SUBJECTS' : selectedSubject === Subject.WOUNDS_TO_WINGS ? 'WOUNDS_TO_WINGS_CONFIG' : 'YEAR_SELECT')}
            />
        )}

        {screen === 'RESULTS' && selectedExam && selectedSubject && (
            <Results 
                score={lastScore}
                total={lastTotal}
                examType={selectedExam}
                subject={selectedSubject}
                onRetry={() => setScreen('PRACTICE')}
                onHome={resetApp}
            />
        )}

        {screen === 'PROFILE' && (
            <Profile
                user={userProfile}
                books={books}
                isLoggedIn={isLoggedIn}
                cloudProgress={cloudProgress}
                onDeleteBook={deleteBook}
                onBack={resetApp}
                onLogout={handleLogout}
                onDeleteAccount={handleDeleteAccount}
                onLogin={() => setScreen('AUTH')}
                onOpenAdmin={() => setScreen('ADMIN')}
                onUpdateSettings={(settings) => setUserProfile(prev => ({ ...prev, ...settings }))}
                referralSummary={referralSummary}
            />
        )}

        {screen === 'ADMIN' && (
            <AdminDashboard
                onBack={resetApp}
            />
        )}

        {screen === 'STUDY_RAND_SUBJECTS' && (
          <div className="animate-fade-in max-w-4xl mx-auto">
            <button onClick={() => setScreen('HOME')} className="mb-8 flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-primary-600 transition-colors">
              <ArrowLeft className="w-4 h-4" /> Back to Home
            </button>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
                 <div>
                    <h2 className="text-4xl font-bold text-gray-900 mb-2 tracking-tight">Randomized Study</h2>
                    <p className="text-lg text-gray-500 font-medium">Select subjects to take a 60-question random quiz.</p>
                 </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-12">
              {Object.values(Subject).map((sub) => {
                const hasDownloadedData = (Object.values(books) as Book[]).some((book) => book.subject === sub && book.questions.length > 0);
                if (!hasDownloadedData) return null;

                return (
                  <button
                    key={sub}
                    onClick={() => {
                      setSelectedRandSubjects(prev =>
                        prev.includes(sub) ? prev.filter(s => s !== sub) : [...prev, sub]
                      );
                    }}
                    className={`flex items-center p-5 border rounded-2xl transition-all text-left group ${selectedRandSubjects.includes(sub) ? 'border-primary-500 bg-primary-50' : 'bg-white border-gray-100 hover:border-primary-300'}`}
                  >
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center mr-4 transition-all ${selectedRandSubjects.includes(sub) ? 'bg-primary-600 text-white' : 'bg-gray-50 text-gray-400 group-hover:bg-primary-50 group-hover:text-primary-600'}`}>
                        {getSubjectIcon(sub)}
                    </div>
                    <span className={`font-bold ${selectedRandSubjects.includes(sub) ? 'text-primary-900' : 'text-gray-700 group-hover:text-gray-900'}`}>{sub}</span>
                  </button>
                );
              })}
            </div>

            <div className="sticky bottom-24 md:bottom-8 flex justify-center">
               <button
                  disabled={selectedRandSubjects.length === 0}
                  onClick={() => {
                    // Gather questions from the packs already stored for offline use.
                    const pool: Question[] = (Object.values(books) as Book[])
                      .filter((book) => selectedRandSubjects.includes(book.subject))
                      .flatMap((book) => book.questions);

                    if (pool.length === 0) {
                      alert("No questions found for the selected subjects.");
                      return;
                    }

                    // Shuffle pool
                    const shuffled = [...pool].sort(() => 0.5 - Math.random());
                    const selected = shuffled.slice(0, 60);

                    setQuestions(selected);
                    setSelectedExam(ExamType.STUDY_RAND);
                    setSelectedSubject(selectedRandSubjects.join(', ') as any); // Just for display
                    setPracticeMode('TEST');
                    setScreen('PRACTICE');
                  }}
                  className="px-12 py-5 bg-primary-600 text-white font-black rounded-2xl hover:bg-primary-700 shadow-lg shadow-primary-500/40 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-3 scale-110"
               >
                  START RANDOM QUIZ <ArrowRight className="w-5 h-5" />
               </button>
            </div>
          </div>
        )}

        {screen === 'STUDY_CHAT' && (
          <StudyChat
            onBack={resetApp}
            onSignIn={() => setScreen('AUTH')}
          />
        )}

        {screen === 'NOTE_GENERATOR' && (
          <StudyNoteGenerator onBack={resetApp} onSignIn={() => setScreen('AUTH')} />
        )}

        {screen === 'FLASHCARDS' && (
          <FlashcardStudy onBack={resetApp} />
        )}

        {screen === 'AUTH' && (
          <Auth
            onAuthComplete={(profile) => {
              setUserProfile(profile);
              setScreen('HOME');
            }}
            onBack={() => setScreen('HOME')}
          />
        )}
      </main>

      {showPublicNotes && <PublicStudyLibrary onClose={() => setShowPublicNotes(false)} />}

      {showSavedNotes && <StudyNotesLibrary onClose={() => setShowSavedNotes(false)} />}

      {/* Mobile primary navigation: keep core destinations within thumb reach. */}
      {!['AUTH', 'ADMIN', 'PROFILE', 'PRACTICE', 'RESULTS', 'LOADING'].includes(screen) && (
        <>
          {showMoreMenu && (
            <>
              <button aria-label="Close More menu" className="fixed inset-0 z-40 bg-black/20 sm:hidden" onClick={() => setShowMoreMenu(false)} />
              <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-3 z-50 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl sm:hidden" role="menu" aria-label="More options">
                <button role="menuitem" onClick={() => { setShowMoreMenu(false); setShowLibrary(true); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"><Library className="h-5 w-5 text-slate-500" /> My library</button>
                {isLoggedIn && <button role="menuitem" onClick={() => { setShowMoreMenu(false); setShowSavedNotes(true); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"><Bookmark className="h-5 w-5 text-slate-500" /> Saved study notes</button>}
                <button role="menuitem" onClick={() => { setShowMoreMenu(false); setScreen('NOTE_GENERATOR'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"><FileText className="h-5 w-5 text-slate-500" /> Create study note</button>
                <button role="menuitem" onClick={() => { setShowMoreMenu(false); setScreen('FAILURE_ROOM'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"><AlertCircle className="h-5 w-5 text-slate-500" /> Failure Room</button>
                <button role="menuitem" onClick={() => { setShowMoreMenu(false); setOfflineDarkMode(value => !value); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50">{offlineDarkMode ? <Sun className="h-5 w-5 text-slate-500" /> : <Moon className="h-5 w-5 text-slate-500" />} {offlineDarkMode ? 'Use light appearance' : 'Use dark appearance'}</button>
                <button role="menuitem" onClick={() => { setShowMoreMenu(false); setScreen(isLoggedIn ? 'PROFILE' : 'AUTH'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50">{isLoggedIn ? <User className="h-5 w-5 text-slate-500" /> : <LogIn className="h-5 w-5 text-slate-500" />} {isLoggedIn ? 'Account' : 'Sign in'}</button>
              </div>
            </>
          )}
          <nav aria-label="Primary navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-1 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur-xl sm:hidden">
            <div className="mx-auto grid max-w-lg grid-cols-5 gap-1">
              <button onClick={() => { setShowMoreMenu(false); resetApp(); }} aria-current={screen === 'HOME' ? 'page' : undefined} className={['flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold transition', screen === 'HOME' ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-50'].join(' ')}><Home className="h-5 w-5" /><span>Home</span></button>
              <button onClick={() => { setShowMoreMenu(false); setScreen('STREAM_SELECT'); }} aria-current={['STREAM_SELECT', 'EXAM_SELECT', 'SUBJECT_SELECT', 'YEAR_SELECT'].includes(screen) ? 'page' : undefined} className={['flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold transition', ['STREAM_SELECT', 'EXAM_SELECT', 'SUBJECT_SELECT', 'YEAR_SELECT'].includes(screen) ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-50'].join(' ')}><BookOpen className="h-5 w-5" /><span>Learn</span></button>
              <button onClick={() => { setShowMoreMenu(false); setScreen('STUDY_RAND_SUBJECTS'); }} aria-current={screen === 'STUDY_RAND_SUBJECTS' ? 'page' : undefined} className={['flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold transition', screen === 'STUDY_RAND_SUBJECTS' ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-50'].join(' ')}><GraduationCap className="h-5 w-5" /><span>Practice</span></button>
              <button onClick={() => { setShowMoreMenu(false); setScreen('STUDY_CHAT'); }} aria-current={screen === 'STUDY_CHAT' ? 'page' : undefined} className={['flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold transition', screen === 'STUDY_CHAT' ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-50'].join(' ')}><MessageCircle className="h-5 w-5" /><span>AI Tutor</span></button>
              <button onClick={() => setShowMoreMenu(value => !value)} aria-expanded={showMoreMenu} aria-haspopup="menu" className={['flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold transition', showMoreMenu ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-50'].join(' ')}><Menu className="h-5 w-5" /><span>More</span></button>
            </div>
          </nav>
        </>
      )}

      {/* Library Modal */}
      {showLibrary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/60 p-0 backdrop-blur-md animate-fade-in sm:p-6" onClick={(e) => { if(e.target === e.currentTarget) setShowLibrary(false); }}>
            <div className={`${offlineStudySurface ? 'offline-dark-surface bg-slate-900 border-slate-800' : 'bg-[#fafafa] border-white'} rounded-none sm:rounded-2xl w-full h-[100dvh] sm:h-auto max-w-xl max-h-[100dvh] sm:max-h-[85vh] flex flex-col shadow-[0_0_50px_rgba(0,0,0,0.1)] overflow-hidden animate-scale-in border`}>
                <div className="px-4 py-4 sm:px-6 sm:py-5 border-b border-gray-100 flex justify-between items-center bg-white">
                    <div className="flex items-center gap-4">
                        <div className="bg-primary-50 p-3 rounded-2xl">
                          <Library className="w-6 h-6 text-primary-600" />
                        </div>
                        <div>
                          <h3 className="font-black text-gray-900 text-xl">My Library</h3>
                          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">{Object.keys(books).length} Saved Packs</p>
                        </div>
                    </div>
                    <button onClick={() => setShowLibrary(false)} className="p-3 hover:bg-gray-100 rounded-2xl text-gray-400 transition-all">
                        <X className="w-6 h-6" />
                    </button>
                </div>
                
                <div className="overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-3 flex-1 sidebar-scrollbar bg-gray-50/50">
                    {Object.keys(books).length === 0 ? (
                        <div className="text-center text-gray-400 py-16 flex flex-col items-center">
                            <div className="bg-white p-6 rounded-xl mb-4 shadow-sm">
                                 <Library className="w-12 h-12 text-gray-200" />
                            </div>
                            <p className="text-lg font-black text-gray-900">Your library is empty.</p>
                            <p className="text-sm font-medium mt-1">Download packs to study offline.</p>
                        </div>
                    ) : (
                        (Object.values(books) as Book[]).sort((a,b) => b.dateCreated - a.dateCreated).map((book) => (
                            <div key={book.id} className="flex items-center justify-between p-5 bg-white border border-gray-100 rounded-xl hover:border-primary-300 transition-all shadow-sm hover:shadow-sm group">
                                <div className="flex items-center gap-5">
                                    <div className="w-14 h-14 rounded-2xl bg-gray-50 flex items-center justify-center text-gray-300 font-black text-lg group-hover:bg-primary-50 group-hover:text-primary-600 transition-all relative">
                                        {book.year.slice(2)}
                                        {book.bestScore !== undefined && (book.attempts || 0) > 0 && book.bestScore > (book.questions.length * 0.8) && (
                                            <div className="absolute -top-1 -right-1 w-4 h-4 bg-primary-600 rounded-full border-2 border-white animate-pulse"></div>
                                        )}
                                    </div>
                                    <div>
                                        <div className="font-black text-gray-900 text-lg leading-tight">{book.subject}</div>
                                        <div className="text-xs text-gray-400 font-black flex items-center gap-3 mt-1">
                                            <span className="text-primary-600">{book.examType}</span>
                                            {book.bestScore !== undefined && (book.attempts || 0) > 0 && (
                                                <span className="text-primary-600 flex items-center gap-1">
                                                    <Trophy className="w-3.5 h-3.5" />
                                                    {book.bestScore}/{book.questions.length}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div className="flex gap-3">
                                    <button 
                                        onClick={() => { handleStart(book.id); setShowLibrary(false); }} 
                                        className="p-3.5 bg-primary-600 text-white rounded-2xl hover:bg-primary-700 shadow-lg shadow-primary-500/20 transition-all"
                                        title="Start Practice"
                                    >
                                        <Play className="w-4 h-4 fill-current" />
                                    </button>
                                    <button 
                                        onClick={() => { 
                                            if(window.confirm(`Delete ${book.examType} ${book.subject} ${book.year}?`)) {
                                                deleteBook(book.id);
                                            }
                                        }} 
                                        className="p-3.5 bg-gray-50 text-gray-300 rounded-2xl hover:bg-red-50 hover:text-red-600 transition-all"
                                        title="Delete Pack"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
                 <div className="p-4 sm:p-6 bg-white border-t border-gray-50 text-center">
                    <button onClick={() => setShowLibrary(false)} className="w-full py-4 bg-gray-50 text-sm font-black text-gray-400 rounded-2xl hover:text-primary-600 hover:bg-primary-50 transition-all">
                        CLOSE LIBRARY
                    </button>
                </div>
            </div>
        </div>
      )}

    </div>
  );
};

const App: React.FC = () => (
  <AuthProvider>
    <AppShell />
  </AuthProvider>
);

export default App;
