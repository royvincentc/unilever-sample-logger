/**
 * One official workbook per sample year. Earlier ones are never replaced, so past
 * records stay readable and editable in the file they were logged in.
 * To start a new year, add its workbook here and share it with the service account.
 */
export const OFFICIAL_WORKBOOKS: Record<number, string> = {
  2026: '1yfoeCEFrL6AYftrmjcuAqsWU6Pu2bZ_mahaUvs9TzbI',
  2027: '10XgC3AIIoxjxwnidqPxY-HktEfc0jbUTpV_TVFqjITQ',
};

export function isOfficialWorkbook(spreadsheetId: string): boolean {
  return Object.values(OFFICIAL_WORKBOOKS).includes(spreadsheetId);
}

/**
 * The workbook that holds a tab (e.g. "SWAB 2027") or a year. Tabs without a year,
 * such as MIC, use the current Manila year. Practice and custom IDs pass through.
 */
export function workbookFor(spreadsheetId: string, tabOrYear: string | number, now = new Date()): string {
  if (!isOfficialWorkbook(spreadsheetId)) return spreadsheetId;
  const year = Number(String(tabOrYear).match(/20\d{2}/)?.[0])
    || new Date(now.getTime() + 8 * 3600000).getUTCFullYear();
  const known = Object.keys(OFFICIAL_WORKBOOKS).map(Number).sort((a, b) => b - a);
  return OFFICIAL_WORKBOOKS[known.find(start => start <= year) ?? known[known.length - 1]];
}
