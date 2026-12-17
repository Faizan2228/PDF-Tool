import { useCallback, useEffect, useState } from 'react';
import { PDF_TOOLS } from './data/tools';
import { InfoPageId, ToastMessage, ToolId } from './types/pdf';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { ToolWorkspace } from './components/ToolWorkspace';
import { InfoPage } from './components/InfoPage';
import { SiteFooter } from './components/SiteFooter';
import { ToastContainer } from './components/ToastContainer';

type AppRoute =
  | { kind: 'home' }
  | { kind: 'tool'; toolId: ToolId }
  | { kind: 'page'; pageId: InfoPageId };

const INFO_PAGES: { id: InfoPageId; title: string }[] = [
  { id: 'privacy-policy', title: 'Privacy Policy' },
  { id: 'terms-of-service', title: 'Terms of Service' },
  { id: 'about-us', title: 'About Us' },
  { id: 'contact-us', title: 'Contact Us' },
];

function matchSegment(segment: string): AppRoute | null {
  if (!segment) return null;
  const matchedTool = PDF_TOOLS.find((t) => t.id === segment);
  if (matchedTool) return { kind: 'tool', toolId: matchedTool.id };

  const matchedPage = INFO_PAGES.find((p) => p.id === segment);
  if (matchedPage) return { kind: 'page', pageId: matchedPage.id };

  return null;
}

function parseRouteFromLocation(): AppRoute {
  const pathSegment = window.location.pathname
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase();
  const fromPath = matchSegment(pathSegment);
  if (fromPath) return fromPath;

  const hashSegment = window.location.hash
    .replace(/^#\/?/, '')
    .trim()
    .toLowerCase();
  const fromHash = matchSegment(hashSegment);
  if (fromHash) return fromHash;

  return { kind: 'home' };
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromLocation());
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('localpdf-theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('localpdf-theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  useEffect(() => {
    // Normalize any legacy hash route to a clean History API path on initial load
    const hashSegment = window.location.hash
      .replace(/^#\/?/, '')
      .trim()
      .toLowerCase();
    if (hashSegment && matchSegment(hashSegment)) {
      window.history.replaceState(null, '', `/${hashSegment}`);
    }

    const onPopState = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (route.kind === 'tool') {
      const tool = PDF_TOOLS.find((t) => t.id === route.toolId);
      document.title = tool
        ? `${tool.name} — LocalPDF`
        : 'LocalPDF — Fast, Private Client-Side PDF Tools';
    } else if (route.kind === 'page') {
      const page = INFO_PAGES.find((p) => p.id === route.pageId);
      document.title = page
        ? `${page.title} — LocalPDF`
        : 'LocalPDF — Fast, Private Client-Side PDF Tools';
    } else {
      document.title = 'LocalPDF — Fast, Private Client-Side PDF Tools';
    }
  }, [route]);

  const navigateTo = useCallback((path: string) => {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    if (window.location.pathname !== normalized || window.location.hash) {
      window.history.pushState(null, '', normalized);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const selectTool = useCallback(
    (tool: ToolId | null) => {
      if (tool) {
        setRoute({ kind: 'tool', toolId: tool });
        navigateTo(`/${tool}`);
      } else {
        setRoute({ kind: 'home' });
        navigateTo('/');
      }
    },
    [navigateTo]
  );

  const selectInfoPage = useCallback(
    (pageId: InfoPageId) => {
      setRoute({ kind: 'page', pageId });
      navigateTo(`/${pageId}`);
    },
    [navigateTo]
  );

  const addToast = useCallback(
    (t: {
      type: 'error' | 'success' | 'info';
      title: string;
      description?: string;
    }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, ...t }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 5000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const activeTool = route.kind === 'tool' ? route.toolId : null;
  const activePage = route.kind === 'page' ? route.pageId : null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <Header
        activeTool={activeTool}
        onSelectTool={selectTool}
        isDark={isDark}
        onToggleDark={() => setIsDark((d) => !d)}
      />

      <div className="flex-1">
        {route.kind === 'home' && <Dashboard onSelectTool={selectTool} />}
        {route.kind === 'tool' && (
          <ToolWorkspace
            key={route.toolId}
            toolId={route.toolId}
            onBack={() => selectTool(null)}
            onToast={addToast}
          />
        )}
        {route.kind === 'page' && (
          <InfoPage
            pageId={route.pageId}
            onBack={() => selectTool(null)}
            onSelectPage={selectInfoPage}
          />
        )}
      </div>

      <SiteFooter
        activePage={activePage}
        onSelectPage={selectInfoPage}
        onSelectHome={() => selectTool(null)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
