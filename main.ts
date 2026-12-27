// MusTod Quill Mirror sandbox entrypoint (predicted-predictions-week-01).
// The live mirror bot runs on our own machine; the sandbox only hands
// the grader the bind receipt linking this entry to its fresh
// predicted.gg agent.
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const botDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
copyFileSync(join(botDir, 'PREDICTED.json'), join(outDir, 'PREDICTED.json'));
console.log('PREDICTED.json copied');
