import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Paperclip,
  X,
  HelpCircle,
  Lock,
  Unlock,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  PlusCircle,
  Compass,
} from 'lucide-react';
import type { TutorMessage, TutorSession } from '../types';
import { STEM_SYMBOLS } from '../data/sampleProblems';
import { MathMarkdown } from './MathMarkdown';
import { processImageFile, type UploadedImage } from './ProblemStarter';

interface SocraticChatProps {
  session: TutorSession;
  messages: TutorMessage[];
  isTutorThinking: boolean;
  errorMessage: string | null;
  onSendAttempt: (text: string, image: UploadedImage | null) => void;
  onRequestNudge: () => void;
  onRequestReveal: () => void;
  onNewProblem: () => void;
  onFocusDiagram: (diagramId: string) => void;
  onClearError: () => void;
}

export const SocraticChat: React.FC<SocraticChatProps> = ({
  session,
  messages,
  isTutorThinking,
  errorMessage,
  onSendAttempt,
  onRequestNudge,
  onRequestReveal,
  onNewProblem,
  onFocusDiagram,
  onClearError,
}) => {
  const [draft, setDraft] = useState('');
  const [attachedImage, setAttachedImage] = useState<UploadedImage | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [expandedReasoning, setExpandedReasoning] = useState<Record<string, boolean>>({});

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isTutorThinking]);

  const remainingForReveal = Math.max(0, 3 - session.attemptsCount);
  const revealUnlocked = session.attemptsCount >= 3 || session.revealUnlocked;
  const isSolved = session.status === 'solved';

  const handleInsertSymbol = (insert: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraft((prev) => prev + insert);
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + insert + draft.slice(end);
    setDraft(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + insert.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isTutorThinking || isSolved) return;
    if (!draft.trim() && !attachedImage) return;
    onSendAttempt(draft.trim(), attachedImage);
    setDraft('');
    setAttachedImage(null);
    setUploadError(null);
    setConfirmReveal(false);
  };

  const handleAttachFile = async (file: File) => {
    setUploadError(null);
    try {
      const processed = await processImageFile(file);
      setAttachedImage(processed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not attach image.');
    }
  };

  return (
    <section
      aria-label="Socratic Tutor Dialogue"
      className="flex flex-col bg-white border border-[#E5E7EB] rounded-xl overflow-hidden lg:h-[calc(100vh-7.5rem)] lg:min-h-[640px]"
    >
      {/* Session Header */}
      <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-start justify-between gap-4 shrink-0">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold text-[#111827] leading-snug truncate">
            {session.title}
          </h2>
          <div className="mt-1 flex items-center gap-2 text-xs text-[#6B7280] flex-wrap">
            <span className="capitalize font-medium text-[#374151]">{session.subject}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Step {session.currentStep}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {session.attemptsCount} of 3 tries
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                isSolved ? 'text-[#047857] font-medium' : 'text-[#4B5563]'
              }
            >
              {isSolved ? 'Solved' : 'In Progress'}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onNewProblem}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#374151] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          New Problem
        </button>
      </div>

      {/* Scrollable Socratic Thread */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
        {messages.map((msg) => {
          const isStudent = msg.role === 'student';
          const showReasoning = Boolean(expandedReasoning[msg.id]);

          return (
            <article
              key={msg.id}
              className={
                isStudent
                  ? 'ml-6 sm:ml-10 bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-4 py-3.5'
                  : 'mr-2 bg-white'
              }
            >
              {/* Clean unboxed turn metadata */}
              <div className="flex items-center justify-between gap-2 mb-2 text-xs text-[#6B7280]">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[#111827]">
                    {isStudent
                      ? msg.kind === 'problem'
                        ? 'Your Problem'
                        : 'Your Attempt'
                      : msg.kind === 'reveal'
                        ? 'Worked Solution'
                        : msg.kind === 'nudge'
                          ? `Tutor Hint · Step ${msg.stepNumber}`
                          : `Tutor · Step ${msg.stepNumber}`}
                  </span>

                  {!isStudent && msg.evaluation === 'correct_step' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Step verified
                      </span>
                    </>
                  )}
                  {!isStudent && msg.evaluation === 'solved' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Problem solved
                      </span>
                    </>
                  )}
                  {!isStudent && msg.evaluation === 'misconception' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Check pattern
                      </span>
                    </>
                  )}
                </div>

                {!isStudent && msg.diagramRefs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onFocusDiagram(msg.diagramRefs[0].id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    View Figure
                  </button>
                )}
              </div>

              {msg.attachedImageDataUrl && (
                <div className="mb-3">
                  <img
                    src={msg.attachedImageDataUrl}
                    alt="Uploaded student work"
                    className="max-h-48 rounded-md border border-[#E5E7EB] object-contain bg-white"
                  />
                </div>
              )}

              <MathMarkdown content={msg.content} />

              {/* Collapsible non-spoiling reasoning outline */}
              {!isStudent && msg.reasoningSummary && (
                <div className="mt-3 pt-2.5 border-t border-[#F3F4F6]">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedReasoning((prev) => ({
                        ...prev,
                        [msg.id]: !prev[msg.id],
                      }))
                    }
                    className="inline-flex items-center gap-1.5 text-xs text-[#6B7280] hover:text-[#111827] transition-colors cursor-pointer"
                  >
                    {showReasoning ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                    Step focus & reasoning
                  </button>
                  {showReasoning && (
                    <p className="mt-1.5 text-xs text-[#4B5563] leading-relaxed bg-[#F9FAFB] rounded-md px-3 py-2 border border-[#F3F4F6]">
                      {msg.reasoningSummary}
                    </p>
                  )}
                </div>
              )}
            </article>
          );
        })}

        {isTutorThinking && (
          <div className="py-3 flex items-center gap-3 text-sm text-[#4B5563]">
            <div className="w-4 h-4 rounded-full border-2 border-[#E5E7EB] border-t-[#1D4ED8] animate-spin shrink-0" />
            <span>Evaluating your step and preparing the next hint...</span>
          </div>
        )}

        {(errorMessage || uploadError) && (
          <div className="px-4 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C] flex items-start justify-between gap-3">
            <span>{errorMessage || uploadError}</span>
            <button
              type="button"
              onClick={() => {
                onClearError();
                setUploadError(null);
              }}
              className="text-[#B91C1C] hover:opacity-75 shrink-0 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div ref={threadEndRef} />
      </div>

      {/* Bottom Interactive Composer */}
      <div className="border-t border-[#E5E7EB] bg-[#F9FAFB] p-4 shrink-0">
        {isSolved ? (
          <div className="flex flex-wrap items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-2 text-sm text-[#047857] font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Session complete. You can still draw companion diagrams on the left.</span>
            </div>
            <button
              type="button"
              onClick={onNewProblem}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Another Problem
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {/* Inline confirmation when revealing worked solution */}
            {confirmReveal && (
              <div className="mb-3 px-3.5 py-2.5 rounded-lg bg-white border border-[#D1D5DB] flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#374151]">
                  Reveal the complete worked solution and finish this session?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReveal(false)}
                    className="px-2.5 py-1 text-xs font-medium text-[#4B5563] hover:text-[#111827] cursor-pointer"
                  >
                    Keep Trying
                  </button>
                  <button
                    type="button"
                    disabled={isTutorThinking}
                    onClick={() => {
                      setConfirmReveal(false);
                      onRequestReveal();
                    }}
                    className="px-3 py-1 text-xs font-medium text-white bg-[#111827] hover:bg-[#1F2937] rounded-md cursor-pointer"
                  >
                    Reveal Solution
                  </button>
                </div>
              </div>
            )}

            {/* Quick STEM Symbol Bar */}
            <div className="mb-2 flex items-center gap-1 overflow-x-auto pb-0.5">
              {STEM_SYMBOLS[session.subject].map((sym) => (
                <button
                  key={sym.label}
                  type="button"
                  onClick={() => handleInsertSymbol(sym.insert)}
                  className="px-2 py-0.5 text-xs font-mono text-[#374151] bg-white border border-[#E5E7EB] hover:border-[#9CA3AF] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {sym.label}
                </button>
              ))}
            </div>

            {attachedImage && (
              <div className="mb-2 flex items-center justify-between gap-2 px-3 py-1.5 bg-white border border-[#E5E7EB] rounded-md">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={attachedImage.dataUrl}
                    alt="Scratch work preview"
                    className="w-8 h-8 object-cover rounded border border-[#E5E7EB]"
                  />
                  <span className="text-xs text-[#374151] truncate">
                    {attachedImage.fileName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  className="p-1 text-[#6B7280] hover:text-[#B91C1C] cursor-pointer"
                  aria-label="Remove attached image"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="relative">
              <textarea
                ref={textareaRef}
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder="Type your next step, equation, or reasoning (Enter to send)..."
                className="w-full rounded-lg border border-[#D1D5DB] bg-white focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] outline-none resize-none transition-colors"
              />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleAttachFile(file);
                e.target.value = '';
              }}
            />

            {/* Controls Row */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={isTutorThinking}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#374151] bg-white border border-[#D1D5DB] hover:bg-[#F3F4F6] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Attach photo of handwritten work"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  Photo
                </button>

                <button
                  type="button"
                  disabled={isTutorThinking}
                  onClick={onRequestNudge}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#374151] bg-white border border-[#D1D5DB] hover:bg-[#F3F4F6] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  Smaller Hint
                </button>

                <button
                  type="button"
                  disabled={isTutorThinking || !revealUnlocked}
                  onClick={() => setConfirmReveal(true)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    revealUnlocked
                      ? 'text-[#111827] bg-white border-[#9CA3AF] hover:bg-[#F3F4F6] cursor-pointer'
                      : 'text-[#6B7280] bg-[#F3F4F6] border-[#E5E7EB] cursor-not-allowed'
                  }`}
                  title={
                    revealUnlocked
                      ? 'Unlock and view the full worked solution'
                      : `Submit ${remainingForReveal} more attempt${remainingForReveal === 1 ? '' : 's'} to unlock the final answer`
                  }
                >
                  {revealUnlocked ? (
                    <Unlock className="w-3.5 h-3.5 text-[#047857]" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span className="font-mono tabular-nums">
                    {revealUnlocked
                      ? 'Reveal Solution'
                      : `Reveal (${session.attemptsCount}/3)`}
                  </span>
                </button>
              </div>

              <button
                type="submit"
                disabled={isTutorThinking || (!draft.trim() && !attachedImage)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Check Step
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
};
