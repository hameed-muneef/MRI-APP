import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// كل شاشة تعرض تاريخًا هجريًا يجب أن تمرّر تعديل الرؤية، وإلا عاد الخلل الأصلي:
// تاريخان مختلفان في التطبيق لنفس اليوم. هذا الاختبار يقرأ الشاشات نفسها التي كانت
// تتجاهل التعديل ويفشل إن عاد أي نداء بلا تعديل.

const SRC = join(dirname(fileURLToPath(import.meta.url)));

const SCREENS = [
  'DayTracker.tsx',
  'features/home/HomeView.tsx',
  'features/planners/WeeklyPlanner.tsx',
  'features/planners/MonthlyPlanner.tsx',
  'features/reflection/muhasabah-store.ts',
  'features/achievement/MonthlyDigestPanel.tsx',
  'coach/CoachSettingsSection.tsx',
  'coach/motivator.ts',
  'achievement/monthly-digest.ts',
];

function callsOnLine(line: string, name: string): string[] {
  const found: string[] = [];
  const re = new RegExp(`${name}\\(`, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(line))) {
    const open = match.index + match[0].length;
    let depth = 1;
    let close = -1;
    for (let i = open; i < line.length; i += 1) {
      if (line[i] === '(') depth += 1;
      else if (line[i] === ')') {
        depth -= 1;
        if (depth === 0) {
          close = i;
          break;
        }
      }
    }
    if (close === -1) {
      found.push('<call spans lines>');
      continue;
    }
    found.push(line.slice(open, close));
  }
  return found;
}

function argumentCount(args: string): number {
  if (!args.trim()) return 0;
  let depth = 0;
  let count = 1;
  for (const char of args) {
    if (char === '(' || char === '[' || char === '{') depth += 1;
    else if (char === ')' || char === ']' || char === '}') depth -= 1;
    else if (char === ',' && depth === 0) count += 1;
  }
  return count;
}

describe('hijri offset is applied by every screen that shows a Hijri date', () => {
  for (const file of SCREENS) {
    it(`${file} passes the offset to every hijriDate call`, () => {
      const source = readFileSync(join(SRC, file), 'utf-8');
      const offenders: string[] = [];
      for (const line of source.split('\n')) {
        if (line.includes('hijriDateWithOffset(')) continue;
        for (const args of callsOnLine(line, 'hijriDate')) {
          if (args === '<call spans lines>') offenders.push(line.trim());
          else if (argumentCount(args) < 3) offenders.push(line.trim());
        }
      }
      expect(offenders).toEqual([]);
    });
  }

  it('reads the stored offset through the shared resolver, not the raw field', () => {
    for (const file of SCREENS) {
      const source = readFileSync(join(SRC, file), 'utf-8');
      expect(source).not.toMatch(/coachSettings\?\.hijriOffsetDays\s*\?\?\s*0/);
    }
  });
});
