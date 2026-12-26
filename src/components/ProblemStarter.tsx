import React, { useState, useRef } from 'react';
import { Upload, X, ArrowRight, Image as ImageIcon } from 'lucide-react';
import type { SampleProblem, StemSubject } from '../types';
import { SAMPLE_PROBLEMS, STEM_SYMBOLS } from '../data/sampleProblems';
import { InlineFormula } from './MathMarkdown';

export interface UploadedImage {
  data: string; // raw base64 without data: prefix
  mimeType: string;
  dataUrl: string;
  fileName: string;
}

interface ProblemStarterProps {
  initialSubject: StemSubject;
  isSubmitting: boolean;
  errorMessage: string | null;
  onStartProblem: (payload: {
    subject: StemSubject;
    problemText: string;
    image: UploadedImage | null;
  }) => void;
  onClearError: () => void;
}

export async function processImageFile(file: File): Promise<UploadedImage> {
  const validMimes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!validMimes.includes(file.type)) {
    throw new Error('Please upload a PNG, JPEG, or WebP image.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image must be smaller than 10 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const originalDataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the uploaded image.'));
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const base64 = originalDataUrl.split(',')[1] || '';
          resolve({
            data: base64,
            mimeType: file.type,
            dataUrl: originalDataUrl,
            fileName: file.name,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outMime, 0.88);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({
          data: base64,
          mimeType: outMime,
          dataUrl,
          fileName: file.name,
        });
      };
      img.src = originalDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const ProblemStarter: React.FC<ProblemStarterProps> = ({
  initialSubject,
  isSubmitting,
  errorMessage,
  onStartProblem,
  onClearError,
}) => {
  const [subject, setSubject] = useState<StemSubject>(initialSubject);
  const [problemText, setProblemText] = useState('');
  const [uploadedImage, setUploadedImage] = useState<UploadedImage | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showAllSamples, setShowAllSamples] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const subjects: { id: StemSubject; label: string }[] = [
    { id: 'calculus', label: 'Calculus' },
    { id: 'physics', label: 'Physics' },
    { id: 'chemistry', label: 'Chemistry' },
  ];

  const handleFile = async (file: File) => {
    setUploadError(null);
    onClearError();
    try {
      const processed = await processImageFile(file);
      setUploadedImage(processed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const handleInsertSymbol = (insert: string) => {
    const el = textareaRef.current;
    if (!el) {
      setProblemText((prev) => prev + insert);
      return;
    }
    const start = el.selectionStart ?? problemText.length;
    const end = el.selectionEnd ?? problemText.length;
    const next = problemText.slice(0, start) + insert + problemText.slice(end);
    setProblemText(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + insert.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((!problemText.trim() && !uploadedImage) || isSubmitting) return;
    onStartProblem({
      subject,
      problemText: problemText.trim(),
      image: uploadedImage,
    });
  };

  const handleSampleClick = (sample: SampleProblem) => {
    setSubject(sample.subject);
    setProblemText(sample.problemText);
    setUploadedImage(null);
    onStartProblem({
      subject: sample.subject,
      problemText: sample.problemText,
      image: null,
    });
  };

  const filteredSamples = showAllSamples
    ? SAMPLE_PROBLEMS
    : SAMPLE_PROBLEMS.filter((s) => s.subject === subject);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Main Problem Entry Column */}
        <div className="lg:col-span-7">
          <div className="mb-8">
            <p className="text-sm font-medium text-[#1D4ED8] mb-2">
              Socratic STEM Workbook
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#111827] leading-[1.18] max-w-2xl">
              Work through calculus, physics, and chemistry one clear step at a time.
            </h1>
            <p className="mt-3 text-[15px] text-[#4B5563] leading-relaxed max-w-xl">
              Type a question or upload a photo of your homework. Socratica guides you with one focused hint per turn, draws the exact mathematical or physical pattern for each step, and unlocks the full worked solution after three attempts.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8"
          >
            {/* Subject Segmented Control */}
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <span className="text-sm font-medium text-[#111827]">Subject</span>
              <div
                className="inline-flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg"
                role="radiogroup"
                aria-label="STEM Subject"
              >
                {subjects.map((item) => {
                  const active = subject === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSubject(item.id)}
                      className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            </div>

            {/* Problem Input Textarea */}
            <label htmlFor="problem-textarea" className="sr-only">
              Enter your homework problem
            </label>
            <textarea
              id="problem-textarea"
              ref={textareaRef}
              rows={5}
              value={problemText}
              onChange={(e) => {
                setProblemText(e.target.value);
                if (errorMessage) onClearError();
              }}
              placeholder={
                subject === 'calculus'
                  ? 'Example: Find the volume of the solid formed by revolving y = √x from x = 0 to x = 4 around the x-axis...'
                  : subject === 'physics'
                    ? 'Example: Two blocks (3 kg and 5 kg) are connected over a frictionless pulley on a 30° incline...'
                    : 'Example: Balance the redox reaction in acidic solution and identify the oxidizing agent...'
              }
              className="w-full rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] focus:bg-white focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 px-4 py-3 text-[15px] text-[#111827] placeholder:text-[#9CA3AF] outline-none resize-y transition-colors"
            />

            {/* Subject Symbol Insert Strip */}
            <div className="mt-3 flex items-center gap-1.5 flex-wrap">
              <span className="text-xs text-[#6B7280] mr-1">Insert symbol:</span>
              {STEM_SYMBOLS[subject].map((sym) => (
                <button
                  key={sym.label}
                  type="button"
                  onClick={() => handleInsertSymbol(sym.insert)}
                  className="px-2 py-1 text-xs font-mono text-[#374151] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded transition-colors cursor-pointer"
                >
                  {sym.label}
                </button>
              ))}
            </div>

            {/* Photo Upload Dropzone */}
            <div className="mt-5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                  e.target.value = '';
                }}
              />

              {uploadedImage ? (
                <div className="flex items-center justify-between gap-4 p-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB]">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={uploadedImage.dataUrl}
                      alt="Uploaded homework problem"
                      className="w-16 h-12 object-cover rounded border border-[#E5E7EB] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111827] truncate">
                        {uploadedImage.fileName}
                      </p>
                      <p className="text-xs text-[#6B7280]">
                        Ready for multimodal reading
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUploadedImage(null)}
                    className="p-1.5 text-[#6B7280] hover:text-[#B91C1C] rounded-md transition-colors cursor-pointer"
                    aria-label="Remove uploaded image"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleFile(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex items-center justify-between gap-4 px-4 py-3.5 rounded-lg border border-dashed transition-colors cursor-pointer ${
                    isDragging
                      ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                      : 'border-[#D1D5DB] hover:border-[#9CA3AF] bg-[#F9FAFB]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <ImageIcon className="w-4 h-4 text-[#4B5563] shrink-0" />
                    <span className="text-sm text-[#4B5563]">
                      Upload or drop a photo of a handwritten or textbook problem
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] whitespace-nowrap shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    Choose Photo
                  </span>
                </div>
              )}
            </div>

            {(uploadError || errorMessage) && (
              <div className="mt-4 px-4 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C]">
                {uploadError || errorMessage}
              </div>
            )}

            <div className="mt-6 pt-5 border-t border-[#F3F4F6] flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-[#6B7280]">
                One step per turn · Exact pattern diagram drawn automatically
              </p>
              <button
                type="submit"
                disabled={isSubmitting || (!problemText.trim() && !uploadedImage)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSubmitting ? 'Analyzing Problem...' : 'Start Guided Session'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>

        {/* Curated Practice Problems Column */}
        <div className="lg:col-span-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              Curated Practice Problems
            </h2>
            <button
              type="button"
              onClick={() => setShowAllSamples((v) => !v)}
              className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showAllSamples ? `Filter to ${subject}` : 'Show all subjects'}
            </button>
          </div>

          <div className="divide-y divide-[#E5E7EB] border-t border-b border-[#E5E7EB] bg-white rounded-xl overflow-hidden border">
            {filteredSamples.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSampleClick(sample)}
                className="w-full text-left p-5 hover:bg-[#F9FAFB] transition-colors disabled:opacity-60 cursor-pointer group"
              >
                <div className="flex items-center gap-2 text-xs text-[#6B7280] mb-1.5">
                  <span className="capitalize font-medium text-[#374151]">{sample.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span>{sample.topic}</span>
                </div>
                <h3 className="font-display text-base font-semibold text-[#111827] group-hover:text-[#1D4ED8] transition-colors">
                  {sample.title}
                </h3>
                <div className="mt-2 py-1.5 px-2.5 bg-[#F9FAFB] rounded border border-[#F3F4F6] text-xs text-[#1F2937] overflow-x-auto">
                  <InlineFormula formula={sample.previewFormula} />
                </div>
                <p className="mt-2 text-xs text-[#4B5563] line-clamp-2 leading-relaxed">
                  {sample.problemText}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
