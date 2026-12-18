import { LatexSyntax } from '@cortex-js/compute-engine/latex-syntax';

export type Variables = { x: number; t: number };
export type NumericFunction = (variables: Variables) => number;

type Node = number | string | Node[];
type RawNode = number | string | RawNode[] | { num?: string; fn?: RawNode; str?: string };

const syntax = new LatexSyntax();
const allowedSymbols = new Set(['x', 't', 'Pi', 'ExponentialE']);
const functionNames: Record<string, string> = {
  Sin: 'sin',
  Cos: 'cos',
  Tan: 'tan',
  Sqrt: 'sqrt',
  Abs: 'abs',
  Ln: 'ln',
  Log: 'log',
};
const supportedSyntax = 'Use x, t, numbers, + − × ÷ ^, parentheses, pi, e, and sin, cos, tan, sqrt, abs, exp, log, or ln.';

export class EquationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EquationError';
  }
}

export function compileExpression(source: string): NumericFunction {
  const trimmed = source.trim();
  if (!trimmed) throw new EquationError('Enter an expression in x and optional t.');

  const raw = syntax.parse(trimmed, { strict: false }) as RawNode | null;
  if (raw === null) throw new EquationError(`Check the equation syntax. ${supportedSyntax}`);
  if (containsError(raw)) throw new EquationError(readParseError(raw));

  const node = normalize(raw);
  validateNode(node);
  return compileNode(node);
}

function containsError(node: RawNode): boolean {
  if (typeof node !== 'object' || node === null) return false;
  if (Array.isArray(node)) {
    return node.some((child) => containsError(child as RawNode));
  }
  if (typeof node.fn !== 'undefined') return true;
  return false;
}

function normalize(node: RawNode): Node {
  if (typeof node === 'number') {
    if (!Number.isFinite(node)) throw new EquationError('Use finite numbers only.');
    return node;
  }

  if (typeof node === 'string') {
    if (node === 'e') return 'ExponentialE';
    if (node === 'Pi' || node === 'x' || node === 't') return node;
    return node;
  }

  if (!Array.isArray(node)) {
    if (typeof node === 'object' && node !== null && typeof node.num === 'string') {
      const value = Number(node.num);
      if (!Number.isFinite(value)) throw new EquationError('Use finite numbers only.');
      return value;
    }
    throw new EquationError(`Could not read that expression. ${supportedSyntax}`);
  }
  if (node.length === 0) throw new EquationError(`Could not read that expression. ${supportedSyntax}`);

  const [head, ...args] = node;
  if (typeof head !== 'string') throw new EquationError(`Could not read that expression. ${supportedSyntax}`);
  const parts = args.map((arg) => normalize(arg as RawNode));

  if (head === 'Subtract') {
    if (parts.length !== 2) throw new EquationError('A subtraction needs two values.');
    return ['Add', parts[0], ['Negate', parts[1]]];
  }

  if (head === 'Delimiter') {
    if (parts.length !== 1) throw new EquationError('Could not read that expression. Check your parentheses.');
    return parts[0];
  }

  if (head === 'InvisibleOperator' || head === 'Multiply') {
    if (parts.length < 2) throw new EquationError('Multiplication needs two values.');
    return ['Multiply', ...parts];
  }

  if (head === 'Exp') {
    if (parts.length !== 1) throw new EquationError('“exp” takes one value.');
    return ['Power', 'ExponentialE', parts[0]];
  }

  if (head === 'Sequence') throw new EquationError(`Check the equation syntax. ${supportedSyntax}`);
  return [head, ...parts];
}

