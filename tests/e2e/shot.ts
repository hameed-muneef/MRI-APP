import fs from 'node:fs';
import path from 'node:path';

/**
 * Where the E2E suite writes its screenshots.
 * Defaults to a folder inside the repo, so the same specs run on a CI runner where the
 * local /downloads folder does not exist. Override with E2E_SHOT_DIR when you want the
 * shots somewhere else.
 */
export const SHOT_DIR = process.env.E2E_SHOT_DIR ?? path.join('test-results', 'shots');

fs.mkdirSync(SHOT_DIR, {recursive: true});

/** Absolute-ish path for one screenshot file, with the folder guaranteed to exist. */
export const shot = (name: string) => path.join(SHOT_DIR, name);
