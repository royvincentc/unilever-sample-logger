import PageIntro from '../components/ui/PageIntro';
import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  FlaskConical,
  Clock,
  AlertCircle,
  CheckCircle2,
  CalendarDays,
  Droplets,
  Package,
  Filter,
  Send
} from 'lucide-react';
import MultiSelect from '../components/ui/MultiSelect';
import Header from '../components/Layout/Header';
import { useToast } from '../components/ui/Toast';
import { useTheme } from '../hooks/useTheme';
import { fetchActiveIncubationsFromSheet } from '../utils/api';

type IncubationCategory = 'Priority 1' | 'Priority 2' | 'Final';
type FilterTab = 'All' | 'Envi Swabs' | 'Water Samples' | 'Raw Materials' | 'Semi-Finished Goods (SFG)' | 'Finished Goods (FG)' | 'Air Monitoring';

interface IncubationTask {
  id: string;
  entryId: string;
  sampleName: string;
  controlNumber: string;
  sampleType: string;
  readingName: string;
  dueDate: Date;
  daysRemaining: number;
  status: 'due-today' | 'overdue' | 'upcoming';
  icon: any;
  colorClass: string;
  bgClass: string;
  category: IncubationCategory;
  filterTab: FilterTab;
  analyzedBy: string;
  batchNumber?: string;
  apc?: string;
  my?: string;
  indicativeRemarks?: string;
  time?: string;
  rawMatsType?: string;
  size?: string;
}

// Groups an already date-sorted list into due-date runs for the timeline.
function groupByDueDate(list: IncubationTask[]) {
  return list.reduce<{ key: string; label: string; items: IncubationTask[] }[]>((groups, task) => {
    const key = task.dueDate.toDateString();
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(task);
    else groups.push({ key, label: task.dueDate.toLocaleDateString(undefined, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }), items: [task] });
    return groups;
  }, []);
}

