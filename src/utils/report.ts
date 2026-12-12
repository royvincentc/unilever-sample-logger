import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { saveAs } from 'file-saver';

// Analyst surname-to-full-name mapping
const ANALYST_NAME_MAP: Record<string, string> = {
  'CODINERA': 'Roy Vincent Codiñera',
  'CODIÑERA': 'Roy Vincent Codiñera',
  'GOLORAN': 'James Bryle A. Goloran',
  'BARANGAN': 'Jasmin C. Barangan',
  'CANOY': 'Ahrianne B. Canoy',
  'VILLAVER': 'Annaleen C. Villaver',
  'NUEVA': 'Daryl Chris D. Nueva',
  'JUEN': 'Karen M. Juen',
};

/**
 * Resolves analyst surname(s) to full name(s).
 * - Single analyst: "JUEN" -> "Karen M. Juen"
 * - Dual analyst: "CODINERA/NUEVA" -> "Roy Vincent Codiñera / Daryl Chris D. Nueva"
 * Falls back to the original value if the surname is not recognized.
 */
function resolveAnalystName(rawValue: string): string {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) return '';

  // Check for dual analyst format (separated by /)
  if (trimmed.includes('/')) {
    const parts = trimmed.split('/').map(s => s.trim().toUpperCase()).filter(Boolean);
    const resolved = parts.map(surname => ANALYST_NAME_MAP[surname] || surname);
    return resolved.join(' / ');
  }

  // Single analyst
  const upper = trimmed.toUpperCase();
  return ANALYST_NAME_MAP[upper] || trimmed;
}

const normalizeName = (value: unknown) =>
  String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
const isMicHeader = (value: unknown) => /\bMIC\b/.test(normalizeName(value)) && !/\d/.test(String(value ?? ''));

/**
 * Looks up each analyst ("JUEN" or "JUEN/ALBESA") in the MIC sheet rows and
 * returns their MIC numbers joined as "MIC 1 / MIC 2".
 * Uses the column headed "MIC" when present, otherwise name in column A and MIC in column B.
 */
export function findMicNumbers(micRows: unknown[][], analyst: string): string {
  // A header row has a MIC cell plus a name column, so a lone "MIC LIST" title row is skipped.
  const headerIndex = micRows.findIndex(row => row.some(isMicHeader) && row.filter(c => String(c ?? '').trim()).length > 1);
  const header = micRows[headerIndex] || [];
  const micCol = headerIndex < 0 ? 1 : header.findIndex(isMicHeader);
  const nameCols = headerIndex < 0 ? [0] : header.map((_, i) => i).filter(i => i !== micCol);
  const body = micRows.slice(headerIndex + 1);
  const words = (value: unknown) => normalizeName(value).split(/[^A-Z]+/);

  return String(analyst || '').split('/').map(normalizeName).filter(Boolean).map(name => {
    const row = body.find(r => nameCols.some(i => normalizeName(r[i]) === name))
      || body.find(r => nameCols.some(i => words(r[i]).includes(name)));
    return String(row?.[micCol] ?? '').trim();
  }).filter(Boolean).join(' / ');
}

/**
 * "{controlNo} - {BatchNo} : {Sample} {unit} - {analyst}".
 * Windows forbids ":" in file names, so it uses the look-alike "꞉" (U+A789); other forbidden characters become "-".
 */
export function reportFileName(control: unknown, batch: unknown, sample: unknown, unit: unknown, analyst: unknown): string {
  const clean = (v: unknown) => String(v ?? '').replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim();
  return `${clean(control)} - ${clean(batch)} ꞉ ${clean(sample)} ${clean(unit)} - ${clean(analyst)}`.replace(/\s+/g, ' ').trim();
}

export interface ReportPrompt {
  pageNumber?: string;
  requestedBy?: string;
  micRows?: unknown[][];
}

