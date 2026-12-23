import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSheetsClient } from './_sheets.js';
import { workbookFor } from '../src/utils/workbooks.js';
import { findHeaderRow, isAirTab, uniqueHeaders } from '../src/utils/sheetPayload.js';

/**
 * Vercel Serverless Function to fetch live data from a Google Sheet tab.
 * Replaces the old n8n liveSheet webhook.
 * 
 * Query params:
 * - sheetId: The Google Spreadsheet ID
 * - tab: The sheet tab name to read
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS setup
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  try {
    const { sheetId, tab, schemaOnly, controlNumbersOnly, rawValues } = req.query;
    res.setHeader('Cache-Control', 'no-store');

    if (!sheetId || typeof sheetId !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid sheetId query parameter' });
    }
    if (!tab || typeof tab !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid tab query parameter' });
    }

    const sheets = await getSheetsClient();
    
    const range = schemaOnly === 'true' ? `'${tab}'!1:5` : `'${tab}'!A:AZ`;
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: workbookFor(sheetId, tab),
      range, 
    });

    const rows = response.data.values || [];

    // Lookup tabs (e.g. MIC) have no sample header row, so return the cells untouched.
    if (rawValues === 'true') {
      return res.status(200).json({ values: rows });
    }

    if (rows.length === 0) {
      return res.status(200).json(controlNumbersOnly === 'true' ? { controlNumbers: [] } : []);
    }

    // Find the header row dynamically
    const headerRowIndex = findHeaderRow(rows);

    // Convert array of arrays to array of objects (using the header row as keys)
    const headers = isAirTab(tab) ? uniqueHeaders(rows[headerRowIndex]) : rows[headerRowIndex];

    if (schemaOnly === 'true') {
      return res.status(200).json({ headers });
    }

    // Number allocation must include every control cell, even rows with no sample
    // name yet. Read these before filtering the rows for the logbook display.
    if (controlNumbersOnly === 'true') {
      const controlIndex = headers.findIndex((h: any) =>
        typeof h === 'string' && h.toUpperCase().includes('CONTROL')
      );
      if (controlIndex === -1) {
        return res.status(422).json({ error: 'Control number column not found.' });
      }
      const controlNumbers = rows.slice(headerRowIndex + 1)
        .map(row => String(row[controlIndex] ?? '').trim())
        .filter(Boolean);
      // A new year's tab ships with its first number pre-filled (e.g. E27-0001).
      // Until any sample is logged, that number is still free.
      const unusedSeed = controlNumbers.length === 1 && /-0*1$/.test(controlNumbers[0]) &&
        !rows.slice(headerRowIndex + 1).some(row => headers.some((h: any, i: number) =>
          /^(SAMPLE|SAMPLE NAME|SAMPLE DESCRIPTION|WATER SOURCE|SAMPLING POINT|SAMPLE POINT|POINT)$/i.test(String(h).trim()) &&
          String(row[i] ?? '').trim() !== ''));
      return res.status(200).json({ controlNumbers: unusedSeed ? [] : controlNumbers });
    }

    const controlHeader = headers.find((h: any) => typeof h === 'string' && (h.toUpperCase().includes('CONTROL') || h.toUpperCase().includes('SAMPLE')));
    let lastControlNumber = '';

    const data = rows.slice(headerRowIndex + 1).map((row: any[], rowIndex) => {
      const obj: any = {};
      // Also add _rowIndex for update logic
      obj['_rowIndex'] = headerRowIndex + 2 + rowIndex;
      // Add the raw row array so we can access columns by index (A=0, B=1, etc.)
      obj['__rawRow'] = row;
      
      let currentRowControl = '';

      headers.forEach((header: string, i: number) => {
        // Note: this assumes headers are unique
        if (header) {
          const val = row[i] !== undefined ? row[i] : '';
          obj[header] = val;
          if (header === controlHeader) {
            currentRowControl = String(val).trim();
          }
        }
      });

      if (controlHeader) {
        if (currentRowControl === '') {
          // If the row has some text in other columns (i.e. it's part of a cluster)
          const hasData = row.some(cell => String(cell).trim() !== '');
          if (hasData && lastControlNumber) {
            obj[controlHeader] = lastControlNumber;
          }
        } else {
          lastControlNumber = currentRowControl;
        }
      }

      return obj;
    }).filter(obj => {
      const rawSampleName = obj['SAMPLE NAME'] || 
        obj['SAMPLE'] || 
        obj['SAMPLE DESCRIPTION'] ||
        obj['WATER SOURCE'] || 
        obj['SAMPLING POINT'] || 
        obj['Sample Point'] || 
        obj['POINT'];
      return rawSampleName && String(rawSampleName).trim() !== '';
    });

    return res.status(200).json(data);
  } catch (error: any) {
    console.error('Error fetching sheet data:', error);
    return res.status(500).json({ 
      error: 'Failed to fetch sheet data', 
      details: error.message 
    });
  }
}
