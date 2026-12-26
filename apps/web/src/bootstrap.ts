import { z } from 'zod';

z.config({ jitless: true });

// Load the application only after configuring Zod.
void import('./main');
