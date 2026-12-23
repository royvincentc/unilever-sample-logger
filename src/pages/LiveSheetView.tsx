import { useDialogFocus } from '../hooks/useDialogFocus';
import PageIntro from '../components/ui/PageIntro';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { RefreshCw, Key, Shield, AlertCircle, X, Check, Save, Search, ArrowDown, ArrowUp, Columns, Pin, Eye, EyeOff, Lock, LogOut } from 'lucide-react';
import Header from '../components/Layout/Header';
import Pagination from '../components/ui/Pagination';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useStickyHeader } from '../hooks/useStickyHeader';
import { getSettings } from '../utils/auth';
import { updateSheetRow, fetchSheetSchema } from '../utils/api';
import { listenToLiveSheetSettings, saveLiveSheetSettings } from '../utils/db';
import { getSheetYears } from '../utils/sheetMapping';
import SheetYearSelect from '../components/ui/SheetYearSelect';
import { useDebounce } from '../hooks/useDebounce';

// 5 minutes in milliseconds
const PASSWORD_VALIDITY_MS = 5 * 60 * 1000;
const EDITOR_PASSWORD = 'admin'; // Default password

const SOURCES = [
  { name: 'SWAB', label: 'ENVI' },
  { name: 'WATER', label: 'WATER' },
  { name: 'RM,FG,SFG', label: 'RM,SFG,FG' },
  { name: 'AIR', label: 'AIR' }
];

