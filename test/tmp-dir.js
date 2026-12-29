/* A run's temporary folders (uploads, databases, CLI homes) go in one folder, removed when it ends.
   os.tmpdir() reads TMPDIR, and the test processes start with this one's environment. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export default function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-test-'));
  process.env.TMPDIR = dir;
  return () => fs.rmSync(dir, { recursive: true, force: true });
}
