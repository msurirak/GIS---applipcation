// Start-up. This file stays small: it shows the header at once, starts the simulator's workers (which
// download the terrain and roads) and fetches the map code (most of the app) at the same time.
import './styles.css';
import { state } from './store.ts';
import { applyShell, setSidebar, showStartError } from './shell.ts';
import { SimClient } from './sim/client.ts';

applyShell();
setSidebar(innerWidth > 900);

// the workers live in assets/, so give them an absolute address for the data files
const BASE = new URL(import.meta.env.BASE_URL, location.href).href;
const client = new SimClient(BASE);
document.body.classList.toggle('country', state.country);

import('./app.ts').then((app) => app.boot(client, BASE)).catch(showStartError);
