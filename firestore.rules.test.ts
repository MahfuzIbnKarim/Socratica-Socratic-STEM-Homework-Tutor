/**
 * Dirty Dozen Security Rule Verification Spec
 * Validates the 12 adversarial payloads documented in security_spec.md against
 * the blueprint schema & Eight-Pillar invariants mirrored in firestore.rules.
 */

const VALID_ID = /^[a-zA-Z0-9_\-]+$/;
const VALID_SUBJECTS = new Set(['calculus', 'physics', 'chemistry']);
const VALID_STATUSES = new Set(['active', 'solved']);
const VALID_ROLES = new Set(['student', 'tutor']);
const VALID_KINDS = new Set(['problem', 'attempt', 'hint', 'nudge', 'reveal', 'checkpoint']);

const SESSION_KEYS = [
  'ownerUid',
  'title',
  'subject',
  'problemText',
  'hasUploadedImage',
  'currentStep',
  'attemptsCount',
  'revealUnlocked',
  'status',
  'createdAt',
  'updatedAt',
];

const MESSAGE_KEYS = [
  'ownerUid',
  'sessionId',
  'role',
  'kind',
  'content',
  'stepNumber',
  'reasoningSummary',
  'diagramRefs',
  'createdAt',
];

interface AuthContext {
  uid: string;
  emailVerified: boolean;
}

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && VALID_ID.test(id);
}

function evaluateSessionCreate(
  auth: AuthContext | null,
  userId: string,
  sessionId: string,
  data: Record<string, unknown>,
  serverTime: number
): boolean {
  if (!auth || !auth.emailVerified) return false;
  if (!isValidId(userId) || !isValidId(sessionId) || auth.uid !== userId) return false;
  const keys = Object.keys(data);
  if (!SESSION_KEYS.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => SESSION_KEYS.includes(k))) return false;
  if (data.ownerUid !== auth.uid) return false;
  if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 140) return false;
  if (typeof data.subject !== 'string' || !VALID_SUBJECTS.has(data.subject)) return false;
  if (typeof data.problemText !== 'string' || data.problemText.length < 1 || data.problemText.length > 4000) return false;
  if (typeof data.hasUploadedImage !== 'boolean') return false;
  if (typeof data.currentStep !== 'number' || !Number.isInteger(data.currentStep) || data.currentStep < 1 || data.currentStep > 50) return false;
  if (typeof data.attemptsCount !== 'number' || !Number.isInteger(data.attemptsCount) || data.attemptsCount < 0 || data.attemptsCount > 200) return false;
  if (typeof data.revealUnlocked !== 'boolean') return false;
  if (data.revealUnlocked && data.attemptsCount < 3) return false;
  if (typeof data.status !== 'string' || !VALID_STATUSES.has(data.status)) return false;
  if (data.createdAt !== serverTime || data.updatedAt !== serverTime) return false;
  return true;
}

function evaluateMessageCreate(
  auth: AuthContext | null,
  userId: string,
  sessionId: string,
  messageId: string,
  parentExistsAndOwned: boolean,
  data: Record<string, unknown>,
  serverTime: number
): boolean {
  if (!auth || !auth.emailVerified) return false;
  if (!isValidId(userId) || !isValidId(sessionId) || !isValidId(messageId) || auth.uid !== userId) return false;
  if (!parentExistsAndOwned) return false;
  const keys = Object.keys(data);
  if (!MESSAGE_KEYS.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => MESSAGE_KEYS.includes(k))) return false;
  if (data.ownerUid !== auth.uid || data.sessionId !== sessionId) return false;
  if (typeof data.role !== 'string' || !VALID_ROLES.has(data.role)) return false;
  if (typeof data.kind !== 'string' || !VALID_KINDS.has(data.kind)) return false;
  if (typeof data.content !== 'string' || data.content.length < 1 || data.content.length > 12000) return false;
  if (!Array.isArray(data.diagramRefs) || data.diagramRefs.length > 4) return false;
  if (data.createdAt !== serverTime) return false;
  return true;
}

export function runDirtyDozenChecks(): { passed: number; failed: string[] } {
  const now = 1700000000000;
  const u1: AuthContext = { uid: 'u1', emailVerified: true };
  const u2: AuthContext = { uid: 'u2', emailVerified: true };
  const unverified: AuthContext = { uid: 'u1', emailVerified: false };

  const validSession: Record<string, unknown> = {
    ownerUid: 'u1',
    title: 'Area Between Curves',
    subject: 'calculus',
    problemText: 'Find area between y = 4 - x^2 and y = x + 2.',
    hasUploadedImage: false,
    currentStep: 1,
    attemptsCount: 0,
    revealUnlocked: false,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const validMessage: Record<string, unknown> = {
    ownerUid: 'u1',
    sessionId: 's1',
    role: 'student',
    kind: 'problem',
    content: 'Find area between curves.',
    stepNumber: 1,
    reasoningSummary: '',
    diagramRefs: [],
    createdAt: now,
  };

  const cases: Array<{ name: string; allowed: boolean; expected: boolean }> = [
    { name: 'Valid baseline session create', allowed: evaluateSessionCreate(u1, 'u1', 's1', validSession, now), expected: true },
    { name: '1. Unauthenticated create denied', allowed: evaluateSessionCreate(null, 'u1', 's1', validSession, now), expected: false },
    { name: '2. Cross-user create denied', allowed: evaluateSessionCreate(u2, 'u1', 's1', validSession, now), expected: false },
    { name: '3. Unverified email write denied', allowed: evaluateSessionCreate(unverified, 'u1', 's1', validSession, now), expected: false },
    { name: '4. Identity spoofing ownerUid denied', allowed: evaluateSessionCreate(u1, 'u1', 's1', { ...validSession, ownerUid: 'u2' }, now), expected: false },
    { name: '5. Shadow ghost field isAdmin denied', allowed: evaluateSessionCreate(u1, 'u1', 's1', { ...validSession, isAdmin: true }, now), expected: false },
    { name: '6. Client-forged timestamp denied', allowed: evaluateSessionCreate(u1, 'u1', 's1', { ...validSession, createdAt: now - 5000 }, now), expected: false },
    { name: '7. Premature revealUnlocked with 0 attempts denied', allowed: evaluateSessionCreate(u1, 'u1', 's1', { ...validSession, revealUnlocked: true }, now), expected: false },
    { name: '8. Orphaned message without parent session denied', allowed: evaluateMessageCreate(u1, 'u1', 's1', 'm1', false, validMessage, now), expected: false },
    { name: '9. Cross-session message spoofing denied', allowed: evaluateMessageCreate(u1, 'u1', 's1', 'm1', true, { ...validMessage, sessionId: 's2' }, now), expected: false },
    { name: '10. Oversized path sessionId denied', allowed: evaluateSessionCreate(u1, 'u1', 'a'.repeat(200), validSession, now), expected: false },
    { name: '11. Array overflow >4 diagramRefs denied', allowed: evaluateMessageCreate(u1, 'u1', 's1', 'm1', true, { ...validMessage, diagramRefs: [1, 2, 3, 4, 5] }, now), expected: false },
    { name: '12. Value poisoning negative attemptsCount denied', allowed: evaluateSessionCreate(u1, 'u1', 's1', { ...validSession, attemptsCount: -5 }, now), expected: false },
  ];

  const failed = cases.filter((c) => c.allowed !== c.expected).map((c) => c.name);
  return { passed: cases.length - failed.length, failed };
}
