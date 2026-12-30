// fallow-ignore-file security-sink
// Offline codegen script: paths are repo-relative constants, no untrusted input.
import path from 'node:path';

import { generateEdec } from './values/generate-edec.ts';
import { generateFromPeppol } from './values/generate-peppol.ts';

const valuePath = path.join(import.meta.dirname, '..', 'src', 'values');

await generateFromPeppol(valuePath);
await generateEdec(valuePath);
