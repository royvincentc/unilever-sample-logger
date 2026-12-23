import { openDB, type IDBPDatabase } from 'idb';
import type { QueueItem, HistoryEntry, SampleType } from '../types';
import { db as firestore } from './firebase';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  query, 
  orderBy, 
  limit as fsLimit, 
  onSnapshot,
  deleteDoc,
  writeBatch
} from 'firebase/firestore';
import { fetchLiveSheetData, fetchSheetControlNumbers } from './api';
import { getSheetTabName } from './sheetMapping';
import { findHighestControlNumber } from './controlNumber';

const DB_NAME = 'SampleLoggerDB';
const DB_VERSION = 2; // Incremented version to ensure fresh DB structure if needed

// Helper to remove undefined values for Firestore
function cleanForFirestore(obj: any): any {
  const result: any = {};
  Object.keys(obj).forEach(key => {
    if (obj[key] !== undefined) {
      result[key] = obj[key];
    }
  });
  return result;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        // We strictly only use IndexedDB for the offline queue now. 
        // History is 100% driven by Firestore to ensure a single source of truth.
        if (!db.objectStoreNames.contains('queue')) {
          const queueStore = db.createObjectStore('queue', { keyPath: 'id' });
          queueStore.createIndex('status', 'status');
        }
      },
    });
  }
  return dbPromise;
}

// ===== FIREBASE SYNC HELPERS =====

export function listenToHistory(callback: (entries: HistoryEntry[]) => void) {
  const q = query(collection(firestore, 'history'), orderBy('submittedAt', 'desc'), fsLimit(5000));
  return onSnapshot(q, 
    (snapshot) => {
      const entries: HistoryEntry[] = [];
      snapshot.forEach((doc) => {
        const entry = doc.data() as HistoryEntry;
        if (entry.sampleType === 'RawMats' && entry.controlNumber) {
          entry.controlNumber = entry.controlNumber.replace(/^RM-?/i, '');
        }
        entries.push(entry);
      });
      callback(entries);
    },
    (error) => {
      console.error("Firestore Listen Error:", error);
    }
  );
}

// ===== QUEUE OPERATIONS (Local) =====
export async function addToQueue(item: QueueItem): Promise<void> {
  const db = await getDB();
  await db.put('queue', item);
}

export async function updateQueueItem(item: QueueItem): Promise<void> {
  const db = await getDB();
  await db.put('queue', item);
}

export async function clearQueue(): Promise<void> {
  const db = await getDB();
  await db.clear('queue');
}

export async function getQueueItems(): Promise<QueueItem[]> {
  const db = await getDB();
  return db.getAll('queue');
}

export async function getPendingQueueItems(): Promise<QueueItem[]> {
  const db = await getDB();
  const items = await db.getAllFromIndex('queue', 'status', 'queued');
  return items;
}

export async function removeFromQueue(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('queue', id);
}

// ===== HISTORY OPERATIONS (Firestore Primary - SSOT) =====

export async function addToHistory(entry: HistoryEntry): Promise<void> {
  try {
    if (entry.sampleType === 'RawMats' && entry.controlNumber) {
      entry.controlNumber = entry.controlNumber.replace(/^RM-?/i, '');
    }
    const cleanedEntry = cleanForFirestore(entry);
    const docRef = doc(firestore, 'history', entry.id);
    await setDoc(docRef, cleanedEntry);
    console.log(`Successfully saved entry ${entry.id} to Firestore`);
  } catch (e) {
    console.error('Firestore save error:', e);
    throw e;
  }
}

export async function updateHistory(entry: HistoryEntry): Promise<void> {
  await addToHistory(entry);
}

export async function deleteFromHistory(id: string): Promise<void> {
  try {
    const docRef = doc(firestore, 'history', id);
    await deleteDoc(docRef);
    console.log(`Deleted entry ${id} from Firestore`);
  } catch (e) {
    console.error('Firestore delete error:', e);
    throw e;
  }
}