export async function generateDocxReport(data: any, analyzedBy: string, tab: string, prompt: ReportPrompt = {}) {
  try {
    // Fetch the template from the public folder
    const response = await fetch('/template.docx');
    const blob = await response.blob();
    const arrayBuffer = await blob.arrayBuffer();

    // Load the zip
    const zip = new PizZip(arrayBuffer);

    // Create the docxtemplater instance
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    });

    let templateData: any = {};
    const raw = data.__rawRow || [];
    const analystRaw = String(data['ANALYZED BY'] || data['PERFORMED BY'] || (tab === 'RawMats' ? raw[13] || raw[12] : '') || analyzedBy || '');

    const mapCategory = (cat: string) => {
      const c = (cat || '').toUpperCase().trim();
      if (c === 'SFG') return 'Semi-finished Goods';
      if (c === 'CUC') return 'Finished Goods';
      if (c === 'ROH') return 'Raw Materials';
      return cat || 'N/A';
    };

    const getBatchNo = () => {
      const mix = String(data['MIXING BATCH #'] || data['BATCH #'] || raw[2] || '').trim();
      return mix || String(data['CONTROL #'] || '').trim() || 'N/A';
    };

    if (tab === 'RawMats') {
      const apcSpec = String(data['(S) Aerobic Plate Count'] || raw[22] || raw[21] || '<300 cfu/g');
      const gnSpec = String(data['(S) Gram- Negative'] || raw[23] || raw[22] || 'No Growth');
      const mySpec = String(data['(S) Yeast and Molds'] || raw[24] || raw[23] || '<100 cfu/g');

      const formatResult = (specStr: string, resultStr: string) => {
        if (!specStr || !resultStr) return resultStr;
        const specMatch = String(specStr).match(/<(\d+)/);
        if (!specMatch) return resultStr;
        const specNum = parseFloat(specMatch[1]);
        const resultMatch = String(resultStr).match(/<?\s*(\d+(\.\d+)?)/);
        if (!resultMatch) return resultStr;
        const resultNum = parseFloat(resultMatch[1]);
        if (resultNum < specNum) {
          return specStr;
        }
        return resultStr;
      };

      const apcResultStr = String(data['(C) Aerobic Plate Count'] ?? raw[27] ?? '');

      const myResultStr = String(data['(C) Yeast and Molds'] ?? raw[29] ?? '');
      
      const gnResultStr = String(data['(C) Gram- Negative'] || data['(A) Gram- Negative'] || raw[29] || raw[26] || raw[28] || '');

      const apcRemarks = apcResultStr ? ((apcResultStr.includes('<300') || formatResult(apcSpec, apcResultStr) === apcSpec || apcResultStr.startsWith('<')) ? 'Passed' : 'Failed') : '';
      const myRemarks = myResultStr ? ((myResultStr.includes('<100') || formatResult(mySpec, myResultStr) === mySpec || myResultStr.startsWith('<')) ? 'Passed' : 'Failed') : '';
      
      // GN_Remarks logic: "Passed" if value is <100, <100 cfu/g, numeric <= 100, or 'No Growth'.
      let gnRemarks = '';
      if (gnResultStr) {
        const cleanGn = gnResultStr.toLowerCase().replace(/\s/g, '').replace('cfu/g', '');
        if (cleanGn === '<100' || cleanGn === 'nogrowth' || cleanGn === 'absent' || cleanGn.includes('negative')) {
          gnRemarks = 'Passed';
        } else {
          const match = cleanGn.match(/(\d+(\.\d+)?)/);
          if (match) {
            const val = parseFloat(match[1]);
            if (val <= 100) {
              gnRemarks = 'Passed';
            } else {
              gnRemarks = 'Failed';
            }
          } else {
             if (cleanGn === 'growth' || cleanGn === 'present' || cleanGn.includes('positive')) {
               gnRemarks = 'Failed';
             } else {
               gnRemarks = gnResultStr;
             }
          }
        }
      }

      // OverallRemarks from REMARKS / REMARKS2 / column AI/AH
      const overallRemarks = String(data['REMARKS '] || data['REMARKS'] || raw[34] || raw[33] || raw[17] || '');

      const typeStr = String(data['TYPE'] || raw[4] || raw[3]).toUpperCase().trim();
      const sampleNameStr = String(data['SAMPLE'] || raw[5] || raw[4] || 'Unknown Sample');
      const batchNoStr = getBatchNo();

      let dateMfd = 'N/A';
      let expiryDate = 'N/A';

      if (typeStr === 'CUC' || typeStr === 'FG') {
        const match = batchNoStr.match(/^(\d{2})(\d{2})(\d{2})/);
        if (match) {
          const dd = match[1];
          const mm = match[2];
          const yy = match[3];
          const year = parseInt(yy, 10) + 2000;
          const dateObj = new Date(year, parseInt(mm, 10) - 1, parseInt(dd, 10));
          
          if (!isNaN(dateObj.getTime())) {
            dateMfd = `${mm.padStart(2, '0')}/${dd.padStart(2, '0')}/${year}`;
            
            if (sampleNameStr.includes('Surf Fabric Conditioner')) {
              const expDateObj = new Date(dateObj);
              expDateObj.setMonth(expDateObj.getMonth() + 15);
              const expMm = String(expDateObj.getMonth() + 1).padStart(2, '0');
              const expDd = String(expDateObj.getDate()).padStart(2, '0');
              const expYy = expDateObj.getFullYear();
              expiryDate = `${expMm}/${expDd}/${expYy}`;
            } else if (sampleNameStr.includes('Surf Liquid Detergent')) {
              const expDateObj = new Date(dateObj);
              expDateObj.setFullYear(expDateObj.getFullYear() + 2);
              const expMm = String(expDateObj.getMonth() + 1).padStart(2, '0');
              const expDd = String(expDateObj.getDate()).padStart(2, '0');
              const expYy = expDateObj.getFullYear();
              expiryDate = `${expMm}/${expDd}/${expYy}`;
            }
          }
        }
      }

      templateData = {
        Category: mapCategory(typeStr),
        SampleName: sampleNameStr,
        DateMfd: dateMfd,
        ExpiryDate: expiryDate,
        Purpose: 'Microbial Analysis',
        DateReceived: [data['DATE RECEIVED/SAMPLED'] || raw[9] || raw[8], data['TIME'] || raw[10] || raw[9]].filter(v => v && String(v).trim().length > 0).join('; '),
        DateReleased: [data['DATE RELEASED'] || raw[15] || raw[14], new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })].filter(v => v && String(v).trim().length > 0).join('; '),
        FillVol: String(data['UNIT'] || raw[5] || 'N/A').trim() || 'N/A',
        RequestedBy: data['RFAF'] || '[REFER TO RFAF]',
        BatchNo: getBatchNo(),
        
        // Spec
        APC_Spec: apcSpec,
        MY_Spec: mySpec,
        GN_Spec: gnSpec,
        
        // Result
        APC_Result: apcResultStr,
        MY_Result: myResultStr,
        GN_Result: gnResultStr,
        
        APC_Remarks: apcRemarks,
        MY_Remarks: myRemarks,
        GN_Remarks: gnRemarks,
        
        OverallRemarks: overallRemarks,
        AnalyzedBy: resolveAnalystName(analystRaw || 'Jasmin C. Barangan'),
        DateAnalyzed: data['DATE ANALYZED'] || raw[12] || new Date().toLocaleDateString(),
        DateReleasedOnly: data['DATE RELEASED'] || raw[15] || raw[14] || ''
      };
    } else {
      // Generic fallback for other tabs until specified
      templateData = {
        Category: tab,
        SampleName: data['SAMPLE NAME'] || data['SAMPLE'] || data['POINT'] || 'Unknown Sample',
        BatchNo: data['BATCH NUMBER'] || data['BATCH'] || 'N/A',
        DateReceived: data['TIMESTAMP'] || 'N/A',
        DateReleased: new Date().toLocaleDateString() + '; ' + new Date().toLocaleTimeString(),
        DateReleasedOnly: new Date().toLocaleDateString(),
        DateMfd: data['MFG DATE'] || data['DATE SAMPLED'] || 'N/A',
        ExpiryDate: data['EXPIRY DATE'] || 'N/A',
        FillVol: 'N/A',
        RequestedBy: data['SAMPLED BY'] || 'N/A',
        Purpose: 'Microbial Analysis',
        
        APC_Spec: '<300 cfu/g',
        MY_Spec: '<100 cfu/g',
        GN_Spec: 'No Growth',
        
        APC_Result: data['(A) Aerobic Plate Count'] || data['TVC (count)'] || '',
        MY_Result: data['(A) Yeast and Molds'] || '',
        GN_Result: data['(A) Gram- Negative'] || data['Gram Staining'] || data['Gram Negative (count)'] || '',
        
        APC_Remarks: '',
        MY_Remarks: '',
        GN_Remarks: '',
        
        OverallRemarks: '',
        AnalyzedBy: resolveAnalystName(analystRaw || 'Jasmin C. Barangan'),
        DateAnalyzed: new Date().toLocaleDateString(),
      };
    }

    // Fields shared by every tab; Page Number and Requested By come from the pre-generation prompt.
    Object.assign(templateData, {
      'controlNO.': String(data['CONTROL #'] || raw[0] || data['CONTROL'] || '').trim(),
      MIC: findMicNumbers(prompt.micRows || [], analystRaw),
      PageNumber: String(prompt.pageNumber ?? '').trim(),
      RequestedBy: String(prompt.requestedBy ?? '').trim() || templateData.RequestedBy,
    });

    // Render the document
    doc.render(templateData);

    // Generate the blob
    const out = doc.getZip().generate({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    saveAs(out, `${reportFileName(templateData['controlNO.'] || '000', templateData.BatchNo, templateData.SampleName, data['UNIT'] || (tab === 'RawMats' ? raw[5] : ''), analystRaw)}.docx`);
    
    return true;
  } catch (error) {
    console.error('Error generating report:', error);
    throw error;
  }
}
