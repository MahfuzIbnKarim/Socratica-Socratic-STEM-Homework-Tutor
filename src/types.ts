export type StemSubject = 'calculus' | 'physics' | 'chemistry';

export type SessionStatus = 'active' | 'solved';

export type MessageRole = 'student' | 'tutor';

export type MessageKind =
  | 'problem'
  | 'attempt'
  | 'hint'
  | 'nudge'
  | 'reveal'
  | 'checkpoint';

export type AttemptEvaluation =
  | 'none'
  | 'correct_step'
  | 'partial'
  | 'misconception'
  | 'solved';

export interface DiagramRef {
  id: string;
  label: string;
  diagramType: string;
  prompt: string;
  caption: string;
}

export interface RenderedDiagram extends DiagramRef {
  svg?: string;
  legendItems?: string[];
  stepNumber: number;
  messageId: string;
  isLoading?: boolean;
  error?: string;
}

export interface TutorMessage {
  id: string;
  ownerUid: string;
  sessionId: string;
  role: MessageRole;
  kind: MessageKind;
  content: string;
  stepNumber: number;
  reasoningSummary: string;
  diagramRefs: DiagramRef[];
  createdAtMs: number;
  attachedImageDataUrl?: string;
  evaluation?: AttemptEvaluation;
  suggestedCompanions?: string[];
}

export interface TutorSession {
  id: string;
  ownerUid: string;
  title: string;
  subject: StemSubject;
  problemText: string;
  hasUploadedImage: boolean;
  currentStep: number;
  attemptsCount: number;
  revealUnlocked: boolean;
  status: SessionStatus;
  createdAtMs: number;
  updatedAtMs: number;
  isLocalOnly?: boolean;
}

export interface TutorTurnApiResponse {
  reply: string;
  stepNumber: number;
  kind: 'hint' | 'nudge' | 'checkpoint' | 'reveal';
  isSolved: boolean;
  studentAttemptEvaluation: AttemptEvaluation;
  reasoningSummary: string;
  shouldGenerateDiagram: boolean;
  diagramSpec: {
    label: string;
    diagramType: string;
    prompt: string;
    caption: string;
  } | null;
  suggestedCompanions: string[];
}

export interface DiagramApiResponse {
  svg: string;
  caption: string;
  legendItems: string[];
}

export interface SampleProblem {
  id: string;
  subject: StemSubject;
  title: string;
  topic: string;
  problemText: string;
  previewFormula: string;
}