export async function getHistory(limitCount = 50): Promise<HistoryEntry[]> {
  try {
    const q = query(collection(firestore, 'history'), orderBy('submittedAt', 'desc'), fsLimit(limitCount));
    const snapshot = await getDocs(q);
    const entries: HistoryEntry[] = [];
    snapshot.forEach((doc) => {
      const entry = doc.data() as HistoryEntry;
      if (entry.sampleType === 'RawMats' && entry.controlNumber) {
        entry.controlNumber = entry.controlNumber.replace(/^RM-?/i, '');
      }
      entries.push(entry);
    });
    return entries;
  } catch (e) {
    console.error('Firestore fetch failed:', e);
    return [];
  }
}

export async function importHistoryBatch(entries: HistoryEntry[]): Promise<void> {
  const batch = writeBatch(firestore);
  for (const entry of entries) {
    if (entry.id) {
      const docRef = doc(firestore, 'history', entry.id);
      batch.set(docRef, entry, { merge: true });
    }
  }
  await batch.commit();
}

export async function getHighestLocalControlNumber(sampleType: string, dateStr: string): Promise<string | null> {
  // We query the queue first (local offline items)
  const db = await getDB();
  const allQueue = await db.getAll('queue');
  
  // And we query the live history
  const allHistory = await getHistory(100);
  
  const yearSuffix = new Date(dateStr).getFullYear().toString().slice(-2);
  let prefix = '';
  if (sampleType === 'ENVI') prefix = `E${yearSuffix}-`;
  else if (sampleType === 'WATER') prefix = `W${yearSuffix}-`;
  else if (sampleType === 'RawMats') prefix = `${yearSuffix}-`;
  else if (sampleType === 'AIR') prefix = `A${yearSuffix}-`;

  const cleanCn = (cn: string | undefined) => {
    if (!cn) return '';
    return sampleType === 'RawMats' ? cn.replace(/^RM-?/i, '') : cn;
  };

  const relevantHistory = allHistory.filter(entry => 
    entry.sampleType === sampleType && 
    entry.controlNumber && 
    cleanCn(entry.controlNumber).startsWith(prefix)
  );

  const relevantQueue = allQueue.filter(entry => 
    entry.sampleType === sampleType && 
    entry.controlNumber && 
    cleanCn(entry.controlNumber).startsWith(prefix)
  );

  const allRelevant = [
    ...relevantHistory.map(r => cleanCn(r.controlNumber)),
    ...relevantQueue.map(r => cleanCn(r.controlNumber))
  ];
  
  if (allRelevant.length === 0) return null;

  allRelevant.sort((a, b) => {
    const aNum = parseInt(a.split('-').pop() || '0', 10);
    const bNum = parseInt(b.split('-').pop() || '0', 10);
    return bNum - aNum;
  });

  return allRelevant[0] || null;
}

export async function clearHistory(): Promise<void> {
  try {
    const snapshot = await getDocs(collection(firestore, 'history'));
    const batch = writeBatch(firestore);
    
    snapshot.docs.forEach((document) => {
      batch.delete(document.ref);
    });
    
    await batch.commit();
    console.log(`Cleared ${snapshot.docs.length} items from history.`);
  } catch (e) {
    console.error('Failed to clear history:', e);
    throw e;
  }
}

export interface IssueReport {
  id: string;
  subject: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  reporterName: string;
  reporterEmail?: string;
  pagePath: string;
  submittedAt: string;
  userAgent: string;
}

export async function submitIssueReport(report: IssueReport): Promise<void> {
  try {
    const cleanedReport = cleanForFirestore(report);
    const docRef = doc(firestore, 'issue_reports', report.id);
    await setDoc(docRef, cleanedReport);
    console.log(`Saved issue report ${report.id} to Firestore`);

    // Forward to n8n webhook
    const n8nUrl = 'https://n8n-royvincentc.onrender.com/webhook/report-issue';
    try {
      const response = await fetch(n8nUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': import.meta.env.VITE_N8N_API_KEY || ''
        },
        body: JSON.stringify({
          ...report,
          forwardEmails: ['vincecodinera@gmail.com', 'royvincentc@pm.me']
        })
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      console.log('Successfully forwarded report to n8n');
    } catch (e) {
      console.warn('n8n forwarding failed, stored in Firestore only:', e);
    }
  } catch (e) {
    console.error('Firestore issue save error:', e);
    throw e;
  }
}

