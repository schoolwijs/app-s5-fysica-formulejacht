// Getallen in Belgische notatie: een decimale komma en machten van tien als a × 10ⁿ.

const SUP: Record<string, string> = {
  '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
};

export const sup = (n: number | string): string => String(n).replace(/./g, (c) => SUP[c] ?? c);

/** Een uitkomst: drie beduidende cijfers (zoals de mockup). */
export function fmt(x: number, sig = 3): string {
  if (!Number.isFinite(x)) return '?';
  if (x === 0) return '0';
  const ax = Math.abs(x);
  if (ax >= 1000 || ax < 0.01) {
    let exp = Math.floor(Math.log10(ax));
    let mant = (x / 10 ** exp).toFixed(sig - 1);
    if (Math.abs(Number(mant)) >= 10) {
      exp += 1;
      mant = (x / 10 ** exp).toFixed(sig - 1);
    }
    return `${mant.replace('.', ',')} × 10${sup(exp)}`;
  }
  const digits = sig - 1 - Math.floor(Math.log10(ax));
  return x.toFixed(Math.max(0, digits)).replace('.', ',');
}

/** Een gegeven, exact zoals getrokken; astronomische waarden als a × 10ⁿ. */
export function fmtGiven(x: number): string {
  const ax = Math.abs(x);
  if (ax >= 1e5 || (ax > 0 && ax < 1e-3)) {
    const [mant, exp] = x.toExponential(11).split('e');
    return `${String(Number(mant)).replace('.', ',')} × 10${sup(Number(exp))}`;
  }
  return String(Number(x.toPrecision(12))).replace('.', ',');
}
