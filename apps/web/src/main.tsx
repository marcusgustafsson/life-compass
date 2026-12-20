import { createRoot } from 'react-dom/client';
import { RouterApp } from './account/router';
const root = document.getElementById('root');
if (root) createRoot(root).render(<RouterApp />);