function validateNode(node: Node): void {
  if (typeof node === 'number') {
    if (!Number.isFinite(node)) throw new EquationError('Use finite numbers only.');
    return;
  }

  if (typeof node === 'string') {
    if (allowedSymbols.has(node)) return;
    throw new EquationError(unsupportedName(node));
  }

  if (!Array.isArray(node) || node.length === 0) {
    throw new EquationError(`Could not read that expression. ${supportedSyntax}`);
  }

  const [head, ...args] = node;
  if (typeof head !== 'string') {
    throw new EquationError(`Could not read that expression. ${supportedSyntax}`);
  }

  if (head === 'Rational') {
    if (args.length !== 2 || !isFiniteNumber(args[0]) || !isFiniteNumber(args[1])) {
      throw new EquationError('Use finite numbers only.');
    }
    if (args[1] === 0) throw new EquationError('Cannot divide by zero.');
    return;
  }

  if (head === 'Add' || head === 'Multiply') {
    if (args.length < 2) throw new EquationError(`“${head.toLowerCase()}” needs at least two values.`);
    args.forEach(validateNode);
    return;
  }

  if (head === 'Negate') {
    if (args.length !== 1) throw new EquationError('A minus sign needs one value.');
    validateNode(args[0]);
    return;
  }

  if (head === 'Divide' || head === 'Power') {
    if (args.length !== 2) throw new EquationError(`“${head === 'Divide' ? '/' : '^'}” needs two values.`);
    args.forEach(validateNode);
    return;
  }

  if (head in functionNames) {
    if (args.length !== 1) throw new EquationError(`“${functionNames[head]}” takes one value.`);
    validateNode(args[0]);
    return;
  }

  if (head === 'Complex') {
    throw new EquationError('Complex results are not supported in this real-valued preview.');
  }
  if (head === 'Min' || head === 'Max') {
    throw new EquationError(`Unsupported functions “${head.toLowerCase()}”. ${supportedSyntax}`);
  }
  throw new EquationError(unsupportedName(head));
}

function compileNode(node: Node): NumericFunction {
  if (typeof node === 'number') return () => node;
  if (typeof node === 'string') {
    if (node === 'x') return (variables) => variables.x;
    if (node === 't') return (variables) => variables.t;
    if (node === 'Pi') return () => Math.PI;
    return () => Math.E;
  }

  const [head, ...args] = node as [string, ...Node[]];
  if (head === 'Rational') {
    const numerator = args[0] as number;
    const denominator = args[1] as number;
    return () => numerator / denominator;
  }

  if (head === 'Add') {
    const parts = args.map(compileNode);
    return (variables) => parts.reduce((sum, part) => sum + part(variables), 0);
  }

  if (head === 'Multiply') {
    const parts = args.map(compileNode);
    return (variables) => parts.reduce((product, part) => product * part(variables), 1);
  }

  if (head === 'Negate') {
    const part = compileNode(args[0]);
    return (variables) => -part(variables);
  }

  if (head === 'Divide') {
    const numerator = compileNode(args[0]);
    const denominator = compileNode(args[1]);
    return (variables) => numerator(variables) / denominator(variables);
  }

  if (head === 'Power') {
    const base = compileNode(args[0]);
    const exponent = compileNode(args[1]);
    return (variables) => base(variables) ** exponent(variables);
  }

  const part = compileNode(args[0]);
  switch (head) {
    case 'Sin':
      return (variables) => Math.sin(part(variables));
    case 'Cos':
      return (variables) => Math.cos(part(variables));
    case 'Tan':
      return (variables) => Math.tan(part(variables));
    case 'Sqrt':
      return (variables) => Math.sqrt(part(variables));
    case 'Abs':
      return (variables) => Math.abs(part(variables));
    case 'Ln':
      return (variables) => Math.log(part(variables));
    case 'Log':
      return (variables) => Math.log10(part(variables));
    default:
      throw new EquationError(`Unsupported function “${head}”. ${supportedSyntax}`);
  }
}

function readParseError(node: RawNode): string {
  const strings = collectStrings(node)
    .map(unquote)
    .filter(Boolean);
  const code = strings.find((value) => value.startsWith('unexpected-'));
  const token = strings.find((value) => /^[()+\-*/&,]$/.test(value));

  if (code === 'unexpected-delimiter') return 'Unmatched parenthesis in the expression.';
  if (code === 'unexpected-operator') return 'An operator is missing a number or variable.';
  if (code === 'unexpected-token') {
    return token ? `Unexpected “${token}” in the expression.` : 'Unexpected character in the expression.';
  }
  return `Check the equation syntax. ${supportedSyntax}`;
}

function collectStrings(node: RawNode | undefined, output: string[] = []): string[] {
  if (typeof node === 'string') output.push(node);
  else if (Array.isArray(node)) node.forEach((child) => collectStrings(child as RawNode, output));
  else if (node && typeof node === 'object') {
    if (typeof node.str === 'string') output.push(node.str);
    if (typeof node.fn !== 'undefined') collectStrings(node.fn, output);
  }
  return output;
}

function unquote(value: string): string {
  return value.replace(/^['"]|['"]$/g, '');
}

function unsupportedName(name: string): string {
  return `Unsupported name “${name}”. ${supportedSyntax}`;
}

function isFiniteNumber(value: Node | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
