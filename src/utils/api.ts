import { getSettings } from './auth';
import type { Shift, ShiftRows } from './shiftSummary';
import type { SampleType } from '../types';

/** Fetch every summary tab directly; an incomplete read must never become a report. */
export async function fetchShiftSummaryRows(date: string, shift: Shift, now = new Date()): Promise<ShiftRows> {
  const { spreadsheetId } = getSettings();
  if (!spreadsheetId) throw new Error('Spreadsheet ID not configured in settings.');
  const { getShiftWindow } = await import('./shiftSummary');
  const { start, end } = getShiftWindow(date, shift);
  const overtimeEnd = Math.min(now.getTime(), start.getTime() + 24 * 3600000 - 1);
  const taipeiYear = (time: number) => new Date(time + 8 * 3600000).getUTCFullYear();
  const years = [...new Set([taipeiYear(start.getTime()), taipeiYear(Math.max(end.getTime() - 1, overtimeEnd))])];
  const types = ['ENVI', 'WATER', 'RawMats'] as const;
  const tabs = await Promise.all(types.flatMap(type => years.map(async year => {
    // The mapper uses local getFullYear, so pass a local date with the Taipei year.
    const tab = getSheetTabName(type, undefined, new Date(year, 0, 1));
    const params = new URLSearchParams({ sheetId: spreadsheetId, tab });
    try {
      const response = await fetch(`/api/sheet-data?${params}`, { method: 'GET', cache: 'no-store' });
      if (!response.ok) throw new Error();
      const rows: unknown = await response.json();
      if (!Array.isArray(rows) || rows.some(row => row === null || typeof row !== 'object' || Array.isArray(row))) {
        throw new Error();
      }
      return { type, rows: rows as Record<string, unknown>[] };
    } catch {
      throw new Error(`Could not read valid shift summary rows from tab "${tab}".`);
    }
  })));
  const result: ShiftRows = {};
  for (const { type, rows } of tabs) {
    result[type] = (result[type] ?? []).concat(rows);
  }
  return result;
}

/** Send in order without retries, keeping partial delivery visible to the caller. */
export async function sendShiftSummaryToTelegram(text: string): Promise<void> {
  if (!text.trim()) throw new Error('Shift summary text cannot be blank.');
  const { splitTelegramText } = await import('./shiftSummary');
  let sent = 0;
  for (const chunk of splitTelegramText(text)) {
    try {
      const response = await fetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: chunk }),
      });
      if (!response.ok || (await response.json())?.success !== true) throw new Error();
      sent++;
    } catch {
      throw new Error(
        `Telegram shift summary failed: ${sent} messages already sent. ` +
        'The failed message may also have been delivered if its acknowledgment was lost. ' +
        'Check Telegram before retrying the report.'
      );
    }
  }
}

/** Fresh numbering lookup from the selected Google Sheet, bypassing the data mirror. */
export async function fetchSheetControlNumbers(sheetTab: string): Promise<string[]> {
  const { spreadsheetId } = getSettings();
  if (!spreadsheetId) throw new Error('Spreadsheet ID not configured in settings.');
  const params = new URLSearchParams({ sheetId: spreadsheetId, tab: sheetTab, controlNumbersOnly: 'true' });
  const response = await fetch(`/api/sheet-data?${params}`, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error('Could not verify the latest control number in Google Sheets. Please retry.');
  }
  const data = await response.json();
  if (!Array.isArray(data.controlNumbers) || data.controlNumbers.some((value: unknown) => typeof value !== 'string')) {
    throw new Error('Invalid control number response from Google Sheets. Please retry.');
  }
  return data.controlNumbers;
}

interface WebhookResponse {
  success: boolean;
  controlNumber?: string;
  error?: string;
}

/**
 * Send sample data to Vercel Serverless Function (replaces n8n).
 */
