1. Overview & Core Concept
What It Does: Students type a Calculus, Physics, or Chemistry problem (with quick math/chemistry symbol insertion) or upload a photo of handwritten or textbook homework. Instead of dumping the final answer, Socratica breaks the problem into logical checkpoints, asks one targeted Socratic question per turn, evaluates the student's work, and automatically generates a crisp, textbook-grade high-resolution illustration depicting the exact geometric, physical, or molecular pattern for that step. Students can also request additional companion diagrams (such as a free-body diagram, tangent-line plot, Lewis structure, or custom sketch) at any point.
Target Audience / Persona: High school AP/IB and university STEM students working through calculus, mechanics/electromagnetism, and general/organic chemistry problem sets who want real conceptual mastery rather than shortcut answers.
Key Value: Combines deep mathematical reasoning (gemini-4-carbon with high thinking) with bespoke step-by-step visual explanations (gemini-nano-banana-3) in a calm, distraction-free academic workbook that tracks progress across sessions and devices.
2. User Experience & Visual Design
Key User Flows
Problem Entry (Zero-State & New Session):
Students land directly in a clean academic notebook workspace. They choose a subject (Calculus, Physics, or Chemistry), type a question (with LaTeX-friendly math symbol buttons like ∫, ∂, ∑, √, π, θ, ⇌, Δ), or drag-and-drop/upload a problem image.
Curated starter problems across all three disciplines let students test a full guided session in one click.
One-Step-at-a-Time Socratic Guidance:
Submitting a problem analyzes the text/image using gemini-4-carbon (high thinking) and responds with Step 1: a concise diagnosis of what is given, a single guiding Socratic question, and an automatic high-resolution diagram illustrating the exact setup or pattern.
The student types an attempt (or uploads a photo of their scratch work). The tutor validates the attempt, gently corrects misconceptions if needed, advances to the next step when correct, or offers a smaller nudge via a "Need a Smaller Hint" control.
3-Try Unlock for Optional Solution Reveal:
A clean, unboxed attempt counter (Attempt 1 of 3, Attempt 2 of 3, Attempt 3 of 3) tracks substantive student tries on the active problem.
Before 3 tries, the "Reveal Final Solution" action displays the remaining tries needed. Once 3 tries are recorded, it unlocks and lets the student request the full step-by-step worked solution with a final summary diagram.
High-Resolution Pattern & Companion Diagrams:
The left/primary stage showcases the generated high-resolution diagram for the current step, complete with a zoom lightbox, 1K / 2K sharpness selector, caption, and an interactive Step Filmstrip to review earlier steps' diagrams.
Below the stage, an "Add Companion Diagram" bar lets students draw additional patterns on demand (e.g., Function & Tangent Plot, Free-Body Force Vectors, Molecular / Mechanism Diagram, Alternate Angle / Zoom-In, or a custom diagram request).
Cross-Device Synced Homework Library:
Signing in with Google syncs all problem sessions, subjects, step threads, and diagram prompts to Firestore. Reopening any past session restores the full Socratic conversation and displays cached diagrams instantly (with one-click regeneration for illustrations opened on a new device).
Visual Identity & Theme
Aesthetic Direction: Archival Academic Notebook — inspired by university press textbooks and precision engineering vellum. Calm, focused, airy, and completely free of decorative pills, glowing gradients, or artificial telemetry clutter.
Color Palette & Mood (Strict 60-30-10 discipline):
60% Neutral Paper Canvas: --background: #F9FAFB (crisp archival paper) and --surface: #FFFFFF (clean workbook sheet).
30% Structural Surfaces & Ink: --border: #E5E7EB (fine hairline rules), --surface-muted: #F3F4F6 (subtle recessed trays), --ink-primary: #111827 (rich charcoal drafting ink), --ink-secondary: #4B5563 (graphite annotations).
10% Focal & Semantic Accents: --primary: #1D4ED8 (classic fountain-pen cobalt blue for primary CTAs and active step indicators), paired with explicit text+icon semantic states (#047857 Emerald for verified steps, #B45309 Amber for gentle hints/nudges, #B91C1C Crimson for misconception alerts—never hue-only).
Typography & Hierarchy (Strict 2+1 Font Pairing):
Display & Headings: Fraunces (600 SemiBold) for the wordmark, problem headings, and step titles—bringing unmistakable scholarly character.
Body Prose & Controls: DM Sans (400 Regular / 600 SemiBold) for crisp dialogue readability (15px–16px, 1.6 line-height, balanced measure).
Formulas & Tabular Figures: IBM Plex Mono (tabular-nums) for step numbers and attempt counters, paired with KaTeX math typesetting so every integral, fraction, vector, and chemical equation renders like publication-grade LaTeX.
Component Styling & Spatial Layout:
3-Zone Top Bar: Single-row header (gap-8) with the single-line Socratica wordmark on the left, 4 concise single-line navigation links (Workspace, Examples, History, Guide) in the center, and 1 primary action (Sign In or account menu) on the right.
Two-Zone Sandbox Split (1440px desktop baseline): 58% left/primary Visual Pattern Stage paired with 42% right Socratic Tutor Thread, separated by generous whitespace and hairline rules rather than nested boxes.
Zero-Pill Discipline: Metadata (subject, step index, timestamp, solved status) renders as quiet inline text separated by middots (Calculus · Step 2 · In Progress), never wrapped in colored capsule chips.
Interactive Feedback & Motion
Smooth 150–200ms compositor-only transitions (opacity, transform) for tab switches, step filmstrip changes, and diagram lightbox opens.
Distinct loading states: streaming tutor responses with a subtle thinking-progress indicator while gemini-4-carbon reasons, and a drafting-paper skeleton animation while gemini-nano-banana-3 renders a high-resolution illustration.
Graceful inline error banners with one-click retry if an API or network request fails—never silent fallbacks.
3. Key Product Decisions & Trade-Offs
Decision 1 — Dual-Model Server Pipeline (gemini-4-carbon + gemini-nano-banana-3)
Chosen Approach: Route Socratic reasoning, student-work checking, and multimodal problem reading to gemini-4-carbon with thinking_level: "high" (and no max_output_tokens cap), while routing high-resolution exact pattern and companion illustrations to gemini-nano-banana-3 via response_format: { type: "image" }. Use gemini-3.5-flash-lite for instant session titling.
Why: Separating deep STEM reasoning from dedicated high-resolution visual generation guarantees both rigorous mathematical accuracy (never prematurely leaking answers) and publication-quality diagrams.
Alternatives Considered: A single model returning raw inline SVG strings often breaks on complex physics scenes, 3D geometry, or organic chemistry structures compared to dedicated high-resolution image generation.
Decision 2 — Keeping Firestore Compact While Syncing High-Res Diagrams
Chosen Approach: Persist sessions, messages, attempt counts, step metadata, and exact diagram generation prompts in Cloud Firestore (users/{uid}/sessions/{sessionId} and messages subcollection), while caching rendered high-resolution PNG/JPEG blobs in client-side IndexedDB with one-click regeneration on other devices.
Why: Firestore documents have a strict 1 MB limit and bill write/read units by size. Storing compact structured prompts in Firestore keeps sync instant, reliable, and well within free-tier quotas while still letting any signed-in device reproduce the exact high-res visual for any historical step.
Alternatives Considered: Storing base64 images directly in Firestore documents would fail on 1K/2K illustrations and exhaust database quota quickly.
Decision 3 — Server-Side Express API Proxy for All Gemini Calls
Chosen Approach: Run an Express server entry point that handles /api/tutor/step, /api/tutor/reveal, /api/diagram/generate, and /api/session/title using the @google/genai Interactions API (ai.interactions.create).
Why: Keeps GEMINI_API_KEY strictly server-side, supports clean multimodal uploads and SSE streaming, and enforces structured Socratic system instructions reliably.
4. Technical Architecture & Data Strategy (Technical Reference)
Architecture & Component Diagram
Code
┌────────────────────────────────────────────────────────────────────────────┐
│                           Browser (React + Vite)                           │
│                                                                            │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │  Top Navigation Bar (3 Zones: Wordmark · 4 Nav Links · Auth Action)  │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                     │                                      │
│        ┌────────────────────────────┴─────────────────────────────┐        │
│        ▼                                                          ▼        │
│  ┌───────────────────────────────────┐  ┌───────────────────────────────┐  │
│  │  Left Stage: Pattern & Diagrams   │  │  Right Deck: Socratic Chat    │  │
│  │  • High-Res Step Illustration     │  │  • Problem & Image Preview    │  │
│  │  • Lightbox Zoom & 1K/2K Toggle   │  │  • Attempt Counter (N / 3)    │  │
│  │  • Step Diagram Filmstrip         │  │  • KaTeX Scrollable Thread    │  │
│  │  • Companion Diagram Generator    │  │  • Symbol Bar + Image Upload  │  │
│  │    ("exact pattern & others")     │  │  • Hint Nudge & 3-Try Reveal  │  │
│  └─────────────────┬─────────────────┘  └───────────────┬───────────────┘  │
│                    │                                    │                  │
│  ┌─────────────────▼────────────────────────────────────▼───────────────┐  │
│  │  Client State & Persistence Layer                                    │  │
│  │  • Firebase Auth (Google Popup) + Firestore Live Session Sync        │  │
│  │  • IndexedDB Local Cache for High-Res Generated Diagrams             │  │
│  └─────────────────┬────────────────────────────────────┬───────────────┘  │
└────────────────────┼────────────────────────────────────┼──────────────────┘
                     │ HTTPS (Firebase SDK)               │ Fetch / SSE (/api/*)
                     ▼                                    ▼
┌────────────────────────────────────┐  ┌────────────────────────────────────┐
│     Firebase Auth & Firestore      │  │   Express Server (@google/genai)   │
│  • users/{uid}/sessions/{id}       │  │  • POST /api/tutor/turn            │
│    - title, subject, status        │  │    -> gemini-4-carbon (high think) │
│    - problemText, attemptsCount    │  │  • POST /api/diagram/generate      │
│    - revealUnlocked, updatedAt     │  │    -> gemini-nano-banana-3 (1K/2K) │
│  • .../sessions/{id}/messages/{m}  │  │  • POST /api/tutor/title           │
│    - role, content, stepNumber     │  │    -> gemini-3.5-flash-lite        │
│    - diagramSpec, isReveal         │  │                                    │
│  • Hardened owner-only rules       │  │  All calls use ai.interactions     │
└────────────────────────────────────┘  └────────────────────────────────────┘
Data Model & State
Session Document (users/{uid}/sessions/{sessionId}):
ownerUid, title, subject (calculus | physics | chemistry), problemText, hasUploadedImage, currentStep, attemptsCount, revealUnlocked, status (active | solved), createdAt, updatedAt.
Message / Step Document (users/{uid}/sessions/{sessionId}/messages/{messageId}):
role (student | tutor), content (Markdown + LaTeX), stepNumber, kind (problem | attempt | hint | nudge | reveal | checkpoint), reasoningSummary (optional non-spoiling thought outline), diagrams (compact array of up to 4 diagram metadata entries: id, label, diagramType, prompt, caption), createdAt.
Local Diagram Cache (IndexedDB):
Stores { cacheKey: "${sessionId}:${diagramId}", dataUrl, resolution, createdAt } so generated high-resolution illustrations load instantly on refresh without bloating Firestore.
Security Rules:
Strict owner-only Firestore rules (request.auth.uid == uid) enforcing allowed field sets, string length limits, valid enum values (calculus, physics, chemistry), and bounded subcollection queries (limit).
Interactive Component & State Mapping
Problem Input & Upload Panel: Validates non-empty problem text or uploaded image (PNG/JPEG/WebP, compressed client-side for fast multimodal upload). Creates a session, invokes /api/tutor/turn with mode: "start", and automatically triggers /api/diagram/generate for Step 1's exact pattern diagram.
Socratic Chat Composer: Appends the student's attempt (text and/or photo of scratch work), increments attemptsCount on substantive tries (unlocking revealUnlocked once attemptsCount >= 3), sends full conversation history to /api/tutor/turn, and updates the active step & diagram stage upon response.
Smaller Hint & 3-Try Solution Reveal:
Clicking "Need a Smaller Hint" calls /api/tutor/turn with mode: "nudge" to break the current step into a gentler sub-question without incrementing past the step.
Clicking "Reveal Final Solution" (enabled only when attemptsCount >= 3) calls /api/tutor/turn with mode: "reveal" to produce the complete worked derivation and final summary diagram, marking the session solved.
Visual Pattern Stage & Companion Diagrams:
Switching thumbnails in the Step Filmstrip updates activeDiagramId immediately.
Clicking any companion preset (Graph / Plot, Force / Vector Diagram, Molecular / Reaction, Zoom-In Step) or submitting a custom visual request calls /api/diagram/generate with full problem context, appends the new diagram metadata to the current step, caches the resulting high-res image, and focuses it on stage.
Clicking Regenerate on a synced diagram from another device re-runs /api/diagram/generate with the stored prompt.
History Library & Auth Flow:
Clicking Sign In invokes Firebase Google signInWithPopup. On auth change, an onSnapshot listener (bounded with limit(30) and ordered by updatedAt) syncs the user's sessions. Guest users can work immediately in local state and have their active session seamlessly saved when they sign in.
