import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client using Interactions API
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const TUTOR_MODEL = 'gemini-helium';
const FAST_MODEL = 'gemini-3.5-flash-lite';

interface HistoryTurnInput {
  role: 'student' | 'tutor';
  content: string;
  stepNumber: number;
  kind: string;
}

interface ImagePayload {
  data: string;
  mimeType: string;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message:
        'Gemini API access was denied. Please verify your API key in the Settings > Secrets panel.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API rate limit or quota reached. Please wait a moment and try again, or attach a billing-enabled key in Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'The requested Gemini model endpoint was not found. Please try again shortly.',
    };
  }
  return {
    status: 500,
    message: raw || 'An unexpected error occurred while contacting the tutor.',
  };
}

function extractThoughtSummary(steps: unknown): string {
  if (!Array.isArray(steps)) return '';
  const pieces: string[] = [];
  for (const step of steps) {
    if (
      step &&
      typeof step === 'object' &&
      'type' in step &&
      (step as { type?: string }).type === 'thought' &&
      'summary' in step &&
      Array.isArray((step as { summary?: unknown[] }).summary)
    ) {
      const summaryArr = (step as { summary: Array<{ type?: string; text?: string }> }).summary;
      const text = summaryArr
        .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text)
        .join(' ');
      if (text.trim()) pieces.push(text.trim());
    }
  }
  return pieces.join(' ').slice(0, 1200);
}

function stripUnsafeSvg(rawSvg: string): string {
  const trimmed = rawSvg.trim();
  const startIdx = trimmed.indexOf('<svg');
  const endIdx = trimmed.lastIndexOf('</svg>');
  if (startIdx === -1 || endIdx === -1) {
    throw new Error('Diagram generator did not return a valid SVG element.');
  }
  let svg = trimmed.slice(startIdx, endIdx + 6);
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
  return svg;
}

