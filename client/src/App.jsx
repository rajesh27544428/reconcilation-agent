import { useEffect, useState, useCallback } from 'react';
import { Sidebar } from './components/Sidebar.jsx';
import { Toast } from './components/Toast.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { NewRunPage } from './pages/NewRunPage.jsx';
import { HistoryPage } from './pages/HistoryPage.jsx';
import { RunDetailPage } from './pages/RunDetailPage.jsx';
import { SystemPage } from './pages/SystemPage.jsx';
import { api } from './services/api.js';

export default function App() {
  const [activeView, setActiveView] = useState('dashboard');
  const [selectedRunId, setSelectedRunId] = useState(null);
  const [toast, setToast] = useState(null);
  const [healthOk, setHealthOk] = useState(null);

  const notify = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    let mounted = true;
    const ping = async () => {
      try {
        const res = await api.getHealth();
        if (mounted) setHealthOk(res?.status === 'ok');
      } catch {
        if (mounted) setHealthOk(false);
      }
    };
    ping();
    const interval = setInterval(ping, 30000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const handleOpenRun = (id) => {
    setSelectedRunId(id);
    setActiveView('run-detail');
  };

  const renderPage = () => {
    switch (activeView) {
      case 'dashboard':
        return <DashboardPage onNavigate={setActiveView} onOpenRun={handleOpenRun} notify={notify} />;
      case 'new-run':
        return <NewRunPage onOpenRun={handleOpenRun} notify={notify} />;
      case 'history':
        return <HistoryPage onOpenRun={handleOpenRun} notify={notify} />;
      case 'run-detail':
        return (
          <RunDetailPage
            runId={selectedRunId}
            onBack={() => setActiveView('history')}
            notify={notify}
          />
        );
      case 'system':
        return <SystemPage />;
      default:
        return <DashboardPage onNavigate={setActiveView} onOpenRun={handleOpenRun} notify={notify} />;
    }
  };

  return (
    <ErrorBoundary onReset={() => setActiveView('dashboard')}>
      <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50">
        <Sidebar activeView={activeView} onNavigate={setActiveView} healthOk={healthOk} />
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {renderPage()}
        </main>
        <Toast toast={toast} onClose={() => setToast(null)} />
      </div>
    </ErrorBoundary>
  );
}
