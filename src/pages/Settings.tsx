import PageIntro from '../components/ui/PageIntro';
import DriveDestination from '../components/settings/DriveDestination';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Save, Wifi, WifiOff, Trash2, Lock, Unlock, ShieldCheck, LogOut, RefreshCw, AlertTriangle, CheckCircle2, Table2, ChevronDown } from 'lucide-react';
import PersonnelEditor from '../components/settings/PersonnelEditor';
import SheetPayloadEditor from '../components/settings/SheetPayloadEditor';
import SampleCatalogEditor from '../components/settings/SampleCatalogEditor';
import Header from '../components/Layout/Header';
import TextInput from '../components/ui/TextInput';
import Button from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import { getSettings, saveSettings, saveSheetPreference, listenToSheetPreference } from '../utils/auth';
import { fetchHistoryFromSheet } from '../utils/api';
import { clearHistory, clearQueue, importHistoryBatch } from '../utils/db';
import { SPREADSHEETS } from '../data/constants';
import { getSheetTabName } from '../utils/sheetMapping';
import { useTheme } from '../hooks/useTheme';
import { useWorkspaceMotion } from '../motion';

export default function Settings({ onLogout }: { onLogout?: () => void }) {
  const { theme, setTheme } = useTheme();
  const { enabled: motionEnabled, setMotion } = useWorkspaceMotion();
  const [settings, setSettings] = useState(getSettings());
  const [isLocked, setIsLocked] = useState(true);
  const [catalogOpened, setCatalogOpened] = useState(false);
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [isSyncing, setIsSyncing] = useState(false);
  const [password, setPassword] = useState('');
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const today = new Date().toISOString().split('T')[0];

  const ADMIN_PASSWORD = 'uqRaRrb4rc7!';

  useEffect(() => { setSettings(getSettings()); }, []);

  useEffect(() => {
    const unsubscribe = listenToSheetPreference((spreadsheetId) => {
      setSettings((prev: any) => ({ ...prev, spreadsheetId }));
    });
    return () => unsubscribe();
  }, []);

  const handleUnlock = () => {
    if (password === ADMIN_PASSWORD) {
      setIsLocked(false);
      setShowPasswordPrompt(false);
      setPassword('');
      showToast('success', 'Unlocked', 'Administrative settings are now editable');
    } else {
      showToast('error', 'Incorrect Password', 'Access denied');
    }
  };

  const handleSave = () => {
    saveSettings({ spreadsheetId: settings.spreadsheetId });
    showToast('success', 'Spreadsheet saved');
  };

  const handleClearData = async () => {
    await clearHistory();
    await clearQueue();
    showToast('info', 'Data Cleared', 'All local data has been removed');
  };

  return (
    <div>
      <Header theme={theme} onSetTheme={setTheme} title="Settings" />
      <div className="lab-page-content ul-page-settings">
        <PageIntro title="Workspace settings" description="Manage appearance, personnel, connectivity, and protected administrative tools." kind="molecule" />
        <DriveDestination />
        
        {/* Header with Lock Status */}
        <div className="ul-settings-head">
          <div>
            <h2 className="ul-settings-title">Settings</h2>
            <p className="ul-settings-help">Manage app configuration and connectivity</p>
          </div>
          <button
            onClick={() => isLocked ? setShowPasswordPrompt(true) : setIsLocked(true)}
            className={`ul-btn ${isLocked ? 'ul-btn--secondary' : 'ul-btn--primary'} self-start sm:self-auto`}
          >
            {isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            <span className="text-sm font-bold uppercase tracking-wider">
              {isLocked ? 'Protected' : 'Unlocked'}
            </span>
          </button>
        </div>

        <AnimatePresence>
          {showPasswordPrompt && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="ul-settings-panel ul-settings-prompt"
            >
              <div className="ul-settings-prompt__head">
                <div className="ul-settings-prompt__icon">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="ul-settings-label">Admin Verification Required</h3>
                  <p className="ul-settings-help">Enter password to modify core configuration</p>
                </div>
              </div>
              <div className="ul-settings-prompt__form">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password..."
                  aria-label="Admin password"
                  className="ul-field flex-1"
                  autoFocus
                  onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
                />
                <button onClick={handleUnlock} className="ul-btn ul-btn--primary">
                  Verify
                </button>
                <button onClick={() => setShowPasswordPrompt(false)} className="ul-btn ul-btn--ghost">
                  Cancel
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="ul-settings-stack">
          {/* Sheet ID */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="ul-settings-section">
            <h3 className="ul-settings-heading">Google Sheet {isLocked && <Lock className="w-4 h-4" />}</h3>
            <div className="ul-settings-panel">
            <div className="ul-settings-row">
              <div>
                <span className="ul-settings-label">Destination</span>
                <p className="ul-settings-help">Where Sample Logger writes new entries.</p>
              </div>
              <div className="ul-settings-control">
            
            <div className={isLocked ? 'opacity-60 pointer-events-none grayscale-[0.5]' : ''}>
              <div className="ul-segmented" role="group" aria-label="Spreadsheet preset">
                <button
                  type="button"
                  aria-pressed={settings.spreadsheetId === SPREADSHEETS.practice}
                  onClick={() => { setSettings({ ...settings, spreadsheetId: SPREADSHEETS.practice }); saveSheetPreference(SPREADSHEETS.practice); }}
                  className="ul-segmented__option"
                >
                  Practice Sheet
                </button>
                <button
                  type="button"
                  aria-pressed={settings.spreadsheetId === SPREADSHEETS.official}
                  onClick={() => { setSettings({ ...settings, spreadsheetId: SPREADSHEETS.official }); saveSheetPreference(SPREADSHEETS.official); }}
                  className="ul-segmented__option"
                >
                  Official Sheet
                </button>
              </div>

              <div>
                <TextInput label="Custom Spreadsheet ID" value={settings.spreadsheetId} onChange={(v) => setSettings({ ...settings, spreadsheetId: v })} />
                <p className="ul-settings-help">
                  Currently using: {settings.spreadsheetId === SPREADSHEETS.practice ? 'Practice Mode' : settings.spreadsheetId === SPREADSHEETS.official ? 'Production Mode' : 'Custom ID'}
                </p>
              </div>
            </div>
              <Button size="sm" icon={<Save className="w-4 h-4" />} disabled={isLocked} onClick={handleSave}>
                Save spreadsheet
              </Button>
              </div>
            </div>
            </div>
          </motion.div>

          <details className="ul-settings-panel"
            onToggle={event => { if (event.currentTarget.open) setCatalogOpened(true); }}>
            <summary className="ul-settings-summary">Sample Logger choices<ChevronDown className="w-4 h-4" /></summary>
            <div className="ul-settings-body">
              <p className="ul-settings-help">
                Manage the categories, equipment groups, and choices staff see in the four Sample Logger forms.
              </p>
              {catalogOpened && <SampleCatalogEditor />}
            </div>
          </details>

          <details className="ul-settings-panel">
            <summary className="ul-settings-summary">Google Sheets column mappings<ChevronDown className="w-4 h-4" /></summary>
            <div className="ul-settings-body">
              <p className="ul-settings-help">
                Edit what the Sample Logger sends to this spreadsheet. Saved mappings apply in this browser.
              </p>
              {isLocked ? (
                <Button size="sm" variant="secondary" onClick={() => setShowPasswordPrompt(true)}>Unlock settings</Button>
              ) : (
                <SheetPayloadEditor key={settings.spreadsheetId} spreadsheetId={settings.spreadsheetId} />
              )}
            </div>
          </details>

          {/* Personnel Editor */}
          <PersonnelEditor />

          {/* Motion preference: a single row, system reduced-motion still wins */}
          <div className="glass rounded-2xl border border-[var(--border-subtle)] overflow-hidden">
            <div className="p-6 flex items-center justify-between gap-6">
              <div className="min-w-0">
                <span id="interface-motion-label" className="block text-sm font-bold text-[var(--text-primary)]">Interface motion</span>
                <p id="interface-motion-help" className="text-xs text-[var(--text-muted)] mt-1">Animated route icons, login scene and transitions. Your system's reduced-motion setting always wins.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={motionEnabled}
                aria-labelledby="interface-motion-label"
                aria-describedby="interface-motion-help"
                onClick={() => setMotion(!motionEnabled)}
                className="motion-switch"
              />
            </div>
          </div>

          {/* Account Section */}
          <div className="ul-settings-section">
            <h3 className="ul-settings-heading">
              <LogOut className="w-4 h-4" />
              Account
            </h3>
            <div className="ul-settings-panel ul-settings-row">
              <div>
                <span className="ul-settings-label">Sign out</span>
                <p className="ul-settings-help">Sign out of your account on this device.</p>
              </div>
              <button
                className="ul-btn ul-btn--secondary ul-settings-action"
                onClick={() => {
                  if (onLogout) {
                    onLogout();
                  } else {
                    localStorage.removeItem('sample_logger_auth');
                    window.location.replace('/login');
                  }
                }}
              >
                <LogOut className="w-4 h-4" />
                Sign Out from Device
              </button>
            </div>
          </div>

          {/* Sync Utility */}
          <div className="ul-settings-section">
            <h3 className="ul-settings-heading">
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              Cloud Reconciliation
            </h3>
            <div className="ul-settings-panel ul-settings-row">
              <div>
                <span className="ul-settings-label">Reload from cloud</span>
                <p className="ul-settings-help">If your phone and PC are different, this will force a full reload from the cloud.</p>
              </div>
              <button
                onClick={async () => {
                  setIsSyncing(true);
                  try {
                    const updatedIds = await fetchHistoryFromSheet();
                    if (updatedIds.length > 0) {
                      showToast('success', 'Sync Complete!', `Synced ${updatedIds.length} items with cloud.`);
                    } else {
                      showToast('warning', 'No data found', 'No items in cloud.');
                    }
                  } catch (e) {
                    showToast('error', 'Sync failed', 'Check your connection.');
                  } finally {
                    setIsSyncing(false);
                  }
                }}
                disabled={isSyncing}
                className="ul-btn ul-btn--secondary ul-settings-action"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Syncing...' : 'Sync Everything Now'}
              </button>
            </div>
          </div>

          {/* Supabase Sync Utility */}
          <div className="ul-settings-section">
            <h3 className="ul-settings-heading">
              <Table2 className="w-4 h-4" />
              Supabase Database Sync
            </h3>
            <div className="ul-settings-panel ul-settings-row">
              <div>
                <span className="ul-settings-label">Force full resync</span>
                <p className="ul-settings-help">If your Supabase database is out of sync with Google Sheets (e.g. malformed data), this will force a full wipe and reload.</p>
              </div>
              <button
                onClick={async () => {
                  if (window.confirm('This will wipe all samples in Supabase and re-import them from the Google Sheet. Continue?')) {
                    setIsSyncing(true);
                    try {
                      const res = await fetch(`/api/sync-sheets-to-supabase?spreadsheetId=${settings.spreadsheetId}`);
                      if (!res.ok) throw new Error('Sync failed');
                      const data = await res.json();
                      showToast('success', 'Supabase Sync Complete!', `Synced ${data.totalSynced} items.`);
                    } catch (e: any) {
                      showToast('error', 'Sync failed', e.message || 'Check your connection.');
                    } finally {
                      setIsSyncing(false);
                    }
                  }
                }}
                disabled={isSyncing}
                className="ul-btn ul-btn--secondary ul-settings-action"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Syncing...' : 'Force Sync to Supabase'}
              </button>
            </div>
          </div>

          <div className="ul-settings-section ul-settings-danger">
            <h3 className="ul-settings-heading">
              <LogOut className="w-4 h-4" />
              Danger Zone
            </h3>
            <div className="ul-settings-panel ul-settings-row">
              <div>
                <span className="ul-settings-label">Clear local history</span>
                <p className="ul-settings-help">If you cleared your Google Sheet and want to wipe your app's local History tab to match, click here. This cannot be undone.</p>
              </div>
              <button
                onClick={() => {
                  if (window.confirm('Are you sure you want to delete all local history data?')) {
                    handleClearData();
                  }
                }}
                className="ul-btn ul-btn--danger ul-settings-action"
              >
                Clear Local History & Queue
              </button>
            </div>
          </div>

          <div className="text-center py-8">
            <p className="text-[10px] text-[var(--text-muted)] font-bold uppercase tracking-[0.2em]">
              Microbiology Lab Logger v2.5.0
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
