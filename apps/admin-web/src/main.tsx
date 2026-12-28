import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from '@tanstack/react-router';
import { initLanguage } from '@clm/language';
import { consumeHandoffRegistration } from '@clm/onboarding-simulation';
import { router } from './router.js';
import './bones/registry';
import './styles.css';

initLanguage();
consumeHandoffRegistration();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
