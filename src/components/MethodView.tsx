import React from 'react';
import { ArrowRight } from 'lucide-react';
import { SAMPLE_PROBLEMS } from '../data/sampleProblems';
import { InlineFormula } from './MathMarkdown';
import type { SampleProblem } from '../types';

interface ExamplesViewProps {
  onSelectSample: (sample: SampleProblem) => void;
}

export const ExamplesView: React.FC<ExamplesViewProps> = ({ onSelectSample }) => {
  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      <div className="pb-6 border-b border-[#E5E7EB]">
        <h1 className="font-display text-3xl font-semibold text-[#111827]">
          Worked Example Library
        </h1>
        <p className="mt-2 text-[15px] text-[#4B5563] max-w-2xl">
          Launch any calculus, physics, or chemistry problem below to see Socratica guide you step-by-step while drafting exact diagrams for curves, force vectors, and reaction mechanisms.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {SAMPLE_PROBLEMS.map((sample) => (
          <article
            key={sample.id}
            className="bg-white border border-[#E5E7EB] rounded-xl p-6 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center gap-2 text-xs text-[#6B7280] mb-2">
                <span className="capitalize font-medium text-[#1D4ED8]">{sample.subject}</span>
                <span aria-hidden="true">·</span>
                <span>{sample.topic}</span>
              </div>
              <h2 className="font-display text-lg font-semibold text-[#111827] leading-snug">
                {sample.title}
              </h2>
              <div className="mt-3 py-2 px-3 bg-[#F9FAFB] border border-[#F3F4F6] rounded-lg text-xs text-[#111827] overflow-x-auto">
                <InlineFormula formula={sample.previewFormula} />
              </div>
              <p className="mt-3 text-sm text-[#4B5563] leading-relaxed">
                {sample.problemText}
              </p>
            </div>

            <div className="mt-5 pt-4 border-t border-[#F3F4F6]">
              <button
                type="button"
                onClick={() => onSelectSample(sample)}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
              >
                Start this problem
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

export const MethodView: React.FC<{ onGoToWorkspace: () => void }> = ({ onGoToWorkspace }) => {
  const pillars = [
    {
      index: '01.',
      title: 'Diagnose Before Calculating',
      body: 'Every problem starts by identifying known quantities, constraints, and the governing mathematical or physical pattern. Whether you type equations or snap a photo of handwritten work, Socratica reads your setup carefully before asking its first question.',
    },
    {
      index: '02.',
      title: 'One Guided Micro-Step at a Time',
      body: 'Instead of overwhelming you with a wall of algebra, the tutor asks a single focused question per turn. When you get stuck, use Smaller Hint to break the current step down further without giving away the conclusion.',
    },
    {
      index: '03.',
      title: 'Exact Visual Patterns & Companion Diagrams',
      body: 'Each step automatically generates a high-resolution vector textbook figure tailored to your exact numbers—function curves, shaded integral strips, free-body vectors, or curved-arrow mechanisms. Need another angle? Draw companion diagrams anytime.',
    },
    {
      index: '04.',
      title: 'Three-Attempt Unlock for Full Solutions',
      body: 'Genuine struggle builds retention. The full worked derivation stays locked while you test three substantive attempts, then unlocks cleanly so you can compare your reasoning with the complete step-by-step solution.',
    },
  ];

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <p className="text-sm font-medium text-[#1D4ED8] mb-2">Pedagogy</p>
      <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111827] max-w-2xl">
        Built for genuine STEM comprehension, never shortcut answers.
      </h1>
      <p className="mt-3 text-[15px] text-[#4B5563] leading-relaxed max-w-2xl">
        Socratica pairs deep multi-step reasoning with precision technical drafting so students learn to recognize structural patterns across calculus, physics, and chemistry.
      </p>

      <div className="mt-10 divide-y divide-[#E5E7EB] border-t border-b border-[#E5E7EB]">
        {pillars.map((pillar) => (
          <div key={pillar.index} className="py-7 grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-4">
              <span className="font-mono text-sm text-[#1D4ED8] mr-2">{pillar.index}</span>
              <h2 className="inline font-display text-lg font-semibold text-[#111827]">
                {pillar.title}
              </h2>
            </div>
            <p className="sm:col-span-8 text-[15px] text-[#4B5563] leading-relaxed">
              {pillar.body}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-8">
        <button
          type="button"
          onClick={onGoToWorkspace}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
        >
          Open Workspace
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
