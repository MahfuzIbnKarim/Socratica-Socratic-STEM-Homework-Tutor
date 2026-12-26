import React, { useState, useMemo } from 'react';
import type { User } from 'firebase/auth';
import { Search, Trash2, ArrowUpRight, CheckCircle2, Clock } from 'lucide-react';
import type { StemSubject, TutorSession } from '../types';

interface HistoryViewProps {
  user: User | null;
  sessions: TutorSession[];
  activeSessionId: string | null;
  loading: boolean;
  onOpenSession: (session: TutorSession) => void;
  onDeleteSession: (session: TutorSession) => void;
  onSignIn: () => void;
  onStartNew: () => void;
}

function formatShortDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return 'Recent';
  }
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  user,
  sessions,
  activeSessionId,
  loading,
  onOpenSession,
  onDeleteSession,
  onSignIn,
  onStartNew,
}) => {
  const [filter, setFilter] = useState<'all' | StemSubject>('all');
  const [queryText, setQueryText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return sessions.filter((s) => {
      if (filter !== 'all' && s.subject !== filter) return false;
      if (q && !s.title.toLowerCase().includes(q) && !s.problemText.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [sessions, filter, queryText]);

  const filters: { id: 'all' | StemSubject; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'calculus', label: 'Calculus' },
    { id: 'physics', label: 'Physics' },
    { id: 'chemistry', label: 'Chemistry' },
  ];

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E5E7EB]">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#111827]">
            Study History
          </h1>
          <p className="mt-1.5 text-sm text-[#4B5563]">
            {user
              ? `Synced across devices for ${user.email}`
              : 'Sign in with Google to save and sync your homework sessions across devices.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!user && (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 text-sm font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in with Google
            </button>
          )}
          <button
            type="button"
            onClick={onStartNew}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            New Problem
          </button>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg">
          {filters.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search saved problems..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#D1D5DB] focus:border-[#1D4ED8] rounded-lg outline-none"
          />
        </div>
      </div>

      {/* Session List */}
      <div className="mt-6">
        {loading ? (
          <div className="py-16 text-center text-sm text-[#6B7280]">
            Loading your synced sessions...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center bg-white border border-[#E5E7EB] rounded-xl px-6">
            <p className="font-display text-lg font-semibold text-[#111827]">
              {sessions.length === 0
                ? 'No homework sessions yet'
                : 'No problems match your filter'}
            </p>
            <p className="mt-1.5 text-sm text-[#6B7280] max-w-md mx-auto">
              {sessions.length === 0
                ? 'Start a calculus, physics, or chemistry problem in the workspace and your step-by-step progress will appear here.'
                : 'Try clearing the search query or switching to All subjects.'}
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB] overflow-hidden">
            {filtered.map((session) => {
              const isCurrent = session.id === activeSessionId;
              const isDeleting = confirmDeleteId === session.id;
              return (
                <div
                  key={session.id}
                  className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    isCurrent ? 'bg-[#F8FAFC]' : 'hover:bg-[#F9FAFB]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenSession(session)}
                    className="flex-1 text-left min-w-0 cursor-pointer group"
                  >
                    <div className="flex items-center gap-2 text-xs text-[#6B7280] flex-wrap mb-1">
                      <span className="capitalize font-medium text-[#374151]">
                        {session.subject}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Step {session.currentStep}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {session.attemptsCount} {session.attemptsCount === 1 ? 'try' : 'tries'}
                      </span>
                      <span aria-hidden="true">·</span>
                      {session.status === 'solved' ? (
                        <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Solved
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#4B5563]">
                          <Clock className="w-3.5 h-3.5" />
                          In Progress
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{formatShortDate(session.updatedAtMs)}</span>
                      {session.isLocalOnly && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#B45309]">Unsynced guest session</span>
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-base font-semibold text-[#111827] group-hover:text-[#1D4ED8] transition-colors truncate">
                      {session.title}
                    </h2>
                    <p className="mt-1 text-sm text-[#4B5563] line-clamp-1">
                      {session.problemText}
                    </p>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    {isDeleting ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#4B5563] hover:text-[#111827] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteSession(session);
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-md cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenSession(session)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Open
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(session.id)}
                          className="p-1.5 text-[#6B7280] hover:text-[#B91C1C] rounded-md transition-colors cursor-pointer"
                          aria-label={`Delete ${session.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