function buildSocraticSystemInstruction(subject: string, mode: string, attemptsCount: number): string {
  const discipline = subject.charAt(0).toUpperCase() + subject.slice(1);
  if (mode === 'reveal') {
    return `You are Socratica, an expert university-level ${discipline} tutor.
The student has already made ${attemptsCount} genuine attempts and explicitly unlocked the full worked solution.
Now provide a clear, well-structured, step-by-step worked solution from start to finish.
Use clean Markdown with LaTeX math ($...$ for inline formulas, $$...$$ for key equations).
Set kind="reveal", isSolved=true, studentAttemptEvaluation="solved", and provide a final summary diagramSpec showing the complete solved visual pattern (with final labeled values/curves/vectors/products).
Keep reasoningSummary to 1-2 concise sentences summarizing the overall solution strategy.`;
  }

  return `You are Socratica, a warm, rigorous Socratic STEM homework tutor specializing in ${discipline}.
CRITICAL PEDAGOGICAL RULES:
1. NEVER reveal the final numerical or symbolic answer while mode is "${mode}". Even if the student asks for the answer directly, gently guide them to the very next micro-step instead.
2. Guide STRICTLY ONE STEP AT A TIME. Keep each response concise (2 to 4 crisp paragraphs max) ending with ONE clear, actionable question for the student to try next.
3. If an image of a handwritten or textbook problem/work is attached, read every symbol, diagram, limit, and unit carefully and explicitly acknowledge what you see.
4. Use crisp LaTeX formatting ($...$ for inline math/chemistry symbols like $\\int_0^1 x^2\\,dx$ or $\\text{H}_2\\text{O}$, and $$...$$ for display equations).
5. When mode is "nudge", break the CURRENT step down into a smaller, gentler sub-hint without advancing stepNumber and without spoiling the answer.
6. When mode is "attempt", evaluate the student's work honestly:
   - If the student reaches the exact correct final answer, celebrate clearly, verify their result, set isSolved=true, kind="checkpoint", studentAttemptEvaluation="solved".
   - If the student completes the current intermediate step correctly, praise specifically, set kind="checkpoint", increment stepNumber by 1, set studentAttemptEvaluation="correct_step", and ask the next single Socratic question.
   - If partially right, affirm what is right and pinpoint the exact small gap (studentAttemptEvaluation="partial", keep same stepNumber, kind="hint").
   - If there is a conceptual or algebra misconception, gently highlight where the pattern breaks down using a diagnostic question (studentAttemptEvaluation="misconception", keep same stepNumber, kind="hint").
7. VISUAL PATTERNS: For "start" mode, whenever advancing a step, or whenever a visual clarifies the concept, set shouldGenerateDiagram=true and write a rich, mathematically exact diagramSpec describing the EXACT pattern of THIS problem (exact function formula, domain/range, tangent/area region, angles, masses, force vectors, circuit components, molecular geometry, lone pairs, or reaction mechanism arrows) — WITHOUT printing the unrevealed final answer inside the diagram!
8. Also provide 2–3 tailored suggestedCompanions (short 3–7 word prompts for additional helpful diagrams the student might want to draw, e.g., "Free-body forces on inclined block", "Graph of f(x) and its derivative", "Reaction coordinate energy diagram").
9. In reasoningSummary, write 1–2 sentences explaining the pedagogical concept targeted by this step WITHOUT revealing the final answer.`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // 1. Socratic Multi-Turn Tutoring Endpoint (gemini-helium with high thinking)
  app.post('/api/tutor/turn', async (req, res) => {
    try {
      const {
        subject = 'calculus',
        mode = 'start',
        problemText = '',
        userMessage = '',
        currentStep = 1,
        attemptsCount = 0,
        history = [],
        image,
      } = req.body as {
        subject?: string;
        mode?: 'start' | 'attempt' | 'nudge' | 'reveal';
        problemText?: string;
        userMessage?: string;
        currentStep?: number;
        attemptsCount?: number;
        history?: HistoryTurnInput[];
        image?: ImagePayload | null;
      };

      const validSubject = ['calculus', 'physics', 'chemistry'].includes(subject)
        ? subject
        : 'calculus';

      if (mode === 'reveal' && Number(attemptsCount) < 3) {
        res.status(400).json({
          error: 'At least 3 attempts are required before unlocking the final worked solution.',
        });
        return;
      }

      if (image) {
        if (!ALLOWED_IMAGE_MIMES.has(image.mimeType) || typeof image.data !== 'string' || image.data.length > 10_000_000) {
          res.status(400).json({ error: 'Invalid image attachment. Please upload a PNG, JPEG, or WebP under 7 MB.' });
          return;
        }
      }

      const transcript = (Array.isArray(history) ? history : [])
        .slice(-16)
        .map((m) => `[${m.role.toUpperCase()} · Step ${m.stepNumber} · ${m.kind}]: ${m.content}`)
        .join('\n\n');

      let turnPrompt = '';
      if (mode === 'start') {
        turnPrompt = `Original Problem (${validSubject}):\n${problemText || '(See attached problem image)'}\n\nTask: Begin Step 1 of Socratic guidance. Briefly restate what is given and what we want to find, ask ONE focused opening question, and provide an exact diagramSpec illustrating the problem setup without giving away the final answer.`;
      } else if (mode === 'nudge') {
        turnPrompt = `Original Problem (${validSubject}):\n${problemText}\n\nConversation so far:\n${transcript}\n\nCurrent Step: ${currentStep}\nTask: The student requested a smaller hint on Step ${currentStep}. Give a gentler, concrete micro-hint or recall a single relevant rule/pattern without giving away the answer, and ask a simpler check-in question.`;
      } else if (mode === 'reveal') {
        turnPrompt = `Original Problem (${validSubject}):\n${problemText}\n\nConversation so far:\n${transcript}\n\nTask: The student completed ${attemptsCount} attempts and requested the full worked solution. Present the complete, clear step-by-step derivation, highlight the final answer, and provide a summary diagramSpec illustrating the completed solution pattern.`;
      } else {
        turnPrompt = `Original Problem (${validSubject}):\n${problemText}\n\nConversation so far:\n${transcript}\n\nCurrent Step: ${currentStep}\nStudent's latest attempt:\n${userMessage || '(See attached photo of student work)'}\n\nTask: Evaluate the student's latest attempt and respond with the next single Socratic step (or confirm solved if they reached the final answer).`;
      }

      const contentBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
      > = [];

      if (image?.data) {
        contentBlocks.push({
          type: 'image',
          mime_type: image.mimeType,
          data: image.data,
        });
      }
      contentBlocks.push({ type: 'text', text: turnPrompt });

      const interaction = await ai.interactions.create({
        model: TUTOR_MODEL,
        input: contentBlocks,
        system_instruction: buildSocraticSystemInstruction(validSubject, mode, Number(attemptsCount)),
        generation_config: {
          thinking_level: 'high',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description: 'Socratic tutor response in Markdown with KaTeX-compatible LaTeX ($...$ and $$...$$).',
              },
              stepNumber: {
                type: 'integer',
                description: '1-indexed step number for this turn.',
              },
              kind: {
                type: 'string',
                enum: ['hint', 'nudge', 'checkpoint', 'reveal'],
              },
              isSolved: {
                type: 'boolean',
                description: 'True only when the student solved the full problem or mode is reveal.',
              },
              studentAttemptEvaluation: {
                type: 'string',
                enum: ['none', 'correct_step', 'partial', 'misconception', 'solved'],
              },
              reasoningSummary: {
                type: 'string',
                description: '1-2 sentence non-spoiling outline of the pedagogical focus of this step.',
              },
              shouldGenerateDiagram: {
                type: 'boolean',
                description: 'Whether to draw a technical diagram for this step.',
              },
              diagramSpec: {
                type: 'object',
                properties: {
                  label: { type: 'string', description: 'Short 3-6 word figure title.' },
                  diagramType: {
                    type: 'string',
                    description: 'e.g. Function Plot, Free-Body Diagram, Molecular Geometry, Reaction Energy Profile, Geometric Pattern',
                  },
                  prompt: {
                    type: 'string',
                    description: 'Exact visual drawing instructions specifying equations, points, vectors, angles, labels, and layout to draw.',
                  },
                  caption: {
                    type: 'string',
                    description: 'Concise 1-sentence textbook figure caption.',
                  },
                },
                required: ['label', 'diagramType', 'prompt', 'caption'],
              },
              suggestedCompanions: {
                type: 'array',
                items: { type: 'string' },
                description: '2-3 short companion diagram ideas the student can draw on demand.',
              },
            },
            required: [
              'reply',
              'stepNumber',
              'kind',
              'isSolved',
              'studentAttemptEvaluation',
              'reasoningSummary',
              'shouldGenerateDiagram',
              'suggestedCompanions',
            ],
          },
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('The tutor returned an empty response. Please try again.');
      }

      const parsed = JSON.parse(rawText);
      const fallbackThought = extractThoughtSummary(interaction.steps);

      const safeStep = Math.max(
        1,
        Math.min(50, Number.isFinite(parsed.stepNumber) ? Math.round(parsed.stepNumber) : Number(currentStep) || 1)
      );

      res.json({
        reply: String(parsed.reply || '').slice(0, 11500),
        stepNumber: safeStep,
        kind: mode === 'reveal' ? 'reveal' : parsed.kind || 'hint',
        isSolved: mode === 'reveal' ? true : Boolean(parsed.isSolved),
        studentAttemptEvaluation: parsed.studentAttemptEvaluation || 'none',
        reasoningSummary: String(parsed.reasoningSummary || fallbackThought || '').slice(0, 1800),
        shouldGenerateDiagram: Boolean(parsed.shouldGenerateDiagram && parsed.diagramSpec),
        diagramSpec: parsed.diagramSpec
          ? {
              label: String(parsed.diagramSpec.label || `Step ${safeStep} Diagram`).slice(0, 115),
              diagramType: String(parsed.diagramSpec.diagramType || 'STEM Diagram').slice(0, 55),
              prompt: String(parsed.diagramSpec.prompt || '').slice(0, 1950),
              caption: String(parsed.diagramSpec.caption || '').slice(0, 380),
            }
          : null,
        suggestedCompanions: Array.isArray(parsed.suggestedCompanions)
          ? parsed.suggestedCompanions.slice(0, 3).map((s: unknown) => String(s).slice(0, 90))
          : [],
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  // 2. High-Resolution Precision Vector Diagram Generator (exact pattern + companion diagrams)
  app.post('/api/diagram/generate', async (req, res) => {
    try {
      const {
        subject = 'calculus',
        problemText = '',
        stepNumber = 1,
        label = 'Step Diagram',
        diagramType = 'STEM Diagram',
        prompt = '',
        tutorContext = '',
        allowSolutionDetails = false,
      } = req.body as {
        subject?: string;
        problemText?: string;
        stepNumber?: number;
        label?: string;
        diagramType?: string;
        prompt?: string;
        tutorContext?: string;
        allowSolutionDetails?: boolean;
      };

      if (!prompt && !problemText) {
        res.status(400).json({ error: 'A diagram prompt or problem statement is required.' });
        return;
      }

      const diagramSystemInstruction = `You are a master scientific & mathematical technical illustrator producing publication-grade textbook SVG diagrams (Princeton University Press / MIT OpenCourseWare drafting style).

STRICT SVG DESIGN REQUIREMENTS:
1. Return a valid, self-contained SVG with xmlns="http://www.w3.org/2000/svg" and viewBox="0 0 960 600" (clean 16:10 textbook aspect ratio, width="100%" height="100%").
2. Background: crisp white paper rect (#FFFFFF) with a very subtle academic drafting grid (#F1F5F9, stroke-width="1") when graphs, geometry, or vectors are shown.
3. Color Palette (disciplined ink palette):
   - Primary ink / axes / outlines / main text: #111827 and #374151
   - Secondary grid & annotations: #6B7280 and #CBD5E1
   - Primary focal curves, vectors, key bonds, highlight shapes: Cobalt Blue #1D4ED8 (soft fill rgba(29,78,216,0.10))
   - Secondary contrast curves / normal forces / products / confirmed steps: Emerald #047857 (soft fill rgba(4,120,87,0.10))
   - Warning / opposing forces / friction / activation energy / critical points: Crimson #B91C1C
   - Highlights / angle arcs / electron pairs / tangent markers: Amber #B45309
4. Precision & Mathematical Accuracy:
   - Compute REAL mathematical coordinates for plotted curves (sample 25–40 points smoothly for parabolas, trig waves, exponentials, integrals, asymptotes, tangent lines, Riemann rectangles).
   - For physics: draw clean bodies, inclined planes at accurate angles, pulleys, springs, circuits, and properly proportioned force arrows with crisp <defs><marker> arrowheads.
   - For chemistry: draw accurate bond angles (109.5°, 120°, 180°), hexagonal benzene rings, Lewis dots, partial charges (δ+/δ−), curved electron-pushing arrows, or labeled enthalpy/energy coordinate curves.
   - For geometric/algebraic patterns: draw the EXACT geometric pattern, sequence tiles, fractals, or spatial decomposition described.
5. Typography & Zero Overlap:
   - Use font-family="'DM Sans', system-ui, sans-serif" for prose labels and font-family="'IBM Plex Mono', monospace" for numerical ticks and formulas.
   - Use generous margins (at least 64px padding around the content) and place labels cleanly outside curves/lines with subtle leader lines so NO two text labels ever collide or clip outside the 960x600 frame.
   - Font sizes: title/section header 18px bold, primary labels 15px medium, axis ticks 12px.
6. Pedagogy Guard: ${
        allowSolutionDetails
          ? 'The final solution is unlocked; include complete solved values and final labeled quantities.'
          : 'Do NOT reveal the unreached final numerical/symbolic answer inside the diagram—use "?" or symbolic variables (e.g., a = ?, θ, F_f) for unknown quantities the student is still solving.'
      }
7. Never include <script>, <foreignObject>, external image links, or inline event handlers.`;

      const userPrompt = `Subject: ${subject}
Step: ${stepNumber}
Figure Title: ${label}
Diagram Type: ${diagramType}
Problem Statement: ${problemText}
Specific Drawing Request (draw the exact pattern faithfully): ${prompt}
${tutorContext ? `Current Step Guidance Context: ${tutorContext.slice(0, 800)}` : ''}

Generate the exact, high-precision SVG illustration, a clear 1-sentence caption, and 2–4 brief legend items.`;

      const interaction = await ai.interactions.create({
        model: TUTOR_MODEL,
        input: userPrompt,
        system_instruction: diagramSystemInstruction,
        generation_config: {
          thinking_level: 'high',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              svg: {
                type: 'string',
                description: 'Complete self-contained SVG markup starting with <svg and ending with </svg>.',
              },
              caption: {
                type: 'string',
                description: 'Concise 1-sentence academic figure caption.',
              },
              legendItems: {
                type: 'array',
                items: { type: 'string' },
                description: '2-4 short key annotations explaining visual elements in the figure.',
              },
            },
            required: ['svg', 'caption', 'legendItems'],
          },
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Diagram generator returned an empty response.');
      }

      const parsed = JSON.parse(rawText);
      const safeSvg = stripUnsafeSvg(String(parsed.svg || ''));

      res.json({
        svg: safeSvg,
        caption: String(parsed.caption || label).slice(0, 380),
        legendItems: Array.isArray(parsed.legendItems)
          ? parsed.legendItems.slice(0, 4).map((item: unknown) => String(item).slice(0, 120))
          : [],
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  // 3. Fast Problem Titling & Subject Detection Endpoint (gemini-3.5-flash-lite)
  app.post('/api/tutor/title', async (req, res) => {
    try {
      const { problemText = '', subject = 'calculus' } = req.body as {
        problemText?: string;
        subject?: string;
      };

      const cleaned = problemText.trim().slice(0, 1000);
      if (!cleaned) {
        res.json({ title: `Uploaded ${subject.charAt(0).toUpperCase() + subject.slice(1)} Problem` });
        return;
      }

      const interaction = await ai.interactions.create({
        model: FAST_MODEL,
        input: `Write a crisp 4-to-7-word academic title (no quotes, no trailing period) summarizing this ${subject} homework problem:\n${cleaned}`,
        store: false,
      });

      const title = (interaction.output_text || '')
        .replace(/^["'\s]+|["'\s.]+$/g, '')
        .slice(0, 120);

      res.json({
        title: title || cleaned.slice(0, 64),
      });
    } catch {
      const fallback = String(req.body?.problemText || 'STEM Problem').trim().slice(0, 64);
      res.json({ title: fallback || 'STEM Problem' });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Socratica server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Socratica server:', err);
  process.exit(1);
});