async function getHighestControlNumberFromSheet(sheetTab: string, sampleType: SampleType): Promise<string | null> {
  try {
    const rows = await fetchLiveSheetData(sheetTab);
    if (!rows || rows.length === 0) return null;

    let lastNum = 0;
    let foundYear = '';

    for (const row of rows) {
      // Check all possible control number column names
      const controlCol = String(row.control || row.controlnumber || row['CONTROL #'] || '').trim();
      const match = controlCol.match(/(?:RM)?-?(\d+)-(\d+)/i);
      if (match) {
        foundYear = match[1];
        const num = parseInt(match[2], 10);
        if (num > lastNum) {
          lastNum = num;
        }
      }
    }

    if (lastNum > 0) {
      return `${foundYear || '26'}-${String(lastNum).padStart(3, '0')}`;
    }
    return null;
  } catch (e) {
    console.warn(`Failed to fetch control number from sheet tab ${sheetTab}:`, e);
    return null;
  }
}

export async function getHighestControlNumberFromSheets(
  sampleType: SampleType,
  dateStr: string,
  subType?: string
): Promise<string | null> {
  const currentTab = getSheetTabName(sampleType, subType, new Date(dateStr));
  const highestCurrent = await getHighestControlNumberFromSheet(currentTab, sampleType);
  if (highestCurrent) return highestCurrent;
  
  return null;
}

export async function getHighestControlNumberForSubmission(
  sampleType: SampleType,
  dateStr: string,
  isOnline: boolean
): Promise<string | null> {
  if (isOnline) {
    if (sampleType === 'ENVI' || sampleType === 'AIR') {
      const sheetTab = getSheetTabName(sampleType, undefined, new Date(dateStr));
      const controls = await fetchSheetControlNumbers(sheetTab);
      return findHighestControlNumber(sampleType, controls, dateStr);
    }
    const sheetNum = await getHighestControlNumberFromSheets(sampleType, dateStr);
    if (sheetNum) return sheetNum;
  }
  // Fallback to local db/history if offline or if sheet has absolutely no records
  return getHighestLocalControlNumber(sampleType, dateStr);
}

// ===== SETTINGS OPERATIONS (Global Configuration) =====

export interface LogbookSettings {
  hiddenColumns: string[];
  columnOrder: string[];
}

export function listenToLogbookSettings(callback: (settings: LogbookSettings | null) => void) {
  const docRef = doc(firestore, 'settings', 'logbook');
  return onSnapshot(docRef, (docSnap) => {
    if (docSnap.exists()) {
      callback(docSnap.data() as LogbookSettings);
    } else {
      callback(null);
    }
  }, (error) => {
    console.error("Firestore Listen Error (logbook settings):", error);
  });
}

export async function saveLogbookSettings(settings: LogbookSettings): Promise<void> {
  try {
    const docRef = doc(firestore, 'settings', 'logbook');
    await setDoc(docRef, settings, { merge: true });
    console.log('Successfully saved global logbook settings to Firestore');
  } catch (e) {
    console.error('Firestore save settings error:', e);
    throw e;
  }
}

export interface LiveSheetSettings {
  hiddenColumns: string[];
  frozenColumns: string[];
}

export function listenToLiveSheetSettings(tabId: string, callback: (settings: LiveSheetSettings | null) => void) {
  const docRef = doc(firestore, 'live_sheet_settings', tabId);
  return onSnapshot(docRef, (docSnap) => {
    if (docSnap.exists()) {
      callback(docSnap.data() as LiveSheetSettings);
    } else {
      callback(null);
    }
  }, (error) => {
    console.error("Firestore Listen Error (live sheet settings):", error);
  });
}

export async function saveLiveSheetSettings(tabId: string, settings: LiveSheetSettings): Promise<void> {
  try {
    const docRef = doc(firestore, 'live_sheet_settings', tabId);
    await setDoc(docRef, settings, { merge: true });
    console.log(`Successfully saved global live sheet settings for ${tabId} to Firestore`);
  } catch (e) {
    console.error('Firestore save settings error:', e);
    throw e;
  }
}