export default function LiveSheetView() {
  const [source, setSource] = useState(SOURCES[0].name);
  const [year, setYear] = useState(() => getSheetYears()[0]);
  const activeTab = `${source === 'AIR' ? 'AIR/PERSONNEL' : source} ${year}`;
  // Column layout is shared across years, so it stays under the original 2026 keys.
  const layoutKey = `${source} 2026`;
  const [data, setData] = useState<any[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebounce(searchQuery, 300);
  
  // Sorting: Default to descending order on _rowIndex (latest samples first)
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' }>({ key: '_rowIndex', direction: 'desc' });
  
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);
  
  const [passwordPromptVisible, setPasswordPromptVisible] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, passwordPromptVisible, () => setPasswordPromptVisible(false));
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [lastAuthTime, setLastAuthTime] = useState<number>(() => {
    const saved = localStorage.getItem('supabaseEditorAuthTime');
    return saved ? parseInt(saved, 10) : 0;
  });
  
  const [editingCell, setEditingCell] = useState<{ id: string, field: string } | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  
  // Column Settings
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(new Set());
  const [frozenColumns, setFrozenColumns] = useState<Set<string>>(new Set());
  const [showColumnHider, setShowColumnHider] = useState(false);

  // Frozen columns configuration
  const [colWidths, setColWidths] = useState<Record<string, number>>({});

  const theadRef = useRef<HTMLTableSectionElement>(null);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  const {
    clonedContainerRef,
    clonedTheadRef,
    showCloned,
    containerStyle,
    colWidths: phantomColWidths,
    handleTableScroll
  } = useStickyHeader(tableContainerRef, theadRef);

  // Sync settings with Firebase
  useEffect(() => {
    const unsubscribe = listenToLiveSheetSettings(layoutKey, (settings) => {
      if (settings) {
        setHiddenColumns(new Set(settings.hiddenColumns || []));
        setFrozenColumns(new Set(settings.frozenColumns || []));
      } else {
        setHiddenColumns(new Set());
        // Default freeze logic if no settings found
        const defaults = new Set<string>();
        if (source === 'SWAB') { defaults.add('CONTROL #'); defaults.add('SAMPLE'); }
        else if (source === 'WATER') { defaults.add('CONTROL #'); defaults.add('WATER SOURCE'); }
        else if (source === 'RM,FG,SFG') { defaults.add('CONTROL #'); defaults.add('BATCH #'); }
        else { defaults.add('CONTROL #'); }
        setFrozenColumns(defaults);
      }
    });
    return () => unsubscribe();
  }, [layoutKey]);

  const toggleColumnSetting = async (col: string, type: 'hidden' | 'frozen') => {
    let newHidden = new Set(hiddenColumns);
    let newFrozen = new Set(frozenColumns);

    if (type === 'hidden') {
      if (newHidden.has(col)) newHidden.delete(col);
      else newHidden.add(col);
      setHiddenColumns(newHidden); // Optimistic UI
    } else {
      if (newFrozen.has(col)) newFrozen.delete(col);
      else newFrozen.add(col);
      setFrozenColumns(newFrozen); // Optimistic UI
    }

    try {
      await saveLiveSheetSettings(layoutKey, {
        hiddenColumns: Array.from(newHidden),
        frozenColumns: Array.from(newFrozen)
      });
    } catch (e) {
      console.error("Failed to save settings", e);
    }
  };

  const isOnline = useOnlineStatus();

  const loadData = useCallback(async (tabId: string) => {
    if (!isOnline) {
      setError('You are currently offline.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const settings = getSettings();
      if (!settings.spreadsheetId) {
        throw new Error('Google Spreadsheet ID is not configured in Settings.');
      }
      
      const [response, schemaHeaders] = await Promise.all([
        fetch(`/api/sheet-data?sheetId=${settings.spreadsheetId}&tab=${encodeURIComponent(tabId)}`),
        fetchSheetSchema(tabId)
      ]);
      
      if (!response.ok) throw new Error(await response.text());
      const rows = await response.json();
      
      setData(rows || []);
      setHeaders(schemaHeaders.filter(h => h && h.trim() !== ''));
    } catch (err: any) {
      setError(err.message || 'Failed to fetch data from Google Sheets.');
    } finally {
      setLoading(false);
    }
  }, [isOnline]);

  useEffect(() => {
    loadData(activeTab);
  }, [activeTab, loadData]);

  // Measure column widths for sticky positioning
  useEffect(() => {
    if (theadRef.current && headers.length > 0 && data.length > 0) {
      const timer = setTimeout(() => {
        if (!theadRef.current) return;
        const ths = Array.from(theadRef.current.querySelectorAll('th'));
        const newWidths: Record<string, number> = {};
        
        if (ths.length > 0) {
          newWidths['__row'] = (ths[0] as HTMLElement).offsetWidth;
          // Note: visibleColumns should be mapped carefully. Since we only render visible columns, 
          // ths[1] corresponds to visibleColumns[0].
          let thIndex = 1;
          headers.forEach((col) => {
            if (!hiddenColumns.has(col)) {
              const th = ths[thIndex];
              if (th) newWidths[col] = (th as HTMLElement).offsetWidth;
              thIndex++;
            }
          });
          setColWidths(newWidths);
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [headers, data, currentPage, sortConfig, hiddenColumns]);

  // Reset page when tab or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, debouncedSearchQuery]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (lastAuthTime > 0 && Date.now() - lastAuthTime > PASSWORD_VALIDITY_MS) {
        setLastAuthTime(0);
        localStorage.removeItem('supabaseEditorAuthTime');
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [lastAuthTime]);

  const handleCellDoubleClick = (id: string, field: string, currentValue: any) => {
    if (Date.now() - lastAuthTime < PASSWORD_VALIDITY_MS) {
      setEditValue(String(currentValue || ''));
      setEditingCell({ id, field });
    } else {
      setPasswordPromptVisible(true);
      setPasswordError('');
      setPasswordInput('');
    }
  };

  const submitPassword = () => {
    if (passwordInput === EDITOR_PASSWORD) {
      const now = Date.now();
      setLastAuthTime(now);
      localStorage.setItem('supabaseEditorAuthTime', now.toString());
      setPasswordPromptVisible(false);
    } else {
      setPasswordError('Invalid password');
    }
  };

  const saveCellEdit = async () => {
    if (!editingCell) return;
    
    if (Date.now() - lastAuthTime > PASSWORD_VALIDITY_MS) {
      setEditingCell(null);
      setPasswordPromptVisible(true);
      return;
    }

    const { id, field } = editingCell;
    setSavingId(id);
    
    try {
      const rowToEdit = data.find(r => String(r._rowIndex) === String(id));
      if (!rowToEdit) throw new Error('Row not found');

      const controlCol = Object.keys(rowToEdit).find(k => k.toUpperCase().includes('CONTROL'));
      const controlNumber = controlCol ? rowToEdit[controlCol] : '';

      const updatePayload = {
        _rowIndex: id,
        [field]: editValue
      };

      const result = await updateSheetRow(activeTab, controlNumber, updatePayload);
      
      if (!result.success) throw new Error(result.error);
      
      setData(prev => prev.map(row => String(row._rowIndex) === String(id) ? { ...row, [field]: editValue } : row));
      setEditingCell(null);
    } catch (err: any) {
      alert(`Error saving: ${err.message}`);
    } finally {
      setSavingId(null);
    }
  };

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    } else if (sortConfig.key === key && sortConfig.direction === 'desc') {
      setSortConfig({ key: '_rowIndex', direction: 'desc' });
      return;
    }
    setSortConfig({ key, direction });
  };

  const filteredData = useMemo(() => {
    return data.filter(row => {
      const query = debouncedSearchQuery.toLowerCase();
      if (!query) return true;
      const rowValues = Object.values(row)
        .filter(v => typeof v === 'string' || typeof v === 'number')
        .join(' ')
        .toLowerCase();
      return rowValues.includes(query);
    });
  }, [data, debouncedSearchQuery]);

  const sortedData = useMemo(() => {
    let sortableItems = [...filteredData];
    if (sortConfig.key) {
      sortableItems.sort((a, b) => {
        let aVal = a[sortConfig.key];
        let bVal = b[sortConfig.key];
        
        if (typeof aVal === 'string') aVal = aVal.toLowerCase();
        if (typeof bVal === 'string') bVal = bVal.toLowerCase();
        
        if (!isNaN(Number(aVal)) && !isNaN(Number(bVal)) && aVal !== '' && bVal !== '') {
          aVal = Number(aVal);
          bVal = Number(bVal);
        }

        if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return sortableItems;
  }, [filteredData, sortConfig]);

  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return sortedData.slice(start, start + rowsPerPage);
  }, [sortedData, currentPage, rowsPerPage]);

  const dynamicColumns = useMemo(() => headers.filter(h => !hiddenColumns.has(h)), [headers, hiddenColumns]);

  const frozenLeftOffsets = useMemo(() => {
    const offsets: Record<string, number> = {};
    let currentLeft = 0;
    
    offsets['__row'] = currentLeft;
    currentLeft += colWidths['__row'] || 0; 

    dynamicColumns.forEach((col) => {
      if (frozenColumns.has(col)) {
        offsets[col] = currentLeft;
        currentLeft += colWidths[col] || 0;
      }
    });
    return offsets;
  }, [dynamicColumns, colWidths, frozenColumns]);

  return (
    <div className="ul-page-live min-h-screen bg-transparent flex flex-col">
      <Header title="Live sheet" />
      
      <div className="lab-page-content px-4 lg:px-8 max-w-full mx-auto flex-1 flex flex-col pb-8 pt-4 space-y-4">
        <PageIntro title="Your live lab records" description="Search, sort, and review sheet records. Editing remains protected." kind="molecule" />
        
        {/* Tabs & Controls Bar */}
        <div className="ul-page-live__bar p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
            {SOURCES.map(({ name, label }) => (
              <button
                key={name}
                onClick={() => setSource(name)}
                className="ul-chip px-4 py-2 text-xs font-bold whitespace-nowrap" aria-pressed={source === name}
              >
                {label} {year}
              </button>
            ))}
            <SheetYearSelect value={year} onChange={setYear} />
          </div>

          <div className="flex items-center gap-3">
            
            {/* Columns Hide/Unhide */}
            <div className="relative hidden lg:block">
              <button
                onClick={() => setShowColumnHider(!showColumnHider)}
                className="ul-btn ul-btn--secondary gap-2 px-3 text-xs font-bold"
                title="Hide or unhide columns"
              >
                <Columns className="w-4 h-4 text-[var(--text-muted)]" />
                Columns
              </button>
              
              <AnimatePresence>
                {showColumnHider && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowColumnHider(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={{ duration: 0.15 }}
                      className="ul-popover absolute right-0 top-full mt-2 w-56 z-50 overflow-hidden flex flex-col"
                    >
                      <div className="p-3 border-b border-[var(--border-subtle)]">
                        <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">Column Settings</h4>
                      </div>
                      <div className="max-h-64 overflow-y-auto p-2 custom-scrollbar">
                        {headers.map(col => (
                          <div key={col} className="flex items-center justify-between px-2 py-1.5 hover:bg-[var(--bg-hover)] rounded-lg">
                            <span className="text-xs font-medium text-[var(--text-secondary)] truncate mr-2" title={col}>{col}</span>
                            <div className="flex items-center gap-3 shrink-0">
                              <label className="flex items-center gap-1 cursor-pointer" title="Freeze Column">
                                <Pin className={`w-3.5 h-3.5 ${frozenColumns.has(col) ? 'text-[var(--accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`} />
                                <input
                                  type="checkbox"
                                  checked={frozenColumns.has(col)}
                                  onChange={() => toggleColumnSetting(col, 'frozen')}
                                  className="sr-only"
                                />
                              </label>
                              <label className="flex items-center gap-1 cursor-pointer" title="Visible Column">
                                {hiddenColumns.has(col) ? (
                                  <EyeOff className="w-3.5 h-3.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5 text-[var(--accent)]" />
                                )}
                                <input
                                  type="checkbox"
                                  checked={!hiddenColumns.has(col)}
                                  onChange={() => toggleColumnSetting(col, 'hidden')}
                                  className="sr-only"
                                />
                              </label>
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder="Search any field..."
                aria-label="Search live sheet records"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="ul-page-live__search w-full lg:w-48"
              />
            </div>
            <button 
              onClick={() => loadData(activeTab)}
              className="ul-icon-btn"
              title="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            
            {Date.now() - lastAuthTime < PASSWORD_VALIDITY_MS && (
              <div className="ul-badge ul-badge--accent whitespace-nowrap">
                <Key className="w-3.5 h-3.5" /> Editor Active
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="ul-alert shrink-0">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        {/* CLONED HEADER FOR WINDOW SCROLL */}
        {showCloned && createPortal(
          <div 
            ref={clonedContainerRef}
            className="ul-page-live ul-page-live__clone fixed top-0 z-40 overflow-hidden shadow-md hidden lg:block"
            style={{ left: containerStyle.left, width: containerStyle.width }}
          >
            <div className="w-full min-w-max relative">
              <table className="ul-table w-full text-left border-collapse whitespace-nowrap min-w-max">
                <thead ref={clonedTheadRef} className="shadow-sm">
                  <tr>
                    <th 
                      className="select-none"
                      style={{ position: 'sticky', left: frozenLeftOffsets['__row'], zIndex: 30, ...(phantomColWidths[0] ? { width: phantomColWidths[0], minWidth: phantomColWidths[0], maxWidth: phantomColWidths[0], boxSizing: 'border-box' } : {}) }}
                      onClick={() => handleSort('_rowIndex')}
                    >
                      <div className="flex items-center justify-between">
                        <span>Row</span>
                        {sortConfig.key === '_rowIndex' && (
                          sortConfig.direction === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                        )}
                      </div>
                    </th>
                    {dynamicColumns.map((col, index) => {
                      const frozen = frozenColumns.has(col);
                      return (
                        <th 
                          key={col} 
                          className="max-w-[200px]" 
                          title={col}
                          style={{ ...(frozen ? { position: 'sticky', left: frozenLeftOffsets[col], zIndex: 30 } : {}), ...(phantomColWidths[index + 1] ? { width: phantomColWidths[index + 1], minWidth: phantomColWidths[index + 1], maxWidth: phantomColWidths[index + 1], boxSizing: 'border-box' } : {}) }}
                          onClick={() => handleSort(col)}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate">{col}</span>
                            {sortConfig.key === col && (
                              sortConfig.direction === 'asc' ? <ArrowUp className="w-3 h-3 shrink-0" /> : <ArrowDown className="w-3 h-3 shrink-0" />
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
              </table>
            </div>
          </div>
        , document.body)}

        {/* Spreadsheet Data Grid */}
        <div 
          ref={tableContainerRef}
          onScroll={handleTableScroll}
          className="ul-page-live__grid flex flex-col relative w-full overflow-x-auto custom-scrollbar mb-6"
        >
          
          {/* MOBILE CARD VIEW (< lg) */}
          <div className="p-4 lg:hidden space-y-4">
            {loading && data.length === 0 ? (
               <div className="py-12 text-center text-[var(--text-muted)]">
                 <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-[var(--accent)]" />
                 <p className="font-medium">Loading Google Sheets data...</p>
               </div>
            ) : paginatedData.length === 0 ? (
               <div className="py-12 text-center">
                 <p className="font-medium text-[var(--text-secondary)]">No records found.</p>
               </div>
            ) : (
              paginatedData.map((row) => {
                const isExpanded = expandedCardId === String(row._rowIndex);
                const visibleFields = dynamicColumns.filter(col => row[col] && String(row[col]).trim() !== '');

                const findValue = (labelMatches: string[]) => {
                  const col = visibleFields.find(c => labelMatches.some(l => c.toUpperCase().includes(l)));
                  return col ? { col, val: row[col] } : null;
                };

                // Summary fields for unexpanded header
                const controlField = findValue(['CONTROL']);
                const batchField = findValue(['BATCH']);
                const sampleNameField = findValue(['SAMPLE']);
                const analyzedByField = findValue(['ANALYZED BY']);
                const statusField = findValue(['STATUS']);

                const isWaterOrRM = source === 'WATER' || source === 'RM,FG,SFG';

                return (
                  <div 
                    key={row._rowIndex} 
                    className="ul-page-live__card"
                  >
                    <div 
                      className="ul-page-live__card-head"
                      role="button" tabIndex={0} aria-expanded={isExpanded} aria-label={`Show record ${controlField ? String(controlField.val || row._rowIndex) : row._rowIndex}`}
                      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setExpandedCardId(isExpanded ? null : String(row._rowIndex)); } }}
                      onClick={() => setExpandedCardId(isExpanded ? null : String(row._rowIndex))}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <span className="ul-page-live__rownum">
                            #{row._rowIndex}
                          </span>
                          <span className="font-bold text-sm text-[var(--text-primary)]">
                            {controlField ? String(controlField.val || '-') : `Row ${row._rowIndex}`}
                          </span>
                        </div>
                        <div>
                          {isExpanded ? <ArrowUp className="w-4 h-4 text-[var(--text-muted)]" /> : <ArrowDown className="w-4 h-4 text-[var(--text-muted)]" />}
                        </div>
                      </div>
                      
                      {!isExpanded && (
                        <div className="grid grid-cols-2 gap-3 mt-4 border-t border-[var(--border-subtle)] pt-3">
                          <div className="col-span-2"><span className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider block mb-0.5">Status</span><span className="text-xs font-medium text-[var(--text-primary)]">{statusField ? String(statusField.val || 'Unspecified') : 'Unspecified'}</span></div>
                          <div>
                            <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider block mb-0.5">Batch #</span>
                            <span className="text-xs font-medium text-[var(--text-primary)] truncate block">{batchField ? String(batchField.val || '-') : '-'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider block mb-0.5">Sample Name</span>
                            <span className="text-xs font-medium text-[var(--text-primary)] truncate block">{sampleNameField ? String(sampleNameField.val || '-') : '-'}</span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider block mb-0.5">Analyzed By</span>
                            <span className="text-xs font-medium text-[var(--text-primary)] truncate block">{analyzedByField ? String(analyzedByField.val || '-') : '-'}</span>
                          </div>
                        </div>
                      )}
                    </div>

                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="border-t border-[var(--border-subtle)] bg-[var(--bg-app)]/50 overflow-hidden"
                        >
                          <div className="p-4">
                            {isWaterOrRM ? (
                              <div className="relative">
                                {/* Detailed Block Layout for WATER/RM */}
                                {(() => {
                                  const renderFieldRow = (label: string, fieldSearch: string[]) => {
                                    const field = findValue(fieldSearch);
                                    const val = field ? field.val : '';
                                    const colName = field ? field.col : label;
                                    const isEditingThis = editingCell?.id === String(row._rowIndex) && editingCell?.field === colName;

                                    return (
                                      <div className="flex flex-col mb-3">
                                        <span className="text-[10px] font-bold text-[var(--text-muted)] mb-1 uppercase tracking-wider">{label}</span>
                                        {isEditingThis ? (
                                          <div className="relative">
                                            <input 
                                              autoFocus
                                              className="ul-field ul-page-live__edit"
                                              value={editValue}
                                              onChange={e => setEditValue(e.target.value)}
                                              onBlur={saveCellEdit}
                                              onKeyDown={e => { if (e.key === 'Enter') saveCellEdit(); else if (e.key === 'Escape') setEditingCell(null); }}
                                            />
                                            {savingId === String(row._rowIndex) && <RefreshCw className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-[var(--accent)]" />}
                                          </div>
                                        ) : (
                                          <div 
                                            className={`text-sm font-bold text-[var(--text-primary)] break-words cursor-pointer p-1.5 -ml-1.5 rounded-lg hover:bg-[var(--bg-hover)] transition-colors active:bg-[var(--bg-hover)] ${val ? '' : 'text-[var(--text-muted)] italic'}`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              if (field) handleCellDoubleClick(String(row._rowIndex), colName, val);
                                            }}
                                          >
                                            {String(val || '-')}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  };

                                  const dateRecField = findValue(['DATE REC', 'DATE SAMPLED', 'DATE SWABBED']);
                                  const timeField = findValue(['TIME']);

                                  return (
                                    <>
                                      {renderFieldRow('CONTROL #', ['CONTROL'])}
                                      {renderFieldRow('BATCH#', ['BATCH'])}
                                      {renderFieldRow('TYPE', ['TYPE', 'CATEGORY'])}
                                      {renderFieldRow('SAMPLE NAME', ['SAMPLE'])}
                                      {renderFieldRow('UNIT', ['UNIT', 'VOL', 'WT'])}
                                      
                                      <div className="flex items-start gap-4 mb-3">
                                        <div className="flex-1">
                                          <span className="text-[10px] font-bold text-[var(--text-muted)] mb-1 uppercase tracking-wider block">DATE RECEIVED/SAMPLED/SWABBED</span>
                                          {dateRecField && (
                                            editingCell?.id === String(row._rowIndex) && editingCell?.field === dateRecField.col ? (
                                              <div className="relative">
                                                <input 
                                                  autoFocus
                                                  className="ul-field ul-page-live__edit"
                                                  value={editValue}
                                                  onChange={e => setEditValue(e.target.value)}
                                                  onBlur={saveCellEdit}
                                                  onKeyDown={e => { if (e.key === 'Enter') saveCellEdit(); else if (e.key === 'Escape') setEditingCell(null); }}
                                                />
                                                {savingId === String(row._rowIndex) && <RefreshCw className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-[var(--accent)]" />}
                                              </div>
                                            ) : (
                                              <div 
                                                className={`text-sm font-bold text-[var(--text-primary)] break-words cursor-pointer p-1.5 -ml-1.5 rounded-lg hover:bg-[var(--bg-hover)] transition-colors active:bg-[var(--bg-hover)] ${dateRecField.val ? '' : 'text-[var(--text-muted)] italic'}`}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleCellDoubleClick(String(row._rowIndex), dateRecField.col, dateRecField.val);
                                                }}
                                              >
                                                {String(dateRecField.val || '-')}
                                              </div>
                                            )
                                          )}
                                        </div>
                                        <div className="w-24 shrink-0">
                                          <span className="text-[10px] font-bold text-[var(--text-muted)] mb-1 uppercase tracking-wider block">TIME</span>
                                          {timeField && (
                                            editingCell?.id === String(row._rowIndex) && editingCell?.field === timeField.col ? (
                                              <div className="relative">
                                                <input 
                                                  autoFocus
                                                  className="ul-field ul-page-live__edit"
                                                  value={editValue}
                                                  onChange={e => setEditValue(e.target.value)}
                                                  onBlur={saveCellEdit}
                                                  onKeyDown={e => { if (e.key === 'Enter') saveCellEdit(); else if (e.key === 'Escape') setEditingCell(null); }}
                                                />
                                              </div>
                                            ) : (
                                              <div 
                                                className={`text-sm font-bold text-[var(--text-primary)] break-words cursor-pointer p-1.5 -ml-1.5 rounded-lg hover:bg-[var(--bg-hover)] transition-colors active:bg-[var(--bg-hover)] ${timeField.val ? '' : 'text-[var(--text-muted)] italic'}`}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleCellDoubleClick(String(row._rowIndex), timeField.col, timeField.val);
                                                }}
                                              >
                                                {String(timeField.val || '-')}
                                              </div>
                                            )
                                          )}
                                        </div>
                                      </div>

                                      {renderFieldRow('DATE ANALYZED', ['DATE ANALYZED'])}
                                      {renderFieldRow('ANALYZED BY', ['ANALYZED BY'])}
                                      {renderFieldRow('STATUS', ['STATUS', 'REMARKS'])}

                                      {/* Show any remaining fields not covered above */}
                                      {(() => {
                                        const usedLabels = ['CONTROL', 'BATCH', 'TYPE', 'CATEGORY', 'SAMPLE', 'UNIT', 'VOL', 'WT', 'DATE REC', 'DATE SAMPLED', 'DATE SWABBED', 'TIME', 'DATE ANALYZED', 'ANALYZED BY', 'STATUS', 'REMARKS'];
                                        const remainingFields = visibleFields.filter(col => !usedLabels.some(l => col.toUpperCase().includes(l)));
                                        if (remainingFields.length === 0) return null;
                                        
                                        return (
                                          <div className="mt-4 pt-4 border-t border-[var(--border-subtle)]">
                                            <h4 className="text-[10px] font-bold text-[var(--text-muted)] mb-3 uppercase tracking-wider">Other Fields</h4>
                                            <div className="grid grid-cols-1 gap-y-3">
                                              {remainingFields.map(col => {
                                                const cellValue = row[col];
                                                const isEditingThis = editingCell?.id === String(row._rowIndex) && editingCell?.field === col;
                                                return (
                                                  <div key={col} className="flex flex-col">
                                                    <span className="text-[10px] uppercase font-bold text-[var(--text-muted)] mb-1">{col}</span>
                                                    {isEditingThis ? (
                                                      <div className="relative">
                                                        <input 
                                                          autoFocus
                                                          className="ul-field ul-page-live__edit"
                                                          value={editValue}
                                                          onChange={e => setEditValue(e.target.value)}
                                                          onBlur={saveCellEdit}
                                                          onKeyDown={e => { if (e.key === 'Enter') saveCellEdit(); else if (e.key === 'Escape') setEditingCell(null); }}
                                                        />
                                                        {savingId === String(row._rowIndex) && <RefreshCw className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-[var(--accent)]" />}
                                                      </div>
                                                    ) : (
                                                      <div 
                                                        className="text-sm font-medium text-[var(--text-primary)] break-words cursor-pointer p-1.5 -ml-1.5 rounded-lg hover:bg-[var(--bg-hover)] transition-colors active:bg-[var(--bg-hover)]"
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          handleCellDoubleClick(String(row._rowIndex), col, cellValue);
                                                        }}
                                                      >
                                                        {String(cellValue)}
                                                      </div>
                                                    )}
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        );
                                      })()}
                                    </>
                                  );
                                })()}
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 gap-y-3">
                                {/* Default layout for ENVI and AIR */}
                                {visibleFields.map(col => {
                                  const cellValue = row[col];
                                  const isEditingThis = editingCell?.id === String(row._rowIndex) && editingCell?.field === col;
                                  
                                  return (
                                    <div key={col} className="flex flex-col">
                                      <span className="text-[10px] uppercase font-bold text-[var(--text-muted)] mb-1">{col}</span>
                                      {isEditingThis ? (
                                        <div className="relative">
                                          <input 
                                            autoFocus
                                            className="ul-field ul-page-live__edit"
                                            value={editValue}
                                            onChange={e => setEditValue(e.target.value)}
                                            onBlur={saveCellEdit}
                                            onKeyDown={e => { if (e.key === 'Enter') saveCellEdit(); else if (e.key === 'Escape') setEditingCell(null); }}
                                          />
                                          {savingId === String(row._rowIndex) && <RefreshCw className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-[var(--accent)]" />}
                                        </div>
                                      ) : (
                                        <div 
                                          className="text-sm font-medium text-[var(--text-primary)] break-words cursor-pointer p-1.5 -ml-1.5 rounded-lg hover:bg-[var(--bg-hover)] transition-colors active:bg-[var(--bg-hover)]"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleCellDoubleClick(String(row._rowIndex), col, cellValue);
                                          }}
                                        >
                                          {String(cellValue)}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })
            )}
          </div>

          {/* DESKTOP TABLE VIEW (>= lg) */}
          <div className="hidden lg:block w-full min-w-max relative">
            <table className="ul-table w-full text-left border-collapse whitespace-nowrap">
              <thead ref={theadRef} className="sticky top-0 z-30 shadow-sm after:content-[''] after:absolute after:bottom-0 after:left-0 after:right-0 after:border-b after:border-[var(--border-subtle)]">
                <tr>
                  <th 
                    className="select-none"
                    style={{ position: 'sticky', left: frozenLeftOffsets['__row'], zIndex: 30 }}
                    onClick={() => handleSort('_rowIndex')}
                  >
                    <div className="flex items-center justify-between">
                      <span>Row</span>
                      {sortConfig.key === '_rowIndex' && (
                        sortConfig.direction === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                      )}
                    </div>
                  </th>
                  {dynamicColumns.map((col, index) => {
                    const frozen = frozenColumns.has(col);
                    return (
                      <th 
                        key={col} 
                        className="max-w-[200px]" 
                        title={col}
                        style={frozen ? { position: 'sticky', left: frozenLeftOffsets[col], zIndex: 30 } : {}}
                        onClick={() => handleSort(col)}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">{col}</span>
                          {sortConfig.key === col && (
                            sortConfig.direction === 'asc' ? <ArrowUp className="w-3 h-3 shrink-0" /> : <ArrowDown className="w-3 h-3 shrink-0" />
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-primary)] bg-[var(--bg-app)] relative z-0">
                {loading && data.length === 0 ? (
                  <tr>
                    <td colSpan={dynamicColumns.length + 1} className="px-4 py-12 text-center text-[var(--text-muted)]">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-[var(--accent)]" />
                      <p className="font-medium">Loading Google Sheets data...</p>
                    </td>
                  </tr>
                ) : paginatedData.length === 0 ? (
                  <tr>
                    <td colSpan={dynamicColumns.length + 1} className="px-4 py-12 text-center">
                      <p className="font-medium text-[var(--text-secondary)]">No records found.</p>
                    </td>
                  </tr>
                ) : (
                  paginatedData.map((row) => {
                    const isSelected = expandedCardId === String(row._rowIndex);
                    return (
                      <tr 
                        key={row._rowIndex} 
                        onClick={() => setExpandedCardId(isSelected ? null : String(row._rowIndex))}
                        className={`group cursor-pointer ${isSelected ? 'ul-table__row--selected' : ''}`}
                      >
                        
                        <td 
                          className="ul-table__rownum"
                          style={{ position: 'sticky', left: frozenLeftOffsets['__row'], zIndex: 10 }}
                        >
                          {row._rowIndex}
                        </td>

                        {/* Dynamic Columns */}
                        {dynamicColumns.map((col, index) => {
                          const cellValue = row[col] || '';
                          const isEditingThis = editingCell?.id === String(row._rowIndex) && editingCell?.field === col;
                          const frozen = frozenColumns.has(col);
                          
                          
                          return (
                            <td 
                              key={col}
                              className={`cursor-cell relative max-w-[250px] ${isEditingThis ? 'p-0' : ''} ${frozen ? 'ul-table__sticky' : ''} ${/CONTROL/i.test(col) ? 'ul-table__control' : ''}`}
                              style={frozen ? { position: 'sticky', left: frozenLeftOffsets[col], zIndex: 10 } : {}}
                              onDoubleClick={(e) => { e.stopPropagation(); handleCellDoubleClick(String(row._rowIndex), col, cellValue); }}
                            >
                            {isEditingThis ? (
                              <input 
                                autoFocus
                                className="ul-field ul-page-live__edit h-full"
                                value={editValue}
                                onChange={e => setEditValue(e.target.value)}
                                onBlur={saveCellEdit}
                                onKeyDown={e => { if (e.key === 'Enter') saveCellEdit(); else if (e.key === 'Escape') setEditingCell(null); }}
                              />
                            ) : (
                              <span className="truncate block" title={String(cellValue)}>{String(cellValue)}</span>
                            )}
                            {savingId === String(row._rowIndex) && editingCell?.field === col && <RefreshCw className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 animate-spin text-[var(--accent)]" />}
                          </td>
                        );
                      })}
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          
          <Pagination
            currentPage={currentPage}
            totalRows={filteredData.length}
            rowsPerPage={rowsPerPage}
            onPageChange={setCurrentPage}
            onRowsPerPageChange={(val) => { setRowsPerPage(val); setCurrentPage(1); }}
          />
        </div>
      </div>

      {/* Password Prompt Modal */}
      <AnimatePresence>
        {passwordPromptVisible && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="ul-backdrop ul-dialog-layer fixed inset-0 z-50 flex items-center justify-center"
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              ref={dialogRef} role="dialog" aria-modal="true" aria-label="Unlock editor"
              className="ul-dialog max-w-sm w-full"
            >
              <div className="p-5 border-b border-[var(--border-subtle)] flex items-center gap-4">
                <div className="ul-page-live__shield">
                  <Shield className="w-6 h-6 text-[var(--accent)]" />
                </div>
                <div>
                  <h3 className="ul-page-live__dialog-title">Authentication</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">Enter password to edit live data</p>
                </div>
              </div>
              <div className="p-5 space-y-4">
                {passwordError && (
                  <div className="ul-alert p-3 text-xs font-bold">
                    <AlertCircle className="w-4 h-4" />
                    {passwordError}
                  </div>
                )}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">Editor Password</label>
                  <input
                    type="password"
                    aria-label="Editor password"
                    autoFocus
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && submitPassword()}
                    className="ul-field w-full"
                    placeholder="Enter password..."
                  />
                  <p className="text-[10px] text-[var(--text-muted)] font-medium">Session remains active for 5 minutes.</p>
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <button 
                    onClick={() => setPasswordPromptVisible(false)}
                    className="ul-btn ul-btn--secondary flex-1"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={submitPassword}
                    className="ul-btn ul-btn--primary flex-1 gap-2"
                  >
                    <Check className="w-4 h-4" />
                    Authenticate
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
