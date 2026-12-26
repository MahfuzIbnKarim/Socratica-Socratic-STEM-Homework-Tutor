import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  collection,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { DiagramRef, TutorMessage, TutorSession } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Mandatory startup connectivity check
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeToAuth(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  return ID_PATTERN.test(cleaned) && cleaned.length > 0
    ? cleaned
    : `id_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeDiagramRefs(refs: DiagramRef[]): DiagramRef[] {
  return refs.slice(0, 4).map((ref) => ({
    id: sanitizeId(ref.id),
    label: (ref.label || 'Step Diagram').trim().slice(0, 120) || 'Step Diagram',
    diagramType: (ref.diagramType || 'STEM Diagram').trim().slice(0, 60) || 'STEM Diagram',
    prompt: (ref.prompt || 'Illustrate this problem step.').trim().slice(0, 2000) || 'Illustrate this problem step.',
    caption: (ref.caption || 'Visual pattern for current step.').trim().slice(0, 400) || 'Visual pattern for current step.',
  }));
}

function timestampToMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

export function subscribeToUserSessions(
  uid: string,
  onData: (sessions: TutorSession[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/sessions`;
  const q = query(
    collection(db, path),
    where('ownerUid', '==', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: TutorSession[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerUid: String(data.ownerUid || uid),
          title: String(data.title || 'Untitled Problem'),
          subject: (data.subject as TutorSession['subject']) || 'calculus',
          problemText: String(data.problemText || ''),
          hasUploadedImage: Boolean(data.hasUploadedImage),
          currentStep: Number(data.currentStep || 1),
          attemptsCount: Number(data.attemptsCount || 0),
          revealUnlocked: Boolean(data.revealUnlocked),
          status: (data.status as TutorSession['status']) || 'active',
          createdAtMs: timestampToMs(data.createdAt),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export async function createFirestoreSession(
  uid: string,
  session: TutorSession
): Promise<void> {
  const safeSessionId = sanitizeId(session.id);
  const path = `users/${uid}/sessions/${safeSessionId}`;
  const attemptsCount = Math.max(0, Math.min(200, Math.round(session.attemptsCount)));
  const revealUnlocked = session.revealUnlocked && attemptsCount >= 3;

  try {
    await setDoc(doc(db, 'users', uid, 'sessions', safeSessionId), {
      ownerUid: uid,
      title: (session.title || 'STEM Problem').trim().slice(0, 140) || 'STEM Problem',
      subject: session.subject,
      problemText: (session.problemText || 'Uploaded STEM problem').trim().slice(0, 4000) || 'Uploaded STEM problem',
      hasUploadedImage: Boolean(session.hasUploadedImage),
      currentStep: Math.max(1, Math.min(50, Math.round(session.currentStep))),
      attemptsCount,
      revealUnlocked,
      status: session.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFirestoreSessionProgress(
  uid: string,
  sessionId: string,
  updates: {
    currentStep: number;
    attemptsCount: number;
    revealUnlocked: boolean;
    status: 'active' | 'solved';
  }
): Promise<void> {
  const safeSessionId = sanitizeId(sessionId);
  const path = `users/${uid}/sessions/${safeSessionId}`;
  const attemptsCount = Math.max(0, Math.min(200, Math.round(updates.attemptsCount)));
  const revealUnlocked = updates.revealUnlocked && attemptsCount >= 3;

  try {
    await updateDoc(doc(db, 'users', uid, 'sessions', safeSessionId), {
      currentStep: Math.max(1, Math.min(50, Math.round(updates.currentStep))),
      attemptsCount,
      revealUnlocked,
      status: updates.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateFirestoreSessionTitle(
  uid: string,
  sessionId: string,
  title: string
): Promise<void> {
  const safeSessionId = sanitizeId(sessionId);
  const path = `users/${uid}/sessions/${safeSessionId}`;
  const safeTitle = title.trim().slice(0, 140);
  if (!safeTitle) return;

  try {
    await updateDoc(doc(db, 'users', uid, 'sessions', safeSessionId), {
      title: safeTitle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveFirestoreMessage(
  uid: string,
  sessionId: string,
  message: TutorMessage
): Promise<void> {
  const safeSessionId = sanitizeId(sessionId);
  const safeMsgId = sanitizeId(message.id);
  const path = `users/${uid}/sessions/${safeSessionId}/messages/${safeMsgId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'sessions', safeSessionId, 'messages', safeMsgId), {
      ownerUid: uid,
      sessionId: safeSessionId,
      role: message.role,
      kind: message.kind,
      content: (message.content || 'Submitted work').trim().slice(0, 12000) || 'Submitted work',
      stepNumber: Math.max(1, Math.min(50, Math.round(message.stepNumber))),
      reasoningSummary: (message.reasoningSummary || '').trim().slice(0, 2000),
      diagramRefs: sanitizeDiagramRefs(message.diagramRefs || []),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFirestoreMessageDiagrams(
  uid: string,
  sessionId: string,
  messageId: string,
  diagramRefs: DiagramRef[]
): Promise<void> {
  const safeSessionId = sanitizeId(sessionId);
  const safeMsgId = sanitizeId(messageId);
  const path = `users/${uid}/sessions/${safeSessionId}/messages/${safeMsgId}`;

  try {
    await updateDoc(doc(db, 'users', uid, 'sessions', safeSessionId, 'messages', safeMsgId), {
      diagramRefs: sanitizeDiagramRefs(diagramRefs),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchSessionMessages(
  uid: string,
  sessionId: string
): Promise<TutorMessage[]> {
  const safeSessionId = sanitizeId(sessionId);
  const path = `users/${uid}/sessions/${safeSessionId}/messages`;

  try {
    const q = query(
      collection(db, path),
      where('ownerUid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const messages: TutorMessage[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerUid: String(data.ownerUid || uid),
        sessionId: String(data.sessionId || safeSessionId),
        role: (data.role as TutorMessage['role']) || 'tutor',
        kind: (data.kind as TutorMessage['kind']) || 'hint',
        content: String(data.content || ''),
        stepNumber: Number(data.stepNumber || 1),
        reasoningSummary: String(data.reasoningSummary || ''),
        diagramRefs: Array.isArray(data.diagramRefs) ? (data.diagramRefs as DiagramRef[]) : [],
        createdAtMs: timestampToMs(data.createdAt),
      };
    });
    messages.sort((a, b) => a.createdAtMs - b.createdAtMs);
    return messages;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteFirestoreSession(
  uid: string,
  sessionId: string
): Promise<void> {
  const safeSessionId = sanitizeId(sessionId);
  const messagesPath = `users/${uid}/sessions/${safeSessionId}/messages`;
  const sessionPath = `users/${uid}/sessions/${safeSessionId}`;

  try {
    const q = query(
      collection(db, messagesPath),
      where('ownerUid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    await Promise.all(
      snap.docs.map((d) => deleteDoc(doc(db, messagesPath, d.id)))
    );
    await deleteDoc(doc(db, sessionPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, sessionPath);
  }
}
