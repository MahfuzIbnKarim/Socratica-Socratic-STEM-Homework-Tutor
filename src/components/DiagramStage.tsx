import React, { useMemo, useState, useEffect } from 'react';
import DOMPurify from 'dompurify';
import {
  Maximize2,
  Download,
  RefreshCw,
  Plus,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Compass,
} from 'lucide-react';
import type { RenderedDiagram, StemSubject } from '../types';
import { COMPANION_PRESETS } from '../data/sampleProblems';

interface DiagramStageProps {
  subject: StemSubject;
  diagrams: RenderedDiagram[];
  activeDiagramId: string | null;
  onSelectDiagram: (id: string) => void;
  onRegenerateDiagram: (diagram: RenderedDiagram) => void;
  onGenerateCompanion: (payload: {
    label: string;
    diagramType: string;
    prompt: string;
  }) => void;
  isGeneratingDiagram: boolean;
  suggestedCompanions: string[];
}

function sanitizeSvgMarkup(svg: string): string {
  return DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'],
  });
}

function downloadSvgFile(svg: string, filename: string) {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function downloadHighResPng(svg: string, filename: string) {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1920;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `${filename}-2x.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    URL.revokeObjectURL(url);
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}

export const DiagramStage: React.FC<DiagramStageProps> = ({
  subject,
  diagrams,
  activeDiagramId,
  onSelectDiagram,
  onRegenerateDiagram,
  onGenerateCompanion,
  isGeneratingDiagram,
  suggestedCompanions,
}) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [customPrompt, setCustomPrompt] = useState('');

  const activeDiagram = useMemo(() => {
    if (diagrams.length === 0) return null;
    return diagrams.find((d) => d.id === activeDiagramId) || diagrams[diagrams.length - 1];
  }, [diagrams, activeDiagramId]);

  const sanitizedSvg = useMemo(() => {
    if (!activeDiagram?.svg) return '';
    return sanitizeSvgMarkup(activeDiagram.svg);
  }, [activeDiagram?.svg]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxOpen]);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customPrompt.trim();
    if (!cleaned || isGeneratingDiagram) return;
    onGenerateCompanion({
      label: cleaned.slice(0, 52),
      diagramType: 'Custom Pattern',
      prompt: cleaned,
    });
    setCustomPrompt('');
  };

  const presets = COMPANION_PRESETS[subject];
  const activeIndex = activeDiagram ? diagrams.findIndex((d) => d.id === activeDiagram.id) : -1;

  return (
    <section
      aria-label="Visual Pattern and Diagram Stage"
      className="flex flex-col bg-white border border-[#E5E7EB] rounded-xl overflow-hidden"
    >
      {/* Top Figure Metadata & Export Toolbar */}
      <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {activeDiagram ? (
            <div className="flex items-center gap-2 text-xs text-[#6B7280] flex-wrap">
              <span className="font-mono tabular-nums font-medium text-[#111827]">
                Fig. {activeIndex + 1}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Step {activeDiagram.stepNumber}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#374151] font-medium truncate max-w-[260px]">
                {activeDiagram.label}
              </span>
            </div>
          ) : (
            <span className="text-xs font-medium text-[#6B7280]">
              Visual Pattern Stage
            </span>
          )}
        </div>

        {activeDiagram && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isGeneratingDiagram || activeDiagram.isLoading}
              onClick={() => onRegenerateDiagram(activeDiagram)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Redraw this diagram"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${activeDiagram.isLoading ? 'animate-spin' : ''}`} />
              Redraw
            </button>
            {sanitizedSvg && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    downloadHighResPng(
                      sanitizedSvg,
                      `socratica-step-${activeDiagram.stepNumber}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Download high-resolution PNG"
                >
                  <Download className="w-3.5 h-3.5" />
                  PNG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadSvgFile(
                      sanitizedSvg,
                      `socratica-step-${activeDiagram.stepNumber}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Download vector SVG"
                >
                  SVG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoomScale(1);
                    setLightboxOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#1D4ED8] hover:bg-[#EFF6FF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Inspect diagram full-screen"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  Zoom
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Main Drafting-Paper Canvas */}
      <div className="relative academic-grid-paper aspect-[16/10] w-full flex items-center justify-center p-4 sm:p-5 overflow-hidden">
        {!activeDiagram && isGeneratingDiagram ? (
          <div className="text-center max-w-sm">
            <div className="w-10 h-10 mx-auto mb-3 rounded-full border-2 border-[#E5E7EB] border-t-[#1D4ED8] animate-spin" />
            <p className="font-display text-base font-semibold text-[#111827]">
              Drafting exact step diagram
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Plotting accurate geometry, axes, and labels for this problem...
            </p>
          </div>
        ) : !activeDiagram ? (
          <div className="text-center max-w-sm px-4">
            <Compass className="w-7 h-7 text-[#9CA3AF] mx-auto mb-3" />
            <p className="font-display text-base font-semibold text-[#111827]">
              No diagram drawn yet
            </p>
            <p className="mt-1 text-xs text-[#6B7280] leading-relaxed">
              Your tutor will automatically illustrate key steps, or choose any diagram pattern below to draw it right away.
            </p>
          </div>
        ) : activeDiagram.isLoading ? (
          <div className="text-center max-w-sm">
            <div className="w-10 h-10 mx-auto mb-3 rounded-full border-2 border-[#E5E7EB] border-t-[#1D4ED8] animate-spin" />
            <p className="font-display text-base font-semibold text-[#111827]">
              Drawing {activeDiagram.label}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Computing coordinates and drafting clean textbook vectors...
            </p>
          </div>
        ) : activeDiagram.error ? (
          <div className="text-center max-w-md px-5 py-4 bg-white/95 border border-[#FECACA] rounded-lg">
            <p className="text-sm font-medium text-[#B91C1C]">
              Could not render this diagram
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">{activeDiagram.error}</p>
            <button
              type="button"
              onClick={() => onRegenerateDiagram(activeDiagram)}
              className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Try Drawing Again
            </button>
          </div>
        ) : !sanitizedSvg ? (
          <div className="text-center max-w-md px-5 py-5 bg-white/95 border border-[#E5E7EB] rounded-lg">
            <p className="font-display text-base font-semibold text-[#111827]">
              {activeDiagram.label}
            </p>
            <p className="mt-1 text-xs text-[#6B7280] leading-relaxed">
              This synced figure prompt was restored from your account history. Render it on this device to view the high-resolution vector illustration.
            </p>
            <button
              type="button"
              disabled={isGeneratingDiagram}
              onClick={() => onRegenerateDiagram(activeDiagram)}
              className="mt-3.5 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-md transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Render High-Res Figure
            </button>
          </div>
        ) : (
          <div
            className="w-full h-full flex items-center justify-center [&>svg]:w-full [&>svg]:h-full [&>svg]:max-h-full [&>svg]:object-contain [&>svg]:rounded-md [&>svg]:shadow-xs"
            dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
          />
        )}
      </div>

      {/* Caption & Legend Strip */}
      {activeDiagram && (
        <div className="px-5 py-3.5 border-t border-[#E5E7EB] bg-[#F9FAFB]">
          <p className="text-sm text-[#1F2937] leading-relaxed">
            <span className="font-medium text-[#111827]">Caption: </span>
            {activeDiagram.caption}
          </p>
          {activeDiagram.legendItems && activeDiagram.legendItems.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B5563]">
              {activeDiagram.legendItems.map((item, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <span aria-hidden="true" className="text-[#CBD5E1]">·</span>}
                  <span>{item}</span>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Step Diagram Filmstrip */}
      {diagrams.length > 1 && (
        <div className="px-5 py-3 border-t border-[#E5E7EB] bg-white">
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {diagrams.map((item, idx) => {
              const isSelected = activeDiagram?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectDiagram(item.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:text-[#111827] hover:border-[#D1D5DB]'
                  }`}
                >
                  <span className="font-mono tabular-nums mr-1.5">Fig {idx + 1}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Draw Companion / Additional Diagrams Panel */}
      <div className="px-5 py-4 border-t border-[#E5E7EB] bg-white">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h3 className="text-xs font-semibold text-[#111827]">
            Draw Exact Pattern or Companion Diagram
          </h3>
          <span className="text-xs text-[#6B7280]">
            Add alternate views whenever needed
          </span>
        </div>

        {/* Tutor-suggested & discipline presets */}
        <div className="flex flex-wrap gap-2 mb-3">
          {suggestedCompanions.map((suggestion, idx) => (
            <button
              key={`sugg-${idx}`}
              type="button"
              disabled={isGeneratingDiagram}
              onClick={() =>
                onGenerateCompanion({
                  label: suggestion.slice(0, 52),
                  diagramType: 'Suggested Pattern',
                  prompt: suggestion,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {suggestion}
            </button>
          ))}
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={isGeneratingDiagram}
              onClick={() =>
                onGenerateCompanion({
                  label: preset.label,
                  diagramType: preset.diagramType,
                  prompt: preset.promptPrefix,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#374151] bg-[#F3F4F6] hover:bg-[#E5E7EB] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {preset.label}
            </button>
          ))}
        </div>

        {/* Custom diagram prompt */}
        <form onSubmit={handleCustomSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder="Request another drawing (e.g., zoom into angle θ, show component vectors, draw orbital overlap)..."
            className="flex-1 min-w-0 px-3 py-2 text-sm bg-[#F9FAFB] border border-[#D1D5DB] focus:bg-white focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 rounded-lg outline-none transition-colors"
          />
          <button
            type="submit"
            disabled={isGeneratingDiagram || !customPrompt.trim()}
            className="px-3.5 py-2 text-xs font-medium text-[#111827] bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-[#D1D5DB] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGeneratingDiagram ? 'Drawing...' : 'Draw'}
          </button>
        </form>
      </div>

      {/* Full-Screen Zoom Lightbox */}
      {lightboxOpen && activeDiagram && sanitizedSvg && (
        <div
          className="fixed inset-0 z-50 bg-[#111827]/75 backdrop-blur-xs flex items-center justify-center p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={activeDiagram.label}
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-[#E5E7EB] w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-display text-base font-semibold text-[#111827] truncate">
                  {activeDiagram.label}
                </p>
                <p className="text-xs text-[#6B7280] truncate">{activeDiagram.caption}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
                  className="p-2 text-[#374151] hover:bg-[#F3F4F6] rounded-md cursor-pointer"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="font-mono text-xs tabular-nums text-[#374151] w-12 text-center">
                  {Math.round(zoomScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
                  className="p-2 text-[#374151] hover:bg-[#F3F4F6] rounded-md cursor-pointer"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomScale(1)}
                  className="p-2 text-[#374151] hover:bg-[#F3F4F6] rounded-md cursor-pointer"
                  aria-label="Reset zoom"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  className="ml-2 p-2 text-[#374151] hover:bg-[#F3F4F6] rounded-md cursor-pointer"
                  aria-label="Close lightbox"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto academic-grid-paper p-6 flex items-center justify-center">
              <div
                style={{
                  transform: `scale(${zoomScale})`,
                  transformOrigin: 'center center',
                  transition: 'transform 150ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
                className="w-full max-w-4xl [&>svg]:w-full [&>svg]:h-auto"
                dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
