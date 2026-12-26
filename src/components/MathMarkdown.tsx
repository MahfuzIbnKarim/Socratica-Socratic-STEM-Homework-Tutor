import React, { useMemo } from 'react';
import katex from 'katex';

interface MathMarkdownProps {
  content: string;
  className?: string;
}

function renderLatex(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return expr;
  }
}

export function InlineFormula({ formula, className = '' }: { formula: string; className?: string }) {
  const html = useMemo(() => renderLatex(formula, false), [formula]);
  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function renderInlineTokens(line: string, keyPrefix: string): React.ReactNode[] {
  // Split inline LaTeX ($...$ or \(...\)), inline code (`...`), bold (**...**), italic (*...*)
  const tokenRegex =
    /(\\\([\s\S]+?\\\)|\$(?!\$)(?:\\.|[^$\\])+\$|`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith('$') && token.endsWith('$')) {
      const html = renderLatex(token.slice(1, -1), false);
      nodes.push(
        <span
          key={key}
          className="inline-block align-baseline mx-0.5"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      const html = renderLatex(token.slice(2, -2), false);
      nodes.push(
        <span
          key={key}
          className="inline-block align-baseline mx-0.5"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="font-mono text-[0.9em] bg-[#F3F4F6] text-[#111827] px-1.5 py-0.5 rounded"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-[#111827]">
          {renderInlineTokens(token.slice(2, -2), `${key}-b`)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes;
}

export const MathMarkdown: React.FC<MathMarkdownProps> = ({ content, className = '' }) => {
  const blocks = useMemo(() => {
    // Split out display math blocks ($$...$$ or \[...\]) first
    const normalized = content.replace(/\r\n/g, '\n');
    const segments = normalized.split(/(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\])/g);

    const out: React.ReactNode[] = [];
    segments.forEach((segment, segIdx) => {
      if (!segment) return;

      if (
        (segment.startsWith('$$') && segment.endsWith('$$')) ||
        (segment.startsWith('\\[') && segment.endsWith('\\]'))
      ) {
        const inner = segment.slice(2, -2);
        const html = renderLatex(inner, true);
        out.push(
          <div
            key={`math-${segIdx}`}
            className="my-3 py-2 px-3 bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg overflow-x-auto"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
        return;
      }

      // Split prose into paragraphs / lists
      const lines = segment.split('\n');
      let listItems: string[] = [];
      let listOrdered = false;
      let paragraphLines: string[] = [];

      const flushParagraph = (keySuffix: string) => {
        if (paragraphLines.length === 0) return;
        const text = paragraphLines.join(' ').trim();
        paragraphLines = [];
        if (!text) return;
        out.push(
          <p key={`p-${segIdx}-${keySuffix}`} className="mb-2.5 last:mb-0 leading-relaxed text-[#1F2937]">
            {renderInlineTokens(text, `p-${segIdx}-${keySuffix}`)}
          </p>
        );
      };

      const flushList = (keySuffix: string) => {
        if (listItems.length === 0) return;
        const items = [...listItems];
        const ordered = listOrdered;
        listItems = [];
        const ListTag = ordered ? 'ol' : 'ul';
        out.push(
          <ListTag
            key={`list-${segIdx}-${keySuffix}`}
            className={`mb-3 pl-5 space-y-1.5 text-[#1F2937] ${ordered ? 'list-decimal' : 'list-disc'}`}
          >
            {items.map((item, i) => (
              <li key={i} className="leading-relaxed">
                {renderInlineTokens(item, `li-${segIdx}-${keySuffix}-${i}`)}
              </li>
            ))}
          </ListTag>
        );
      };

      lines.forEach((rawLine, lineIdx) => {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          flushParagraph(`e${lineIdx}`);
          flushList(`e${lineIdx}`);
          return;
        }

        const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
        if (headingMatch) {
          flushParagraph(`h${lineIdx}`);
          flushList(`h${lineIdx}`);
          out.push(
            <h4
              key={`h-${segIdx}-${lineIdx}`}
              className="font-display font-semibold text-[#111827] text-base mt-3 mb-1.5"
            >
              {renderInlineTokens(headingMatch[2], `ht-${segIdx}-${lineIdx}`)}
            </h4>
          );
          return;
        }

        const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch) {
          flushParagraph(`b${lineIdx}`);
          if (listItems.length > 0 && listOrdered) flushList(`bo${lineIdx}`);
          listOrdered = false;
          listItems.push(bulletMatch[1]);
          return;
        }

        const orderedMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
        if (orderedMatch) {
          flushParagraph(`o${lineIdx}`);
          if (listItems.length > 0 && !listOrdered) flushList(`ob${lineIdx}`);
          listOrdered = true;
          listItems.push(orderedMatch[1]);
          return;
        }

        flushList(`t${lineIdx}`);
        paragraphLines.push(trimmed);
      });

      flushParagraph('end');
      flushList('end');
    });

    return out;
  }, [content]);

  return <div className={`text-[15px] ${className}`}>{blocks}</div>;
};
