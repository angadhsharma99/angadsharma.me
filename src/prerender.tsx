import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import App from './App';

/** The whole page as HTML. Called once per build by scripts/prerender.mjs. */
export const page = () =>
  renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  );
