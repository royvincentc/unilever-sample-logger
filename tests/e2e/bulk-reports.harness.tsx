import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import '../../src/index.css';
import { ToastProvider } from '../../src/components/ui/Toast';
import Results from '../../src/pages/Results';
import BulkReports from '../../src/pages/BulkReports';

// Mounts the Reports pages alone so bulk generation can be tested without login.
createRoot(document.getElementById('root')!).render(
  <MemoryRouter initialEntries={['/results?tab=RawMats']}>
    <ToastProvider>
      <Routes>
        <Route path="/results" element={<Results />} />
        <Route path="/results/bulk" element={<BulkReports />} />
      </Routes>
    </ToastProvider>
  </MemoryRouter>,
);
