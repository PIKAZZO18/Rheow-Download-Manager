import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import './index.css';
import App from './App.tsx';

const isDesignAuditRoute =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  window.location.pathname === '/__design-audit';

const DesignAuditPage = isDesignAuditRoute
  ? lazy(() => import('./components/dev/DesignAuditPage.tsx'))
  : null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      {DesignAuditPage ? (
        <Suspense fallback={null}>
          <DesignAuditPage />
        </Suspense>
      ) : (
        <App />
      )}
    </MotionConfig>
  </StrictMode>
);
