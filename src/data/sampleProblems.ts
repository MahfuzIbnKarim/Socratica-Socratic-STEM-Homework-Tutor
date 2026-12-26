import type { SampleProblem } from '../types';

export const SAMPLE_PROBLEMS: SampleProblem[] = [
  {
    id: 'calc-area-between-curves',
    subject: 'calculus',
    title: 'Area Enclosed Between a Parabola and a Line',
    topic: 'Definite Integrals & Geometry',
    previewFormula: 'y = 4 - x^2,\\; y = x + 2',
    problemText:
      'Find the exact area of the finite region bounded by the parabola y = 4 - x^2 and the straight line y = x + 2. Sketch the intersection pattern and set up the definite integral before evaluating.',
  },
  {
    id: 'calc-optimization-cylinder',
    subject: 'calculus',
    title: 'Minimum Surface Area of an Open-Top Cylinder',
    topic: 'Optimization & First Derivative Test',
    previewFormula: 'V = \\pi r^2 h = 1000\\,\\text{cm}^3',
    problemText:
      'A metal workshop wants to build an open-top cylindrical container with a fixed volume of 1000 cm^3. What radius r and height h minimize the total surface area of sheet metal required?',
  },
  {
    id: 'phys-inclined-plane-friction',
    subject: 'physics',
    title: 'Block Sliding Down a Rough Inclined Plane',
    topic: 'Newton’s Second Law & Friction',
    previewFormula: 'm = 5.0\\,\\text{kg},\\; \\theta = 30^\\circ,\\; \\mu_k = 0.25',
    problemText:
      'A 5.0 kg wooden block is released from rest on a rough ramp inclined at 30 degrees above the horizontal. If the coefficient of kinetic friction between the block and ramp is μ_k = 0.25, find the block’s acceleration down the incline (take g = 9.8 m/s^2).',
  },
  {
    id: 'phys-projectile-cliff',
    subject: 'physics',
    title: 'Projectile Launched at an Angle from a Cliff',
    topic: '2D Kinematics & Trajectories',
    previewFormula: 'v_0 = 20\\,\\text{m/s},\\; \\theta = 37^\\circ,\\; h = 25\\,\\text{m}',
    problemText:
      'A stone is launched from the top of a 25 m tall cliff at an initial speed of 20 m/s and an angle of 37 degrees above the horizontal. Determine the maximum height above the ground and the horizontal range where it lands.',
  },
  {
    id: 'chem-sn2-inversion',
    subject: 'chemistry',
    title: 'SN2 Reaction Mechanism and Stereochemical Inversion',
    topic: 'Organic Reaction Mechanisms',
    previewFormula: '(R)\\text{-2-bromobutane} + \\text{OH}^- \\rightarrow ?',
    problemText:
      'Predict the major product, draw the exact curved-arrow mechanism and trigonal bipyramidal transition state, and identify the stereochemistry when (R)-2-bromobutane reacts with sodium hydroxide (NaOH) in acetone.',
  },
  {
    id: 'chem-buffer-henderson',
    subject: 'chemistry',
    title: 'Acetic Acid / Acetate Buffer pH Shift',
    topic: 'Acid-Base Equilibrium',
    previewFormula: 'K_a = 1.8 \\times 10^{-5},\\; \\text{pH} = \\text{p}K_a + \\log\\frac{[A^-]}{[HA]}',
    problemText:
      'A 1.0 L buffer solution contains 0.40 M acetic acid (CH3COOH, Ka = 1.8 × 10^-5) and 0.30 M sodium acetate (CH3COONa). Calculate the initial pH of the buffer, then find the new pH after adding 0.05 mol of solid NaOH (assume no volume change).',
  },
];

