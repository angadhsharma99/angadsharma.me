import { StrictMode, startTransition } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App';
import { measureGrid } from './engine/grid';
import './fonts.css';
import './styles.css';

// CSS lays out on the same grid the shader draws, so the exact figures come first.
measureGrid();

const root = document.getElementById('root')!;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);
// `npm run build` writes the finished page into the HTML (see scripts/prerender.mjs), and React
// takes that over. The dev server and the one-file build start from an empty page.
// As a transition it is done in short turns, so a tap or a scroll never waits for all of it.
if (root.firstElementChild) startTransition(() => void hydrateRoot(root, app));
else createRoot(root).render(app);
