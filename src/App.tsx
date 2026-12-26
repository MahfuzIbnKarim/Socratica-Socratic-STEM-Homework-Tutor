import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { User } from 'firebase/auth';
import { TopNav, type ActiveTab } from './components/TopNav';
import { ProblemStarter, type UploadedImage } from './components/ProblemStarter';
import { DiagramStage } from './components/DiagramStage';
import { SocraticChat } from './components/SocraticChat';
import { HistoryView } from './components/HistoryView';
import { ExamplesView, MethodView } from './components/MethodView';
import {
  subscribeToAuth,
  signInWithGoogle,
  signOutUser,
  subscribeToUserSessions,
  createFirestoreSession,
  updateFirestoreSessionProgress,
  updateFirestoreSessionTitle,
  saveFirestoreMessage,
  updateFirestoreMessageDiagrams,
  fetchSessionMessages,
  deleteFirestoreSession,
} from './lib/firebase';
import {
  buildDiagramCacheKey,
  getCachedDiagram,
  saveCachedDiagram,
} from './lib/diagramCache';
import type {
  DiagramApiResponse,
  DiagramRef,
  RenderedDiagram,
  SampleProblem,
  StemSubject,
  TutorMessage,
  TutorSession,
  TutorTurnApiResponse,
} from './types';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : `Request failed with status ${res.status}`
    );
  }
  return data as T;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('workspace');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Synced sessions (Firestore) + Guest local sessions
  const [cloudSessions, setCloudSessions] = useState<TutorSession[]>([]);
  const [guestSessions, setGuestSessions] = useState<TutorSession[]>([]);
  const [guestMessagesMap, setGuestMessagesMap] = useState<Record<string, TutorMessage[]>>({});
  const [sessionsLoading, setSessionsLoading] = useState(false);

  // Active workspace state
  const [preferredSubject, setPreferredSubject] = useState<StemSubject>('calculus');
  const [activeSession, setActiveSession] = useState<TutorSession | null>(null);
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [diagrams, setDiagrams] = useState<RenderedDiagram[]>([]);
  const [activeDiagramId, setActiveDiagramId] = useState<string | null>(null);
  const [suggestedCompanions, setSuggestedCompanions] = useState<string[]>([]);

  // Request & UI feedback state
  const [isTutorThinking, setIsTutorThinking] = useState(false);
  const [isGeneratingDiagram, setIsGeneratingDiagram] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const migratedIdsRef = useRef<Set<string>>(new Set());

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Subscribe to Firestore sessions when authenticated
  useEffect(() => {
    if (!authReady || !user?.uid) {
      setCloudSessions([]);
      setSessionsLoading(false);
      return;
    }

    setSessionsLoading(true);
    const unsub = subscribeToUserSessions(
      user.uid,
      (items) => {
        setCloudSessions(items);
        setSessionsLoading(false);
      },
      (err) => {
        setSessionsLoading(false);
        setWorkspaceError(err.message);
      }
    );

    return unsub;
  }, [authReady, user?.uid]);

  // Seamlessly migrate any active guest session to Firestore upon Google sign-in
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    if (guestSessions.length === 0) return;

    const uid = user.uid;
    const toMigrate = guestSessions.filter((s) => !migratedIdsRef.current.has(s.id));
    if (toMigrate.length === 0) return;

    const migrate = async () => {
      for (const gs of toMigrate) {
        migratedIdsRef.current.add(gs.id);
        const syncedSession: TutorSession = {
          ...gs,
          ownerUid: uid,
          isLocalOnly: false,
        };
        try {
          await createFirestoreSession(uid, syncedSession);
          const localMsgs = guestMessagesMap[gs.id] || [];
          for (const m of localMsgs) {
            await saveFirestoreMessage(uid, syncedSession.id, {
              ...m,
              ownerUid: uid,
            });
          }
          setActiveSession((prev) =>
            prev && prev.id === gs.id ? syncedSession : prev
          );
        } catch (err) {
          console.error('Could not migrate guest session:', err);
        }
      }
      setGuestSessions([]);
      setSyncNotice('Your session has been synced to your Google account.');
      setTimeout(() => setSyncNotice(null), 4000);
    };

    void migrate();
  }, [authReady, user?.uid, guestSessions, guestMessagesMap]);

  const allSessions = useMemo(() => {
    if (user) return cloudSessions;
    return guestSessions;
  }, [user, cloudSessions, guestSessions]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setWorkspaceError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        setWorkspaceError(`Could not sign in: ${msg}`);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      setActiveSession(null);
      setMessages([]);
      setDiagrams([]);
      setActiveDiagramId(null);
      setSuggestedCompanions([]);
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Could not sign out.');
    }
  };

  const persistGuestState = useCallback(
    (session: TutorSession, nextMessages: TutorMessage[]) => {
      setGuestSessions((prev) => {
        const exists = prev.some((s) => s.id === session.id);
        const updated = exists
          ? prev.map((s) => (s.id === session.id ? session : s))
          : [session, ...prev];
        return updated.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      });
      setGuestMessagesMap((prev) => ({
        ...prev,
        [session.id]: nextMessages,
      }));
    },
    []
  );

  // Generate SVG diagram for a given DiagramRef and store in IndexedDB
  const renderDiagramOnServer = useCallback(
    async (
      session: TutorSession,
      target: RenderedDiagram,
      tutorContext: string,
      allowSolutionDetails: boolean
    ) => {
      setIsGeneratingDiagram(true);
      setDiagrams((prev) => {
        const exists = prev.some((d) => d.id === target.id);
        if (exists) {
          return prev.map((d) =>
            d.id === target.id ? { ...d, isLoading: true, error: undefined } : d
          );
        }
        return [...prev, { ...target, isLoading: true, error: undefined }];
      });
      setActiveDiagramId(target.id);

      try {
        const result = await postJson<DiagramApiResponse>('/api/diagram/generate', {
          subject: session.subject,
          problemText: session.problemText,
          stepNumber: target.stepNumber,
          label: target.label,
          diagramType: target.diagramType,
          prompt: target.prompt,
          tutorContext,
          allowSolutionDetails,
        });

        await saveCachedDiagram({
          key: buildDiagramCacheKey(session.id, target.id),
          svg: result.svg,
          caption: result.caption || target.caption,
          legendItems: result.legendItems || [],
          updatedAt: Date.now(),
        });

        setDiagrams((prev) =>
          prev.map((d) =>
            d.id === target.id
              ? {
                  ...d,
                  svg: result.svg,
                  caption: result.caption || d.caption,
                  legendItems: result.legendItems || [],
                  isLoading: false,
                  error: undefined,
                }
              : d
          )
        );
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : 'Diagram generation failed.';
        setDiagrams((prev) =>
          prev.map((d) =>
            d.id === target.id
              ? { ...d, isLoading: false, error: errMsg }
              : d
          )
        );
      } finally {
        setIsGeneratingDiagram(false);
      }
    },
    []
  );

  // 1. Start a brand new Socratic tutoring session
  const handleStartProblem = async ({
    subject,
    problemText,
    image,
  }: {
    subject: StemSubject;
    problemText: string;
    image: UploadedImage | null;
  }) => {
    setWorkspaceError(null);
    setPreferredSubject(subject);
    setActiveTab('workspace');
    setIsTutorThinking(true);

    const uid = user?.uid || 'guest';
    const sessionId = makeId('sess');
    const now = Date.now();
    const effectiveProblemText =
      problemText || `Uploaded ${subject} homework problem image.`;
    const initialTitle =
      problemText.trim().slice(0, 72) ||
      `Uploaded ${subject.charAt(0).toUpperCase() + subject.slice(1)} Problem`;

    const newSession: TutorSession = {
      id: sessionId,
      ownerUid: uid,
      title: initialTitle,
      subject,
      problemText: effectiveProblemText,
      hasUploadedImage: Boolean(image),
      currentStep: 1,
      attemptsCount: 0,
      revealUnlocked: false,
      status: 'active',
      createdAtMs: now,
      updatedAtMs: now,
      isLocalOnly: !user,
    };

    const studentMsg: TutorMessage = {
      id: makeId('msg'),
      ownerUid: uid,
      sessionId,
      role: 'student',
      kind: 'problem',
      content: effectiveProblemText,
      stepNumber: 1,
      reasoningSummary: '',
      diagramRefs: [],
      createdAtMs: now,
      attachedImageDataUrl: image?.dataUrl,
    };

    setActiveSession(newSession);
    setMessages([studentMsg]);
    setDiagrams([]);
    setActiveDiagramId(null);
    setSuggestedCompanions([]);

    try {
      if (user?.uid) {
        await createFirestoreSession(user.uid, newSession);
        await saveFirestoreMessage(user.uid, sessionId, studentMsg);
      } else {
        persistGuestState(newSession, [studentMsg]);
      }

      // Fire fast academic titling in parallel with deep Socratic analysis
      const titlePromise = postJson<{ title: string }>('/api/tutor/title', {
        problemText: effectiveProblemText,
        subject,
      }).catch(() => ({ title: initialTitle }));

      const tutorRes = await postJson<TutorTurnApiResponse>('/api/tutor/turn', {
        subject,
        mode: 'start',
        problemText: effectiveProblemText,
        currentStep: 1,
        attemptsCount: 0,
        history: [],
        image: image ? { data: image.data, mimeType: image.mimeType } : null,
      });

      const titleRes = await titlePromise;
      const finalTitle = (titleRes.title || initialTitle).slice(0, 140);

      const diagramRefs: DiagramRef[] = [];
      let initialDiagram: RenderedDiagram | null = null;
      const tutorMsgId = makeId('msg');

      if (tutorRes.shouldGenerateDiagram && tutorRes.diagramSpec) {
        const diagRef: DiagramRef = {
          id: makeId('diag'),
          label: tutorRes.diagramSpec.label,
          diagramType: tutorRes.diagramSpec.diagramType,
          prompt: tutorRes.diagramSpec.prompt,
          caption: tutorRes.diagramSpec.caption,
        };
        diagramRefs.push(diagRef);
        initialDiagram = {
          ...diagRef,
          stepNumber: tutorRes.stepNumber || 1,
          messageId: tutorMsgId,
          isLoading: true,
        };
      }

      const tutorMsg: TutorMessage = {
        id: tutorMsgId,
        ownerUid: uid,
        sessionId,
        role: 'tutor',
        kind: tutorRes.kind,
        content: tutorRes.reply,
        stepNumber: tutorRes.stepNumber || 1,
        reasoningSummary: tutorRes.reasoningSummary || '',
        diagramRefs,
        createdAtMs: Date.now(),
        evaluation: tutorRes.studentAttemptEvaluation,
        suggestedCompanions: tutorRes.suggestedCompanions,
      };

      const updatedSession: TutorSession = {
        ...newSession,
        title: finalTitle,
        currentStep: tutorRes.stepNumber || 1,
        updatedAtMs: Date.now(),
      };

      const nextMessages = [studentMsg, tutorMsg];
      setActiveSession(updatedSession);
      setMessages(nextMessages);
      setSuggestedCompanions(tutorRes.suggestedCompanions || []);

      if (user?.uid) {
        await saveFirestoreMessage(user.uid, sessionId, tutorMsg);
        if (finalTitle !== initialTitle) {
          await updateFirestoreSessionTitle(user.uid, sessionId, finalTitle);
        }
      } else {
        persistGuestState(updatedSession, nextMessages);
      }

      if (initialDiagram) {
        void renderDiagramOnServer(updatedSession, initialDiagram, tutorRes.reply, false);
      }
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Could not start tutoring session.'
      );
    } finally {
      setIsTutorThinking(false);
    }
  };

  // 2. Submit a student step attempt (increments attempt counter toward 3-try unlock)
  const handleSendAttempt = async (text: string, image: UploadedImage | null) => {
    if (!activeSession || isTutorThinking) return;
    setWorkspaceError(null);
    setIsTutorThinking(true);

    const uid = user?.uid || 'guest';
    const studentContent = text || 'Attached photo of my handwritten work.';
    const studentMsg: TutorMessage = {
      id: makeId('msg'),
      ownerUid: uid,
      sessionId: activeSession.id,
      role: 'student',
      kind: 'attempt',
      content: studentContent,
      stepNumber: activeSession.currentStep,
      reasoningSummary: '',
      diagramRefs: [],
      createdAtMs: Date.now(),
      attachedImageDataUrl: image?.dataUrl,
    };

    const nextAttempts = activeSession.attemptsCount + 1;
    const nextRevealUnlocked = activeSession.revealUnlocked || nextAttempts >= 3;

    const optimisticMessages = [...messages, studentMsg];
    const optimisticSession: TutorSession = {
      ...activeSession,
      attemptsCount: nextAttempts,
      revealUnlocked: nextRevealUnlocked,
      updatedAtMs: Date.now(),
    };

    setMessages(optimisticMessages);
    setActiveSession(optimisticSession);

    try {
      if (user?.uid && !activeSession.isLocalOnly) {
        await saveFirestoreMessage(user.uid, activeSession.id, studentMsg);
      } else {
        persistGuestState(optimisticSession, optimisticMessages);
      }

      const historyPayload = messages.map((m) => ({
        role: m.role,
        content: m.content,
        stepNumber: m.stepNumber,
        kind: m.kind,
      }));

      const tutorRes = await postJson<TutorTurnApiResponse>('/api/tutor/turn', {
        subject: activeSession.subject,
        mode: 'attempt',
        problemText: activeSession.problemText,
        userMessage: studentContent,
        currentStep: activeSession.currentStep,
        attemptsCount: nextAttempts,
        history: historyPayload,
        image: image ? { data: image.data, mimeType: image.mimeType } : null,
      });

      const nextStep = Math.max(activeSession.currentStep, tutorRes.stepNumber || activeSession.currentStep);
      const nextStatus: 'active' | 'solved' = tutorRes.isSolved ? 'solved' : 'active';
      const tutorMsgId = makeId('msg');
      const diagramRefs: DiagramRef[] = [];
      let nextDiagram: RenderedDiagram | null = null;

      if (tutorRes.shouldGenerateDiagram && tutorRes.diagramSpec) {
        const diagRef: DiagramRef = {
          id: makeId('diag'),
          label: tutorRes.diagramSpec.label,
          diagramType: tutorRes.diagramSpec.diagramType,
          prompt: tutorRes.diagramSpec.prompt,
          caption: tutorRes.diagramSpec.caption,
        };
        diagramRefs.push(diagRef);
        nextDiagram = {
          ...diagRef,
          stepNumber: nextStep,
          messageId: tutorMsgId,
          isLoading: true,
        };
      }

      const tutorMsg: TutorMessage = {
        id: tutorMsgId,
        ownerUid: uid,
        sessionId: activeSession.id,
        role: 'tutor',
        kind: tutorRes.kind,
        content: tutorRes.reply,
        stepNumber: nextStep,
        reasoningSummary: tutorRes.reasoningSummary || '',
        diagramRefs,
        createdAtMs: Date.now(),
        evaluation: tutorRes.studentAttemptEvaluation,
        suggestedCompanions: tutorRes.suggestedCompanions,
      };

      const finalSession: TutorSession = {
        ...optimisticSession,
        currentStep: nextStep,
        status: nextStatus,
        updatedAtMs: Date.now(),
      };
      const finalMessages = [...optimisticMessages, tutorMsg];

      setActiveSession(finalSession);
      setMessages(finalMessages);
      if (tutorRes.suggestedCompanions?.length) {
        setSuggestedCompanions(tutorRes.suggestedCompanions);
      }

      if (user?.uid && !activeSession.isLocalOnly) {
        await saveFirestoreMessage(user.uid, activeSession.id, tutorMsg);
        await updateFirestoreSessionProgress(user.uid, activeSession.id, {
          currentStep: nextStep,
          attemptsCount: nextAttempts,
          revealUnlocked: nextRevealUnlocked,
          status: nextStatus,
        });
      } else {
        persistGuestState(finalSession, finalMessages);
      }

      if (nextDiagram) {
        void renderDiagramOnServer(
          finalSession,
          nextDiagram,
          tutorRes.reply,
          nextStatus === 'solved'
        );
      }
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Could not evaluate your attempt.'
      );
    } finally {
      setIsTutorThinking(false);
    }
  };

  // 3. Request a smaller hint without spoiling the step or incrementing attempt count
  const handleRequestNudge = async () => {
    if (!activeSession || isTutorThinking || activeSession.status === 'solved') return;
    setWorkspaceError(null);
    setIsTutorThinking(true);

    const uid = user?.uid || 'guest';

    try {
      const historyPayload = messages.map((m) => ({
        role: m.role,
        content: m.content,
        stepNumber: m.stepNumber,
        kind: m.kind,
      }));

      const tutorRes = await postJson<TutorTurnApiResponse>('/api/tutor/turn', {
        subject: activeSession.subject,
        mode: 'nudge',
        problemText: activeSession.problemText,
        currentStep: activeSession.currentStep,
        attemptsCount: activeSession.attemptsCount,
        history: historyPayload,
      });

      const tutorMsgId = makeId('msg');
      const diagramRefs: DiagramRef[] = [];
      let nudgeDiagram: RenderedDiagram | null = null;

      if (tutorRes.shouldGenerateDiagram && tutorRes.diagramSpec) {
        const diagRef: DiagramRef = {
          id: makeId('diag'),
          label: tutorRes.diagramSpec.label,
          diagramType: tutorRes.diagramSpec.diagramType,
          prompt: tutorRes.diagramSpec.prompt,
          caption: tutorRes.diagramSpec.caption,
        };
        diagramRefs.push(diagRef);
        nudgeDiagram = {
          ...diagRef,
          stepNumber: activeSession.currentStep,
          messageId: tutorMsgId,
          isLoading: true,
        };
      }

      const tutorMsg: TutorMessage = {
        id: tutorMsgId,
        ownerUid: uid,
        sessionId: activeSession.id,
        role: 'tutor',
        kind: 'nudge',
        content: tutorRes.reply,
        stepNumber: activeSession.currentStep,
        reasoningSummary: tutorRes.reasoningSummary || '',
        diagramRefs,
        createdAtMs: Date.now(),
        evaluation: 'none',
        suggestedCompanions: tutorRes.suggestedCompanions,
      };

      const nextMessages = [...messages, tutorMsg];
      setMessages(nextMessages);
      if (tutorRes.suggestedCompanions?.length) {
        setSuggestedCompanions(tutorRes.suggestedCompanions);
      }

      if (user?.uid && !activeSession.isLocalOnly) {
        await saveFirestoreMessage(user.uid, activeSession.id, tutorMsg);
      } else {
        persistGuestState(activeSession, nextMessages);
      }

      if (nudgeDiagram) {
        void renderDiagramOnServer(activeSession, nudgeDiagram, tutorRes.reply, false);
      }
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Could not fetch a smaller hint.'
      );
    } finally {
      setIsTutorThinking(false);
    }
  };

  // 4. Unlock and reveal the complete worked solution (requires >= 3 attempts)
  const handleRequestReveal = async () => {
    if (!activeSession || isTutorThinking) return;
    if (activeSession.attemptsCount < 3) return;
    setWorkspaceError(null);
    setIsTutorThinking(true);

    const uid = user?.uid || 'guest';

    try {
      const historyPayload = messages.map((m) => ({
        role: m.role,
        content: m.content,
        stepNumber: m.stepNumber,
        kind: m.kind,
      }));

      const tutorRes = await postJson<TutorTurnApiResponse>('/api/tutor/turn', {
        subject: activeSession.subject,
        mode: 'reveal',
        problemText: activeSession.problemText,
        currentStep: activeSession.currentStep,
        attemptsCount: activeSession.attemptsCount,
        history: historyPayload,
      });

      const tutorMsgId = makeId('msg');
      const diagramRefs: DiagramRef[] = [];
      let revealDiagram: RenderedDiagram | null = null;

      if (tutorRes.diagramSpec) {
        const diagRef: DiagramRef = {
          id: makeId('diag'),
          label: tutorRes.diagramSpec.label || 'Worked Solution Diagram',
          diagramType: tutorRes.diagramSpec.diagramType || 'Solution Summary',
          prompt: tutorRes.diagramSpec.prompt,
          caption: tutorRes.diagramSpec.caption,
        };
        diagramRefs.push(diagRef);
        revealDiagram = {
          ...diagRef,
          stepNumber: activeSession.currentStep,
          messageId: tutorMsgId,
          isLoading: true,
        };
      }

      const tutorMsg: TutorMessage = {
        id: tutorMsgId,
        ownerUid: uid,
        sessionId: activeSession.id,
        role: 'tutor',
        kind: 'reveal',
        content: tutorRes.reply,
        stepNumber: activeSession.currentStep,
        reasoningSummary: tutorRes.reasoningSummary || '',
        diagramRefs,
        createdAtMs: Date.now(),
        evaluation: 'solved',
        suggestedCompanions: tutorRes.suggestedCompanions,
      };

      const solvedSession: TutorSession = {
        ...activeSession,
        revealUnlocked: true,
        status: 'solved',
        updatedAtMs: Date.now(),
      };
      const nextMessages = [...messages, tutorMsg];

      setActiveSession(solvedSession);
      setMessages(nextMessages);

      if (user?.uid && !activeSession.isLocalOnly) {
        await saveFirestoreMessage(user.uid, activeSession.id, tutorMsg);
        await updateFirestoreSessionProgress(user.uid, activeSession.id, {
          currentStep: solvedSession.currentStep,
          attemptsCount: solvedSession.attemptsCount,
          revealUnlocked: true,
          status: 'solved',
        });
      } else {
        persistGuestState(solvedSession, nextMessages);
      }

      if (revealDiagram) {
        void renderDiagramOnServer(solvedSession, revealDiagram, tutorRes.reply, true);
      }
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Could not reveal the worked solution.'
      );
    } finally {
      setIsTutorThinking(false);
    }
  };

  // 5. Generate additional companion diagrams ("exact pattern and others if needed")
  const handleGenerateCompanion = async ({
    label,
    diagramType,
    prompt,
  }: {
    label: string;
    diagramType: string;
    prompt: string;
  }) => {
    if (!activeSession || isGeneratingDiagram) return;

    const latestTutorMsg = [...messages].reverse().find((m) => m.role === 'tutor');
    const targetMsgId = latestTutorMsg?.id || messages[messages.length - 1]?.id || makeId('msg');

    const newRef: DiagramRef = {
      id: makeId('diag'),
      label: label.slice(0, 115),
      diagramType: diagramType.slice(0, 55),
      prompt: `${prompt} Problem context: ${activeSession.problemText}`.slice(0, 1950),
      caption: `${label} for Step ${activeSession.currentStep}`,
    };

    const renderedItem: RenderedDiagram = {
      ...newRef,
      stepNumber: activeSession.currentStep,
      messageId: targetMsgId,
      isLoading: true,
    };

    // Attach compact ref to latest tutor message if within 4-ref Firestore limit
    if (latestTutorMsg && latestTutorMsg.diagramRefs.length < 4) {
      const updatedRefs = [...latestTutorMsg.diagramRefs, newRef];
      const nextMessages = messages.map((m) =>
        m.id === latestTutorMsg.id ? { ...m, diagramRefs: updatedRefs } : m
      );
      setMessages(nextMessages);

      if (user?.uid && !activeSession.isLocalOnly) {
        void updateFirestoreMessageDiagrams(
          user.uid,
          activeSession.id,
          latestTutorMsg.id,
          updatedRefs
        ).catch((err) => console.error('Could not sync companion diagram ref:', err));
      } else {
        persistGuestState(activeSession, nextMessages);
      }
    }

    await renderDiagramOnServer(
      activeSession,
      renderedItem,
      latestTutorMsg?.content || '',
      activeSession.status === 'solved'
    );
  };

  // 6. Reopen a saved session from History (restores Firestore messages + IndexedDB SVG cache)
  const handleOpenSession = async (session: TutorSession) => {
    setWorkspaceError(null);
    setActiveSession(session);
    setPreferredSubject(session.subject);
    setActiveTab('workspace');
    setSuggestedCompanions([]);

    try {
      const loadedMessages =
        user?.uid && !session.isLocalOnly
          ? await fetchSessionMessages(user.uid, session.id)
          : guestMessagesMap[session.id] || [];

      setMessages(loadedMessages);

      const allDiagramEntries: RenderedDiagram[] = [];
      for (const m of loadedMessages) {
        for (const ref of m.diagramRefs || []) {
          const cached = await getCachedDiagram(buildDiagramCacheKey(session.id, ref.id));
          allDiagramEntries.push({
            ...ref,
            stepNumber: m.stepNumber,
            messageId: m.id,
            svg: cached?.svg,
            caption: cached?.caption || ref.caption,
            legendItems: cached?.legendItems,
            isLoading: false,
          });
        }
      }

      setDiagrams(allDiagramEntries);
      const lastDiagram = allDiagramEntries[allDiagramEntries.length - 1] || null;
      setActiveDiagramId(lastDiagram?.id || null);

      // If opened on a new synced device where the latest figure isn't cached yet, render it automatically
      if (lastDiagram && !lastDiagram.svg) {
        const latestTutorContent =
          [...loadedMessages].reverse().find((m) => m.role === 'tutor')?.content || '';
        void renderDiagramOnServer(
          session,
          lastDiagram,
          latestTutorContent,
          session.status === 'solved'
        );
      }
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Could not open saved session.'
      );
    }
  };

  const handleDeleteSession = async (session: TutorSession) => {
    try {
      if (user?.uid && !session.isLocalOnly) {
        await deleteFirestoreSession(user.uid, session.id);
      } else {
        setGuestSessions((prev) => prev.filter((s) => s.id !== session.id));
        setGuestMessagesMap((prev) => {
          const next = { ...prev };
          delete next[session.id];
          return next;
        });
      }

      if (activeSession?.id === session.id) {
        setActiveSession(null);
        setMessages([]);
        setDiagrams([]);
        setActiveDiagramId(null);
      }
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Could not delete session.'
      );
    }
  };

  const handleLaunchSample = (sample: SampleProblem) => {
    void handleStartProblem({
      subject: sample.subject,
      problemText: sample.problemText,
      image: null,
    });
  };

  const handleResetToStarter = () => {
    setActiveSession(null);
    setMessages([]);
    setDiagrams([]);
    setActiveDiagramId(null);
    setSuggestedCompanions([]);
    setWorkspaceError(null);
    setActiveTab('workspace');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FAFB] text-[#111827]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        historyCount={allSessions.length}
      />

      {syncNotice && (
        <div className="bg-[#EFF6FF] border-b border-[#BFDBFE] px-4 py-2 text-center text-xs font-medium text-[#1E40AF]">
          {syncNotice}
        </div>
      )}

      <main className="flex-1">
        {activeTab === 'workspace' && !activeSession && (
          <ProblemStarter
            initialSubject={preferredSubject}
            isSubmitting={isTutorThinking}
            errorMessage={workspaceError}
            onStartProblem={handleStartProblem}
            onClearError={() => setWorkspaceError(null)}
          />
        )}

        {activeTab === 'workspace' && activeSession && (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Stage (~58% width): Exact Pattern & Companion Diagrams */}
              <div className="lg:col-span-7">
                <DiagramStage
                  subject={activeSession.subject}
                  diagrams={diagrams}
                  activeDiagramId={activeDiagramId}
                  onSelectDiagram={setActiveDiagramId}
                  onRegenerateDiagram={(diagram) => {
                    const contextMsg =
                      messages.find((m) => m.id === diagram.messageId)?.content || '';
                    void renderDiagramOnServer(
                      activeSession,
                      diagram,
                      contextMsg,
                      activeSession.status === 'solved'
                    );
                  }}
                  onGenerateCompanion={handleGenerateCompanion}
                  isGeneratingDiagram={isGeneratingDiagram}
                  suggestedCompanions={suggestedCompanions}
                />
              </div>

              {/* Right Deck (~42% width): Guided Socratic Tutor Thread */}
              <div className="lg:col-span-5">
                <SocraticChat
                  session={activeSession}
                  messages={messages}
                  isTutorThinking={isTutorThinking}
                  errorMessage={workspaceError}
                  onSendAttempt={handleSendAttempt}
                  onRequestNudge={handleRequestNudge}
                  onRequestReveal={handleRequestReveal}
                  onNewProblem={handleResetToStarter}
                  onFocusDiagram={setActiveDiagramId}
                  onClearError={() => setWorkspaceError(null)}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'examples' && (
          <ExamplesView onSelectSample={handleLaunchSample} />
        )}

        {activeTab === 'history' && (
          <HistoryView
            user={user}
            sessions={allSessions}
            activeSessionId={activeSession?.id || null}
            loading={sessionsLoading}
            onOpenSession={handleOpenSession}
            onDeleteSession={handleDeleteSession}
            onSignIn={handleSignIn}
            onStartNew={handleResetToStarter}
          />
        )}

        {activeTab === 'method' && (
          <MethodView onGoToWorkspace={() => setActiveTab('workspace')} />
        )}
      </main>
    </div>
  );
}
