import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

let vapidKey = process.env.FIREBASE_VAPID_KEY || '';

if (!vapidKey) {
  const envPath = resolve(process.cwd(), '.env');
  if (existsSync(envPath)) {
    const content = readFileSync(envPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) {
        continue;
      }
      const match = trimmed.match(/^FIREBASE_VAPID_KEY\s*=\s*(.*)$/);
      if (match) {
        vapidKey = match[1].replace(/^['"]|['"]$/g, '').trim();
        break;
      }
    }
  }
}

const outPath = resolve(process.cwd(), 'public', 'firebase-env.json');
writeFileSync(outPath, JSON.stringify({ vapidKey }, null, 2) + '\n', 'utf8');