export default function Incubation() {
  const { theme, setTheme } = useTheme();
  const [tasks, setTasks] = useState<IncubationTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTab>('All');
  const [selectedAnalysts, setSelectedAnalysts] = useState<string[]>(['All']);
  const [reportDate, setReportDate] = useState<string>(() => {
    const d = new Date();
    return new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
  });
  const navigate = useNavigate();
  const { showToast } = useToast();

  const loadIncubations = useCallback(async () => {
    setLoading(true);
    try {
      const history = await fetchActiveIncubationsFromSheet();
      const [year, month, day] = reportDate.split('-').map(Number);
      const now = new Date(year, month - 1, day);
      // Normalize to start of day for accurate day differences
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

      const upcomingTasks: IncubationTask[] = [];

      history.forEach((entry) => {
        const baseDateStr = entry.dateAnalyzed || entry.dateSampled || entry.submittedAt;
        if (!baseDateStr) return;

        const baseDate = new Date(baseDateStr);
        if (isNaN(baseDate.getTime())) return;

        baseDate.setHours(0, 0, 0, 0);

        const addDays = (d: Date, days: number) => {
          const result = new Date(d);
          result.setDate(result.getDate() + days);
          return result;
        };

        const calculateStatus = (dueDate: Date) => {
          const diffTime = dueDate.getTime() - today.getTime();
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

          let status: 'due-today' | 'overdue' | 'upcoming' = 'upcoming';
          if (diffDays === 0) status = 'due-today';
          if (diffDays < 0) status = 'overdue';

          return { status, daysRemaining: diffDays };
        };

        const createTask = (
          readingName: string,
          daysToAdd: number,
          icon: any,
          colorClass: string,
          bgClass: string,
          category: IncubationCategory,
          filterTab: FilterTab
        ) => {
          const dueDate = addDays(baseDate, daysToAdd);
          const { status, daysRemaining } = calculateStatus(dueDate);

          // Notification logic: auto-clears >3 days past due
          if (daysRemaining < -3) return;

          upcomingTasks.push({
            id: `${entry.id}-${readingName}`,
            entryId: entry.id,
            sampleName: entry.sampleName || '',
            controlNumber: entry.controlNumber || '',
            sampleType: entry.sampleType || '',
            readingName,
            dueDate,
            daysRemaining,
            status,
            icon,
            colorClass,
            bgClass,
            category,
            filterTab,
            analyzedBy: entry.submittedBy || 'Unknown Analyst',
            batchNumber: entry.batchNumber,
            apc: entry.apc,
            my: entry.my,
            indicativeRemarks: entry.indicativeRemarks,
            time: entry.time,
            rawMatsType: entry.rawMatsType,
            size: entry.size
          });
        };

        // Identify Sample Type for Tabs and logic
        const sName = (entry.sampleName || '').toLowerCase();

        if (entry.sampleType === 'ENVI') {
          createTask('Final (2D)', 2, FlaskConical, 'ul-cat--envi', 'ul-cat--envi', 'Final', 'Envi Swabs');
        } else if (entry.sampleType === 'WATER') {
          createTask('Reading (14th)', 14, Droplets, 'ul-cat--water', 'ul-cat--water', 'Final', 'Water Samples');
        } else if (entry.sampleType === 'AIR') {
          // Leave it empty unless they specify.
        } else if (entry.sampleType === 'RawMats') {
          let filterTab: FilterTab = 'Raw Materials';
          if (entry.rawMatsType === 'FG' || entry.rawMatsType === 'CUC') filterTab = 'Finished Goods (FG)';
          if (entry.rawMatsType === 'SFG') filterTab = 'Semi-Finished Goods (SFG)';

          const isFabCon = sName.includes('fabcon') || sName.includes('fabric conditioner') || sName.includes('fabric');

          if (isFabCon) {
            createTask('Indicative (5D)', 5, Package, 'ul-cat--rm', 'ul-cat--rm', 'Priority 2', filterTab);
            createTask('Final (7D)', 7, Package, 'ul-cat--rm', 'ul-cat--rm', 'Final', filterTab);
          } else {
            // Surf Liquid, Raw Materials, and any others
            createTask('Indicative (3D)', 3, Package, 'ul-cat--rm', 'ul-cat--rm', 'Priority 1', filterTab);
            createTask('Final (7D)', 7, Package, 'ul-cat--rm', 'ul-cat--rm', 'Final', filterTab);
          }
        }
      });

      // Sort by due date (closest first)
      upcomingTasks.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
      setTasks(upcomingTasks);
    } catch (error) {
      console.error('Error loading incubations:', error);
      showToast('error', 'Error', 'Failed to load incubations');
    } finally {
      setLoading(false);
    }
  }, [showToast, reportDate]);

  useEffect(() => {
    loadIncubations();
  }, [loadIncubations]);

  const tabs: FilterTab[] = ['All', 'Envi Swabs', 'Water Samples', 'Raw Materials', 'Semi-Finished Goods (SFG)', 'Finished Goods (FG)', 'Air Monitoring'];

  // Categorized tasks for top panels (Only Due Today)
  const dueTodayBase = tasks.filter(t => t.status === 'due-today' && (activeTab === 'All' || t.filterTab === activeTab));

  const uniqueAnalysts = Array.from(new Set(dueTodayBase.map(t => t.analyzedBy))).sort();

  const dueTodayFiltered = dueTodayBase.filter(t =>
    selectedAnalysts.length === 0 || selectedAnalysts.includes('All') || selectedAnalysts.includes(t.analyzedBy)
  );

  const priority1 = dueTodayFiltered.filter(t => t.category === 'Priority 1');
  const priority2 = dueTodayFiltered.filter(t => t.category === 'Priority 2');
  const finals = dueTodayFiltered.filter(t => t.category === 'Final');

  // Bottom section: overdue and upcoming/all queues
  const filteredTasks = tasks.filter(t => activeTab === 'All' || t.filterTab === activeTab);
  const overdueTasks = filteredTasks.filter(t => t.status === 'overdue');
  const queueTasks = filteredTasks.filter(t => t.status !== 'overdue' && t.status !== 'due-today');

  const TaskCard = ({ task, isOverdue = false }: { task: IncubationTask, isOverdue?: boolean }) => {
    let badgeText: string = task.category;
    if (task.category === 'Priority 1') badgeText = 'Day 3';
    if (task.category === 'Priority 2') badgeText = 'Day 5';
    if (task.category === 'Final') badgeText = 'Final';

    // Timing badge: overdue > due today > tomorrow
    let timing: { tone: string; label: string } | null = null;
    if (isOverdue) timing = { tone: 'critical', label: `Overdue ${Math.abs(task.daysRemaining)}D` };
    else if (task.daysRemaining === 0) timing = { tone: 'warning', label: 'Due today' };
    else if (task.daysRemaining === 1) timing = { tone: 'info', label: 'Tomorrow' };

    return (
      <div className={`ul-row group ${isOverdue ? 'ul-row--overdue' : ''}`}>
        <div className="ul-row__main">
          <div className={`ul-row__icon ${task.colorClass}`}>
            <task.icon className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="ul-row__head">
              <span className="ul-badge ul-badge--neutral">{badgeText}</span>
              <p className="ul-row__control">{task.controlNumber}</p>
            </div>
            <p className="ul-row__name">
              {task.sampleName ? `${task.sampleName} - ` : ''}{task.readingName}
            </p>
            <p className="ul-row__meta">
              {task.analyzedBy} &bull; {new Date(task.dueDate.getTime() - task.daysRemaining * 86400000 - (task.readingName.includes('2D') || task.readingName.includes('2nd') ? 2 : task.readingName.includes('3D') ? 3 : task.readingName.includes('5D') ? 5 : task.readingName.includes('7D') || task.readingName.includes('7th') ? 7 : task.readingName.includes('14') ? 14 : 0) * 86400000).toLocaleDateString()}
            </p>
          </div>
        </div>
        <div className="ul-row__aside">
          {timing && (
            <div className="flex flex-col items-end gap-1">
              <span className={`ul-badge ul-badge--${timing.tone}`}>
                {isOverdue && <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />}
                {timing.label}
              </span>
              {isOverdue && Math.abs(task.daysRemaining) === 3 && (
                <span className="ul-row__hint">Auto-removing in &lt;24h</span>
              )}
            </div>
          )}
          <button aria-label={`Open results for ${task.controlNumber}`} onClick={() => {
            let tab = 'ENVI';
            if (task.filterTab === 'Water Samples') tab = 'WATER';
            else if (['Raw Materials', 'Semi-Finished Goods (SFG)', 'Finished Goods (FG)'].includes(task.filterTab)) tab = 'RawMats';
            else if (task.filterTab === 'Air Monitoring') tab = 'AIR';
            navigate(`/results?tab=${tab}&search=${encodeURIComponent(task.controlNumber)}`);
          }} className="ul-icon-btn ul-row__open">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  };

  const TaskTimeline = ({ list, isOverdue = false }: { list: IncubationTask[], isOverdue?: boolean }) => (
    <>
      {groupByDueDate(list).map(group => (
        <section key={group.key} className="ul-tl__group" aria-label={group.label}>
          <h4 className="ul-tl__day"><time dateTime={group.key}>{group.label}</time></h4>
          {group.items.map(t => <TaskCard key={t.id} task={t} isOverdue={isOverdue} />)}
        </section>
      ))}
    </>
  );

  const generateReportText = (dayTasks: IncubationTask[], day: number) => {
    const hour = new Date().getHours();
    let greeting = 'Good evening';
    if (hour < 12) greeting = 'Good morning';
    else if (hour < 18) greeting = 'Good afternoon';

    if (dayTasks.length === 0) {
      return `${greeting}\n\nNo indicative readings for Day ${day} today.\n\nThank you.`;
    }

    let text = `${greeting}\n\nIndicative Result for Day ${day}\n`;

    dayTasks.forEach((task, index) => {
      let type = '';
      if (task.rawMatsType) {
        type = task.rawMatsType;
        if (type === 'ROH') type = 'RM';
        if (type === 'CUC') type = 'FG';
      } else {
        if (task.filterTab === 'Finished Goods (FG)') type = 'FG';
        else if (task.filterTab === 'Semi-Finished Goods (SFG)') type = 'SFG';
        else if (task.filterTab === 'Raw Materials') type = 'RM';
      }

      const typePrefix = type ? `${type}: ` : '';
      const sizeSuffix = task.size ? `, ${task.size}` : '';

      text += `${index + 1}. ${typePrefix}${task.sampleName}${sizeSuffix}\n`;

      if (task.batchNumber) {
        text += `Batch #: ${task.batchNumber}\n`;
      }

      text += `APC: ${task.apc || 'N/A'}\n`;
      text += `MY: ${task.my || 'N/A'}\n`;

      // Force Remarks to "Pass" if indicativeRemarks contains passed/pass, etc. Or just output as is.
      // In the example it's "Remarks: Pass". We will output exactly what the sheet has, but if it's "PASSED" we can format it as "Pass" if desired, but better to keep exactly what's there or normalize capitalization.
      const rawRemarks = (task.indicativeRemarks || 'N/A').trim();
      const formattedRemarks = rawRemarks.toUpperCase() === 'PASSED' ? 'Pass' :
                               rawRemarks.toUpperCase() === 'PASS' ? 'Pass' :
                               rawRemarks.toUpperCase() === 'FAILED' ? 'Fail' :
                               rawRemarks.toUpperCase() === 'FAIL' ? 'Fail' : rawRemarks;

      text += `Remarks: ${formattedRemarks}\n\n`;
    });

    text += `Thank you.`;
    return text;
  };

  const handleCopyReport = (dayTasks: IncubationTask[], day: number) => {
    const text = generateReportText(dayTasks, day);

    navigator.clipboard.writeText(text)
      .then(() => showToast('success', 'Copied!', `Day ${day} report copied to clipboard.`))
      .catch(() => showToast('error', 'Error', 'Failed to copy to clipboard.'));
  };

  const handleSendTelegram = async (dayTasks: IncubationTask[], day: number) => {
    const text = generateReportText(dayTasks, day);

    try {
      const response = await fetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to send to Telegram');
      }

      showToast('success', 'Sent!', `Day ${day} report sent to Telegram successfully.`);
    } catch (e: any) {
      console.error('Telegram send error:', e);
      showToast('error', 'Telegram Error', e.message);
    }
  };

  return (
    <div className="ul-page-incubation min-h-screen">
      <Header theme={theme} onSetTheme={setTheme} title="Incubations" />

      <div className="lab-page-content px-4 lg:px-6 py-4 max-w-[1400px] mx-auto space-y-6">
        <PageIntro title="Keep every reading on time" description="Review due, overdue, and upcoming incubation readings across sample categories." kind="incubation" />

        {/* Top Controls */}
        <div className="ul-inc-controls">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-3">
              <label htmlFor="incubation-assume-date" className="ul-toolbar__label">Assume Date:</label>
              <input
                id="incubation-assume-date"
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="ul-field ul-inc-date"
              />
            </div>
            <div className="flex items-center gap-3">
              <span className="ul-toolbar__label">Filter Analyst:</span>
              <MultiSelect
                values={selectedAnalysts}
                onChange={setSelectedAnalysts}
                options={[
                  { value: 'All', label: 'All Analysts' },
                  ...uniqueAnalysts.map(a => ({ value: a, label: a }))
                ]}
                className="w-48 z-40"
              />
            </div>
          </div>

          {/* Universal Filter Tabs */}
          <div className="ul-seg" role="group" aria-label="Filter by sample category">
            {tabs.map(tab => (
              <button
                key={tab}
                type="button"
                aria-pressed={activeTab === tab}
                onClick={() => setActiveTab(tab)}
                className={`ul-seg__btn ${activeTab === tab ? 'ul-seg__btn--active' : ''}`}
              >
                {activeTab === tab && (
                  <motion.div
                    layoutId="active-tab"
                    className="ul-seg__thumb"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                  />
                )}
                <span className="relative z-10">{tab}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Top Priority Panels */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="ul-panel ul-inc-panel" aria-labelledby="inc-p1-title">
            <div className="ul-inc-panel__head">
              <div>
                <h3 id="inc-p1-title" className="ul-inc-panel__title">Priority 1: 3rd Day Indicative Readings</h3>
                <p className="ul-inc-panel__sub">(Due Today)</p>
              </div>
              <div className="ul-inc-panel__actions">
                <button
                  type="button"
                  onClick={() => handleCopyReport(priority1, 3)}
                  className="ul-btn ul-btn--secondary ul-btn--xs"
                  title="Copy Day 3 Report"
                >
                  Copy Report
                </button>
                <button
                  type="button"
                  onClick={() => handleSendTelegram(priority1, 3)}
                  className="ul-btn ul-btn--primary ul-btn--xs"
                  title="Send Day 3 Report to Telegram"
                >
                  <Send className="w-3 h-3" aria-hidden="true" />
                  Send
                </button>
              </div>
            </div>
            <div className="ul-inc-count ul-inc-count--p1" aria-label={`${priority1.length} due`}>{priority1.length}</div>
            <div className="ul-inc-list custom-scrollbar">
              <TaskTimeline list={priority1} />
            </div>
          </section>

          <section className="ul-panel ul-inc-panel" aria-labelledby="inc-p2-title">
            <div className="ul-inc-panel__head">
              <div>
                <h3 id="inc-p2-title" className="ul-inc-panel__title">Priority 2: 5th Day Indicative Readings</h3>
                <p className="ul-inc-panel__sub">(Due Today)</p>
              </div>
              <div className="ul-inc-panel__actions">
                <button
                  type="button"
                  onClick={() => handleCopyReport(priority2, 5)}
                  className="ul-btn ul-btn--secondary ul-btn--xs"
                  title="Copy Day 5 Report"
                >
                  Copy Report
                </button>
                <button
                  type="button"
                  onClick={() => handleSendTelegram(priority2, 5)}
                  className="ul-btn ul-btn--primary ul-btn--xs"
                  title="Send Day 5 Report to Telegram"
                >
                  <Send className="w-3 h-3" aria-hidden="true" />
                  Send
                </button>
              </div>
            </div>
            <div className="ul-inc-count ul-inc-count--p2" aria-label={`${priority2.length} due`}>{priority2.length}</div>
            <div className="ul-inc-list custom-scrollbar">
              <TaskTimeline list={priority2} />
            </div>
          </section>
        </div>

        {/* Final & Multi-Stage Readings Panel */}
        <section className="ul-panel ul-inc-panel ul-inc-panel--wide" aria-labelledby="inc-final-title">
          <div className="ul-inc-panel__head">
            <div>
              <h3 id="inc-final-title" className="ul-inc-panel__title">Final & Multi-Stage Readings</h3>
              <p className="ul-inc-panel__sub">(Due Today)</p>
            </div>
          </div>
          <div className="ul-inc-count ul-inc-count--final" aria-label={`${finals.length} due`}>{finals.length}</div>
          <div className="ul-inc-list custom-scrollbar">
            <TaskTimeline list={finals} />
          </div>
        </section>

        {/* Bottom Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

          {/* Categorized Queues */}
          <section className="ul-panel ul-inc-panel" aria-labelledby="inc-queue-title">
            <h3 id="inc-queue-title" className="ul-inc-panel__title ul-inc-panel__title--lg">
              <Filter className="w-4 h-4" aria-hidden="true" />
              Categorized Queues (Selected Tab: {activeTab})
            </h3>
            <div className="ul-inc-list ul-inc-list--tall custom-scrollbar">
              {loading ? (
                <div className="ul-inc-empty">Loading live data from Google Sheets...</div>
              ) : queueTasks.length === 0 ? (
                <div className="ul-inc-empty">
                  No upcoming readings in this category.
                </div>
              ) : <TaskTimeline list={queueTasks} />}
            </div>
          </section>

          {/* Overdue Notification Intelligence */}
          <section className="ul-panel ul-panel--critical ul-inc-panel" aria-labelledby="inc-overdue-title">
            <div className="ul-inc-panel__head">
              <h3 id="inc-overdue-title" className="ul-inc-panel__title ul-inc-panel__title--lg ul-inc-panel__title--critical">
                <AlertCircle className="w-4 h-4" aria-hidden="true" />
                Overdue Notification Intelligence
              </h3>
              <div className="text-right">
                <p className="ul-inc-overdue-count">Overdue {overdueTasks.length}</p>
                <p className="ul-inc-panel__sub">Autoclears &gt;3 days past due</p>
              </div>
            </div>
            <div className="ul-inc-list ul-inc-list--tall custom-scrollbar">
              {overdueTasks.length === 0 ? (
                <div className="ul-inc-empty">
                  No overdue readings! Great job.
                </div>
              ) : <TaskTimeline list={overdueTasks} isOverdue={true} />}
            </div>
          </section>

        </div>
      </div>
    </div>
  );
}
