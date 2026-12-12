/**
 * Extracts the Control Number value from a row object across known variations.
 */
export function getRowControl(row: any, headersList?: string[]): string {
  if (!row) return '';
  const knownKeys = ['CONTROL #', 'CONTROL NUMBER', 'CONTROL', 'CONTROLNUMBER', 'SAMPLE ID', 'CUC', 'control_number'];
  for (const k of knownKeys) {
    if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
      return String(row[k]).trim();
    }
  }
  if (headersList) {
    for (const h of headersList) {
      const up = h.toUpperCase().trim();
      if (up.includes('CONTROL') || up === 'SAMPLE ID' || up === 'CUC') {
        if (row[h] !== undefined && row[h] !== null && String(row[h]).trim() !== '') {
          return String(row[h]).trim();
        }
      }
    }
  }
  for (const key of Object.keys(row)) {
    const up = key.toUpperCase().trim();
    if (up.includes('CONTROL') || up === 'SAMPLE ID' || up === 'CUC') {
      if (row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== '') {
        return String(row[key]).trim();
      }
    }
  }
  return '';
}

/**
 * Natural comparison of control numbers (e.g. E26-1222 < E26-1235, 26-9 < 26-10, RM-26-01 < RM-26-02).
 */
export function compareControlNumbers(aStr: string, bStr: string): number {
  if (!aStr && !bStr) return 0;
  if (!aStr) return 1;
  if (!bStr) return -1;

  const regex = /^([a-zA-Z\s_-]*?)(\d{2,4})?[-_/\s]?(\d+)$/;
  const matchA = aStr.trim().match(regex);
  const matchB = bStr.trim().match(regex);

  if (matchA && matchB) {
    const prefixA = (matchA[1] || '').toUpperCase().trim();
    const prefixB = (matchB[1] || '').toUpperCase().trim();
    if (prefixA !== prefixB) {
      return prefixA.localeCompare(prefixB);
    }

    const yearA = matchA[2] ? parseInt(matchA[2], 10) : 0;
    const yearB = matchB[2] ? parseInt(matchB[2], 10) : 0;
    if (yearA !== yearB) {
      return yearA - yearB;
    }

    const seqA = parseInt(matchA[3], 10);
    const seqB = parseInt(matchB[3], 10);
    if (seqA !== seqB) {
      return seqA - seqB;
    }
  }

  return aStr.localeCompare(bStr, undefined, { numeric: true, sensitivity: 'base' });
}