export const STEM_SYMBOLS: Record<string, { label: string; insert: string }[]> = {
  calculus: [
    { label: '∫', insert: '\\int ' },
    { label: 'd/dx', insert: '\\frac{d}{dx}' },
    { label: '∂', insert: '\\partial ' },
    { label: '∑', insert: '\\sum_{i=1}^{n} ' },
    { label: 'lim', insert: '\\lim_{x \\to 0} ' },
    { label: '√', insert: '\\sqrt{}' },
    { label: 'π', insert: '\\pi' },
    { label: '∞', insert: '\\infty' },
    { label: 'x²', insert: '^2' },
  ],
  physics: [
    { label: 'θ', insert: '\\theta' },
    { label: 'μ', insert: '\\mu_k' },
    { label: 'Δ', insert: '\\Delta ' },
    { label: 'ω', insert: '\\omega' },
    { label: '→', insert: '\\vec{F}' },
    { label: '°', insert: '^\\circ' },
    { label: '√', insert: '\\sqrt{}' },
    { label: '×10ⁿ', insert: '\\times 10^{}' },
    { label: 'm/s²', insert: '\\text{ m/s}^2' },
  ],
  chemistry: [
    { label: '⇌', insert: '\\rightleftharpoons ' },
    { label: '→', insert: '\\rightarrow ' },
    { label: 'ΔH', insert: '\\Delta H' },
    { label: 'δ⁺', insert: '\\delta^+' },
    { label: 'δ⁻', insert: '\\delta^-' },
    { label: 'H₂O', insert: '\\text{H}_2\\text{O}' },
    { label: 'pKa', insert: '\\text{p}K_a' },
    { label: '×10⁻⁵', insert: '\\times 10^{-5}' },
    { label: '[A⁻]', insert: '[\\text{A}^-]' },
  ],
};

export const COMPANION_PRESETS: Record<
  'calculus' | 'physics' | 'chemistry',
  { label: string; diagramType: string; promptPrefix: string }[]
> = {
  calculus: [
    {
      label: 'Function & Tangent Plot',
      diagramType: 'Function Plot',
      promptPrefix: 'Draw a high-precision coordinate plot of the function(s), key intersection points, and tangent/slope behavior for this problem:',
    },
    {
      label: 'Area / Riemann Visual',
      diagramType: 'Integral Pattern',
      promptPrefix: 'Draw the exact shaded area / geometric slicing pattern with labeled bounds and differential strip dx or dy for this problem:',
    },
    {
      label: 'Derivative Sign Chart',
      diagramType: 'Sign & Curvature Chart',
      promptPrefix: 'Draw a clean number-line sign chart for the first and second derivatives showing critical points, increasing/decreasing intervals, and concavity for:',
    },
  ],
  physics: [
    {
      label: 'Free-Body Force Diagram',
      diagramType: 'Free-Body Diagram',
      promptPrefix: 'Draw a crisp, isolated free-body diagram showing all force vectors (gravity, normal, friction, tension) with decomposed x/y axes and angles for:',
    },
    {
      label: 'Motion & Trajectory Plot',
      diagramType: 'Kinematics Pattern',
      promptPrefix: 'Draw the exact spatial trajectory or motion graphs (position, velocity, acceleration vectors) with labeled initial conditions for:',
    },
    {
      label: 'Energy / System Diagram',
      diagramType: 'Energy Bar & State Visual',
      promptPrefix: 'Draw a before-and-after energy conservation or system state diagram comparing kinetic, potential, and work terms for:',
    },
  ],
  chemistry: [
    {
      label: 'Molecular / Lewis Structure',
      diagramType: 'Molecular Structure',
      promptPrefix: 'Draw the exact 2D/3D wedge-dash molecular geometry, lone pairs, formal charges, and partial dipoles for the species in:',
    },
    {
      label: 'Curved-Arrow Mechanism',
      diagramType: 'Reaction Mechanism',
      promptPrefix: 'Draw the step-by-step curved electron-pushing arrow mechanism and transition state geometry for:',
    },
    {
      label: 'Reaction Energy Profile',
      diagramType: 'Energy Diagram',
      promptPrefix: 'Draw the reaction coordinate vs. free energy diagram showing reactants, activation barrier Ea, transition state(s), and products for:',
    },
  ],
};
