import { useState } from 'react';
import { ChevronDown, Users } from 'lucide-react';
import { usePersonnel, type PersonnelListKey } from '../../hooks/usePersonnel';
import PersonnelSync from '../ui/PersonnelSync';

const labels: Record<PersonnelListKey, string> = {
  envi: 'ENVI — Swabbed By', enviAnalyst: 'ENVI — Analyzed By',
  waterSampler: 'WATER — Sampled By', waterAnalyst: 'WATER — Analyzed By',
  air: 'AIR — Performed By', rawReceiver: 'SFG / FG / RM — Received / Sampled By', rawAnalyst: 'SFG / FG / RM — Analyzed By',
};

export default function PersonnelEditor() {
  const [open, setOpen] = useState(false);
  const { lists } = usePersonnel();
  return <div className="ul-settings-panel">
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="personnel-lists" className="ul-settings-summary">
      <span className="ul-settings-heading"><Users size={16} />Personnel Lists</span><ChevronDown size={16} />
    </button>
    <div className="ul-settings-body"><PersonnelSync /></div>
    {open && <div id="personnel-lists" className="ul-settings-body">
      <p className="ul-settings-help">Edit names in the Google Sheets dropdowns, then sync here.</p>
      <div className="ul-editor-table">
        {(Object.keys(labels) as PersonnelListKey[]).map(key => <div className="ul-editor-row" key={key}>
          <span>{labels[key]}</span>
          <p className="ul-settings-help">{lists[key].join(', ')}</p>
        </div>)}
      </div>
    </div>}
  </div>;
}
