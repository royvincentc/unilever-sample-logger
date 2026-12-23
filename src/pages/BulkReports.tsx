import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileText, Plus, Trash2, AlertCircle } from 'lucide-react';
import Header from '../components/Layout/Header';
import PageIntro from '../components/ui/PageIntro';
import ComboBox from '../components/ui/ComboBox';
import Button from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { fetchLiveSheetData, fetchMicRows } from '../utils/api';
import { getSheetTabName, getSheetYears } from '../utils/sheetMapping';
import { generateDocxReport } from '../utils/report';
import { getRowControl, compareControlNumbers } from '../utils/controlNumbers';
import type { SampleType } from '../types';

const TYPES = ['ENVI', 'WATER', 'RawMats', 'AIR'];

interface ReportRow { id: number; control: string; pageNumber: string; requestedBy: string; selected: boolean }

let nextId = 0;
const newRow = (): ReportRow => ({ id: nextId++, control: '', pageNumber: '', requestedBy: '', selected: false });

export default function BulkReports() {
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') || '';
  const tab = TYPES.includes(tabParam) ? tabParam : 'RawMats';
  const years = getSheetYears();
  const yearParam = Number(searchParams.get('year'));
  const year = years.includes(yearParam) ? yearParam : years[0];
  const sheetTab = getSheetTabName(tab as SampleType, undefined, new Date(year, 0, 1));
  const isOnline = useOnlineStatus();
  const { showToast } = useToast();

  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ReportRow[]>(() => [newRow()]);
  const [generating, setGenerating] = useState(false);
  const [showInvalid, setShowInvalid] = useState(false);

  useEffect(() => {
    if (!isOnline) { setError('You are currently offline.'); return; }
    setLoading(true);
    setError(null);
    fetchLiveSheetData(sheetTab)
      .then(data => setRecords(data || []))
      .catch(err => setError(err.message || 'Failed to fetch data from the live sheet.'))
      .finally(() => setLoading(false));
  }, [sheetTab, isOnline]);

  const byControl = useMemo(() => {
    const map = new Map<string, any>();
    for (const r of records) {
      const control = getRowControl(r);
      if (control && !map.has(control)) map.set(control, r);
    }
    return map;
  }, [records]);
  const controls = useMemo(() => [...byControl.keys()].sort(compareControlNumbers), [byControl]);

  const update = (id: number, patch: Partial<ReportRow>) =>
    setRows(rs => rs.map(r => (r.id === id ? { ...r, ...patch } : r)));

  const chooseControl = (row: ReportRow, control: string) => {
    if (control === row.control) return;
    const record = byControl.get(control);
    // Prefill Requested By from RFAF the same way the single-report prompt does.
    update(row.id, record
      ? { control, requestedBy: row.requestedBy || String(record['RFAF'] || '').trim() }
      : { control, selected: false });
  };

  const ready = rows.filter(r => byControl.has(r.control));
  const selected = ready.filter(r => r.selected);
  const targets = selected.length ? selected : ready;
  const isMissing = (r: ReportRow) => !r.pageNumber.trim() || !r.requestedBy.trim();
  const allSelected = ready.length > 0 && selected.length === ready.length;

  const generate = async () => {
    if (!targets.length) { showToast('error', 'Pick at least one control number first.'); return; }
    const incomplete = targets.filter(isMissing);
    if (incomplete.length) {
      setShowInvalid(true);
      showToast('error', `Fill in Page Number and Requested By for: ${incomplete.map(r => r.control).join(', ')}`);
      return;
    }
    setGenerating(true);
    try {
      showToast('info', `Generating ${targets.length} report${targets.length > 1 ? 's' : ''}...`);
      const micRows = await fetchMicRows().catch(err => {
        console.error(err);
        showToast('warning', 'Could not read the MIC sheet. MIC will be blank.');
        return [];
      });
      const results = await Promise.allSettled(targets.map(r =>
        generateDocxReport(byControl.get(r.control), '', tab, { pageNumber: r.pageNumber, requestedBy: r.requestedBy, micRows })));
      const failed = targets.filter((_, i) => results[i].status === 'rejected').map(r => r.control);
      if (failed.length) showToast('error', `${failed.length} report(s) failed: ${failed.join(', ')}`);
      if (failed.length < targets.length) showToast('success', `${targets.length - failed.length} report(s) downloaded.`);
    } finally {
      setGenerating(false);
    }
  };

  const fieldId = (row: ReportRow, key: string) => `bulk-${row.id}-${key}`;

  return (
    <div className="ul-page-reports min-h-screen bg-transparent flex flex-col">
      <Header title="Reports" />
      <div className="lab-page-content flex-1 px-4 lg:px-8 py-6 max-w-[1200px] mx-auto w-full flex flex-col">
        <PageIntro
          title="Multiple Report Generation"
          description={`Add control numbers from ${sheetTab}, then generate their reports at once. Tick rows to generate only those; with none ticked, every added row is generated.`}
          kind="envi"
        />

        <Link to={`/results?tab=${tab}&year=${year}`} className="ul-btn ul-btn--ghost gap-2 text-sm font-bold self-start mb-4">
          <ArrowLeft className="w-4 h-4" /> Back to reports
        </Link>

        {error && (
          <div role="alert" className="ul-alert ul-alert--critical mb-6 p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        <div className="ul-panel p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm font-bold text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                className="ul-reports-check"
                checked={allSelected}
                disabled={!ready.length || generating}
                onChange={() => setRows(rs => rs.map(r => (byControl.has(r.control) ? { ...r, selected: !allSelected } : r)))}
              />
              Select all
            </label>
            <span className="text-xs text-[var(--text-muted)]" aria-live="polite">
              {loading ? 'Loading control numbers...' : `${selected.length} selected · ${ready.length} ready`}
            </span>
          </div>

          {rows.map((row, index) => {
            const record = byControl.get(row.control);
            const usedElsewhere = new Set(rows.filter(r => r.id !== row.id).map(r => r.control));
            const invalid = showInvalid && !!record && targets.includes(row) && isMissing(row);
            return (
              <div key={row.id} className="rounded-2xl border border-[var(--border-subtle)] p-4 flex flex-col gap-3">
                <div className="flex flex-col md:flex-row md:items-end gap-3">
                  <input
                    type="checkbox"
                    className="ul-reports-check md:mb-3"
                    aria-label={`Select report ${index + 1}`}
                    checked={row.selected}
                    disabled={!record || generating}
                    onChange={e => update(row.id, { selected: e.target.checked })}
                  />
                  <div className="flex-1 min-w-0">
                    <ComboBox
                      id={fieldId(row, 'control')}
                      label="Control #"
                      value={row.control}
                      options={controls.filter(c => !usedElsewhere.has(c))}
                      onChange={value => chooseControl(row, value)}
                      placeholder={loading ? 'Loading...' : 'Search control number...'}
                    />
                  </div>
                  {record && (['pageNumber', 'requestedBy'] as const).map(key => (
                    <div key={key} className="flex-1 min-w-0 space-y-1.5">
                      <label htmlFor={fieldId(row, key)} className="ul-label">
                        {key === 'pageNumber' ? 'Page Number (Logbook)' : 'Requested By (from RFAF)'}
                        <span className="ul-required">*</span>
                      </label>
                      <input
                        id={fieldId(row, key)}
                        type="text"
                        value={row[key]}
                        aria-invalid={invalid && !row[key].trim() ? true : undefined}
                        disabled={generating}
                        onChange={e => update(row.id, { [key]: e.target.value })}
                        className="ul-field w-full text-sm"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setRows(rs => (rs.length > 1 ? rs.filter(r => r.id !== row.id) : [newRow()]))}
                    disabled={generating}
                    aria-label={`Delete row ${index + 1}`}
                    title="Delete row"
                    className="ul-btn ul-btn--danger self-end md:mb-0.5"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {record && (
                  <p className="text-xs text-[var(--text-secondary)] md:pl-7">
                    {[record['SAMPLE'], record['MIXING BATCH #'] || record['BATCH #'], record['UNIT'], record['ANALYZED BY'], record['REMARKS'] || record['REMARKS ']]
                      .map(v => String(v ?? '').trim()).filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
            );
          })}

          <div className="flex flex-col sm:flex-row sm:justify-between gap-3">
            <button
              type="button"
              onClick={() => setRows(rs => [...rs, newRow()])}
              disabled={generating}
              aria-label="Add row"
              className="ul-btn ul-btn--secondary gap-2 text-sm font-bold"
            >
              <Plus className="w-4 h-4" /> Add row
            </button>
            <Button
              type="button"
              onClick={generate}
              loading={generating}
              disabled={!ready.length}
              icon={<FileText className="w-4 h-4" />}
              className="ul-btn ul-btn--primary px-6 font-bold"
            >
              Generate Report For Selected Control Numbers
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