export async function sendToWebhook(
  endpoint: 'envi' | 'water' | 'rawmats' | 'air',
  data: Record<string, unknown>
): Promise<WebhookResponse> {
  const settings = getSettings();
  const spreadsheetId = data.sampleLogger === true && typeof data.spreadsheetId === 'string'
    ? data.spreadsheetId : settings.spreadsheetId;

  try {
    const response = await fetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...data,
        spreadsheetId,
        ...(data.sampleLogger === true && {
          sheetOverrides: settings.sheetPayloadOverrides?.[spreadsheetId]?.[data.sampleType as SampleType] ?? [],
        }),
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(errText || `HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();

    return {
      success: result.success,
      controlNumber: result.controlNumber || 'N/A',
      error: result.error || result.message
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Updates an existing row in the live Google Sheet.
 * This directly calls the /api/submit endpoint with isUpdate = true.
 */
export async function updateSheetRow(
  sheetTab: string,
  controlNumber: string,
  updates: Record<string, unknown>
): Promise<WebhookResponse> {
  const settings = getSettings();
  if (!settings.spreadsheetId) {
    return { success: false, error: 'Spreadsheet ID not configured in settings.' };
  }

  try {
    const response = await fetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...updates,
        spreadsheetId: settings.spreadsheetId,
        sheetTab,
        controlNumber,
        isUpdate: true,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(errText || `HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    return {
      success: result.success,
      controlNumber: result.controlNumber || controlNumber,
      error: result.error || result.message
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Single sheet fetch that returns BOTH:
 *   - incompleteControlNumber
 *   - highestControlNumber
 */
export async function analyseSheetForSubmission(
  sampleType: 'WATER' | 'RawMats' | 'AIR',
  sheetTab: string
): Promise<{ incompleteControlNumber: string | null; highestControlNumber: string | null }> {
  const empty = { incompleteControlNumber: null, highestControlNumber: null };
  const settings = getSettings();

  try {
    const response = await fetch(`/api/sheet-data?sheetId=${settings.spreadsheetId}&tab=${encodeURIComponent(sheetTab)}`);
    if (!response.ok) return empty;

    const dataRows = await response.json();
    if (!Array.isArray(dataRows) || dataRows.length === 0) return empty;

    const getControl = (row: any): string => {
      const raw = String(row['CONTROL #'] || '').trim();
      return sampleType === 'RawMats' ? raw.replace(/^RM-?/i, '') : raw;
    };

    const isEmpty = (v: any): boolean => {
      const s = String(v ?? '').trim();
      return s === '' || s === '-' || s.toLowerCase() === 'undefined' || s.toLowerCase() === 'null';
    };

    const incompleteList: string[] = [];
    let lastNum = 0;
    let foundYear = '';

    for (const row of dataRows) {
      const ctrl = getControl(row);
      if (!ctrl) continue;

      const match = ctrl.match(/(?:[EW]?\d{2}-)?(\d{2})-(\d+)/i) || ctrl.match(/^(\d{2})-(\d+)$/);
      if (match) {
        foundYear = match[1];
        const num = parseInt(match[2], 10);
        if (num > lastNum) lastNum = num;
      }

      if (sampleType === 'WATER') {
        if (isEmpty(row['WATER SOURCE'])) incompleteList.push(ctrl);
      } else {
        if (isEmpty(row['TYPE']) || isEmpty(row['SAMPLE'])) incompleteList.push(ctrl);
      }
    }

    incompleteList.sort((a, b) =>
      parseInt(b.split('-').pop() || '0', 10) - parseInt(a.split('-').pop() || '0', 10)
    );

    const highestControlNumber = lastNum > 0
      ? `${foundYear || new Date().getFullYear().toString().slice(-2)}-${String(lastNum).padStart(3, '0')}`
      : null;

    return {
      incompleteControlNumber: incompleteList[0] ?? null,
      highestControlNumber,
    };
  } catch (e) {
    console.warn('analyseSheetForSubmission failed:', e);
    return empty;
  }
}

/**
 * Kept for UI compatibility in Settings, but webhooks are deprecated.
 */
export async function testWebhookConnection(url: string): Promise<boolean> {
  return true;
}

import { getHistory, updateHistory } from './db';

/**
 * Fetch live data from Google Sheets to sync "RELEASED" statuses back to local DB.
 * Returns an array of updated entry IDs.
 */
import { getSheetTabName, getSheetYears } from './sheetMapping';

export async function fetchActiveIncubationsFromSheet(): Promise<any[]> {
  const settings = getSettings();
  if (!settings.spreadsheetId) return [];

  const types: SampleType[] = ['ENVI', 'WATER', 'RawMats', 'AIR'];
  const activeIncubations: any[] = [];

  // Include last year: samples from late December are still incubating in January.
  const years = getSheetYears().slice(0, 2);
  for (const { sampleType, tabName } of types.flatMap(sampleType => years.map(year =>
    ({ sampleType, tabName: getSheetTabName(sampleType, undefined, new Date(year, 0, 1)) })))) {
    try {
      // Point directly to Supabase to make Incubations and Calendar lightning fast!
      const dataRows = await fetchLiveSheetData(tabName);
      if (!Array.isArray(dataRows) || dataRows.length === 0) continue;

      for (const row of dataRows) {
        // Find the DATE ANALYZED column dynamically
        const dateAnalyzedKey = Object.keys(row).find(k => k.toUpperCase().includes('DATE ANALYZED') || k.toUpperCase() === 'DATE & TIME ANALYZED');
        const dateAnalyzed = dateAnalyzedKey ? String(row[dateAnalyzedKey] || '').trim() : '';
        const status = String(row['STATUS'] || '').trim().toUpperCase();

        if (dateAnalyzed && dateAnalyzed !== '-' && status !== 'RELEASED' && status !== 'COMPLETED') {
          const rawType = sampleType === 'RawMats' ? String(row['TYPE'] || '').toUpperCase() : undefined;
          
          const mixBatch = row['MIXING BATCH #'] || row['BATCH #'] || row['BATCH NO'] || '';
          const batchNumber = mixBatch || row['CONTROL #'] || '';

          let size = String(row['UNIT'] || '').trim();
          if (!size) {
            size = String(row['PACK SIZE'] || row['SIZE'] || row['VOLUME'] || '').trim();
          }

          activeIncubations.push({
            id: String(row['_rowIndex'] || Math.random().toString()),
            sampleType: sampleType,
            controlNumber: row['CONTROL #'] || '',
            sampleName: row['SAMPLE'] || row['SAMPLE DESCRIPTION'] || row['SAMPLE NAME'] || row['WATER SOURCE'] || row['SAMPLING POINT'] || '',
            dateAnalyzed: dateAnalyzed,
            rawMatsType: rawType,
            submittedBy: String(row['ANALYST'] || row['ANALYZED BY'] || row['SWABBED BY'] || ''),
            batchNumber: batchNumber,
            apc: row['(C) Aerobic Plate Count'] || row['(A) Aerobic Plate Count'] || '', 
            my: row['(C) Yeast and Molds'] || row['(A) Yeast and Molds'] || '',     
            indicativeRemarks: row['REMARKS '] || row['REMARKS'] || row['INDICATIVE RESULT'] || '',
            time: row['TIME'] || '',
            size: size,
          });
        }
      }
    } catch (e) {
      console.warn(`Failed to fetch incubations for ${tabName}:`, e);
    }
  }
  return activeIncubations;
}

export async function fetchHistoryFromSheet(): Promise<string[]> {
  const settings = getSettings();
  if (!settings.spreadsheetId) return [];

  try {
    // 1. Get local history that needs syncing (ongoing, OR missing sheetAnalyst)
    const localHistory = await getHistory();
    const needsSync = localHistory.filter(e => 
      (e.status !== 'RELEASED' && e.status !== 'COMPLETED') || !e.sheetAnalyst
    );
    if (needsSync.length === 0) return [];

    const updatedIds: string[] = [];
    const tabGroups = new Map<string, typeof needsSync>();
    
    for (const item of needsSync) {
      const date = item.dateSampled ? new Date(item.dateSampled) : new Date();
      const yearStr = date.getFullYear().toString();
      
      let tabName = '';
      if (item.sampleType === 'ENVI') tabName = `SWAB ${yearStr}`;
      if (item.sampleType === 'WATER') tabName = `WATER ${yearStr}`;
      if (item.sampleType === 'RawMats') tabName = `RM,FG,SFG ${yearStr}`;
      if (item.sampleType === 'AIR') tabName = `AIR/PERSONNEL ${yearStr}`;
      
      if (!tabGroups.has(tabName)) tabGroups.set(tabName, []);
      tabGroups.get(tabName)!.push(item);
    }

    // 2. Fetch live sheet data for each tab
    for (const [tabName, itemsInTab] of tabGroups.entries()) {
      try {
        const dataRows = await fetchLiveSheetData(tabName);
        
        for (const local of itemsInTab) {
          // Find row matching control number
          const matchRow = dataRows.find(r => {
            const rowCtrl = String(r['CONTROL #'] || '').trim();
            const locCtrl = local.controlNumber;
            
            // Strip any leading alphabetical characters and hyphens (e.g. W, E, RM, RM-) to strictly compare the digits
            const cleanRow = rowCtrl.replace(/^[A-Z-]+/i, '');
            const cleanLoc = locCtrl.replace(/^[A-Z-]+/i, '');
            
            return cleanRow === cleanLoc;
          });

          if (matchRow) {
            const dateReleased = String(matchRow['DATE RELEASED'] || matchRow['DATE & TIME RELEASED'] || '').trim();
            const statusCol = String(matchRow['STATUS'] || '').trim().toUpperCase();
            const analystCol = String(matchRow['ANALYST'] || matchRow['ANALYZED BY'] || matchRow['ANALYSTS'] || '').trim();

            const isReleased = (dateReleased !== '' && dateReleased !== '-') || 
                               statusCol === 'COMPLETED' || 
                               statusCol === 'RELEASED';

            let changed = false;
            let updatedData = { ...local };

            if (isReleased && local.status !== 'RELEASED' && local.status !== 'COMPLETED') {
              updatedData.status = 'RELEASED';
              changed = true;
            }

            if (analystCol && analystCol !== '-' && local.sheetAnalyst !== analystCol) {
              updatedData.sheetAnalyst = analystCol;
              changed = true;
            }

            if (changed) {
              await updateHistory(updatedData);
              updatedIds.push(local.id);
            }
          }
        }
      } catch (e) {
        console.warn(`Failed to sync tab ${tabName}:`, e);
      }
    }
    return updatedIds;
  } catch (error) {
    console.error('History sync failed:', error);
    return [];
  }
}

const liveDataCache = new Map<string, { promise: Promise<any[]>, timestamp: number }>();
const CACHE_TTL = 15000; // 15 seconds

/**
 * Fetch live data from Google Sheets via Vercel Function.
 */
export async function fetchLiveSheetData(sheetTab: string, forceRefresh = false): Promise<any[]> {
  const now = Date.now();
  
  if (!forceRefresh) {
    const cached = liveDataCache.get(sheetTab);
    if (cached && (now - cached.timestamp < CACHE_TTL)) {
      return cached.promise;
    }
  }

  const promise = (async () => {
    try {
      const response = await fetch(`/api/supabase-data?tab=${encodeURIComponent(sheetTab)}`);
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `HTTP ${response.status}`);
      }
      const rawData = await response.json();
      return Array.isArray(rawData) ? rawData : [];
    } catch (error) {
      console.error('Live sheet fetch failed:', error);
      liveDataCache.delete(sheetTab);
      throw error;
    }
  })();

  liveDataCache.set(sheetTab, { promise, timestamp: now });
  return promise;
}

/**
 * Fetch the live header row (schema) for a given sheet tab via Vercel Function.
 */
export async function fetchSheetSchema(sheetTab: string, spreadsheetId = getSettings().spreadsheetId): Promise<string[]> {
  try {
    const params = new URLSearchParams({ sheetId: spreadsheetId, tab: sheetTab, schemaOnly: 'true' });
    const response = await fetch(`/api/sheet-data?${params}`);
    if (!response.ok) return [];

    const data = await response.json();
    return Array.isArray(data?.headers) ? data.headers.map((header: unknown) => String(header ?? '')) : [];
  } catch (error) {
    console.error('fetchSheetSchema failed:', error);
    return [];
  }
}

/** Reads the analyst-to-MIC lookup tab as plain cell rows. Throws so the caller can warn. */
export async function fetchMicRows(spreadsheetId = getSettings().spreadsheetId): Promise<string[][]> {
  const params = new URLSearchParams({ sheetId: spreadsheetId, tab: 'MIC', rawValues: 'true' });
  const response = await fetch(`/api/sheet-data?${params}`);
  if (!response.ok) throw new Error(`MIC sheet request failed (${response.status})`);
  const data = await response.json();
  return Array.isArray(data?.values) ? data.values : [];
}


/**
 * Send bulk sample data to Vercel Serverless Function (replaces n8n).
 */
export async function sendToWebhookBulk(
  endpoint: 'envi' | 'water' | 'rawmats' | 'air',
  items: Record<string, unknown>[]
): Promise<WebhookResponse> {
  const settings = getSettings();
  const first = items[0];
  const spreadsheetId = first?.sampleLogger === true && typeof first.spreadsheetId === 'string'
    ? first.spreadsheetId : settings.spreadsheetId;

  try {
    const response = await fetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bulk: true,
        ...(first?.sampleLogger === true && {
          sheetOverrides: settings.sheetPayloadOverrides?.[spreadsheetId]?.[first.sampleType as SampleType] ?? [],
        }),
        items: items.map(item => ({
          ...item,
          spreadsheetId,
        })),
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(errText || `HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();

    return {
      success: result.success,
      controlNumber: result.controlNumber || 'N/A',
      error: result.error || result.message
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
