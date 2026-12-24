// The demo works on small in-memory line arrays. Production uses Git object IDs and git diff.
const RevisionStore = (() => {
  function compare(before, after) {
    const paths = new Set([...Object.keys(before), ...Object.keys(after)]);
    const result = [];
    for (const path of paths) {
      const created = !Object.hasOwn(before, path),
        deleted = !Object.hasOwn(after, path);
      const a = created ? [] : before[path],
        b = deleted ? [] : after[path];
      if (!created && !deleted && a.length === b.length && a.every((v, i) => v === b[i])) continue;
      const rows = [];
      // LCS on the small fixtures, then align replacements between context lines.
      const lengths = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
      for (let i = a.length - 1; i >= 0; i--)
        for (let j = b.length - 1; j >= 0; j--)
          lengths[i][j] =
            a[i] === b[j] ? 1 + lengths[i + 1][j + 1] : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
      let i = 0,
        j = 0,
        added = 0,
        removed = 0,
        blocks = 0;
      while (i < a.length || j < b.length) {
        if (i < a.length && j < b.length && a[i] === b[j]) {
          rows.push({ a: a[i], b: b[j], l: ++i, r: ++j, block: 0 });
          continue;
        }
        const start = i,
          end = j;
        while ((i < a.length || j < b.length) && a[i] !== b[j]) {
          if (j === b.length || (i < a.length && lengths[i + 1][j] >= lengths[i][j + 1])) i++;
          else j++;
        }
        removed += i - start;
        added += j - end;
        blocks++;
        for (let n = 0; n < Math.max(i - start, j - end); n++) {
          const l = start + n < i ? start + n + 1 : null,
            r = end + n < j ? end + n + 1 : null;
          rows.push({ a: l ? a[l - 1] : null, b: r ? b[r - 1] : null, l, r, block: blocks });
        }
      }
      result.push({ path, added, removed, blocks, rows, created, deleted });
    }
    return result;
  }
  const cache = 'src/session/cache.ts',
    config = 'src/config.ts',
    readme = 'README.md',
    test = 'tests/auth.test.ts';
  const baseline = [
    "import { db } from '../db'",
    "import { logger } from '../logger'",
    "import type { Session } from './types'",
    '',
    "const prefix = 'session:'",
    '',
    'export async function getSession(',
    '  id: string,',
    '): Promise<Session | null> {',
    "  logger.debug('Loading session', id)",
    '  return db.session.findUnique({',
    '    where: { id },',
    '  })',
    '}',
    '',
    'export async function deleteSession(id: string) {',
    '  return db.session.delete({',
    '    where: { id },',
    '  })',
    '}',
  ];
  const settings = [
    "import { env } from './env'",
    '',
    'const defaultTTL = 60',
    '',
    'export const config = {',
    '  redis: env.REDIS_URL,',
    '  sessionTTL: defaultTTL,',
    '  port: env.PORT ?? 3000,',
    '}',
  ];
  const hashes =
    'a91f82c d178a92 a71ce92 ba8610d 5ef82bc f53190d 13e22fc 2c14e00 c693ac0 9be84c7 a1978ef 27c891e f124c7d 018c957 c127ab1 c186afe a19cf11'.split(
      ' ',
    );
  const specs = [
    [
      'Подготовлен слой сессий для кэширования',
      0,
      [1],
      {
        [cache]: baseline,
        [readme]: [
          '# Orbit API',
          '',
          '## Setup',
          '',
          'Run npm install before starting.',
          '',
          '## Storage',
          '',
          'Sessions are read from the database.',
        ],
      },
    ],
    ['Настроен TTL для Redis', 0, [3, 2], { [config]: settings }],
    ['Объединение ветки fix/auth-timeout', 1, [5, 4], {}],
    [
      'Обновлены тесты авторизации',
      0,
      [6],
      {
        [test]: [
          "import { login } from '../src/auth'",
          "test('login', async () => {",
          "  expect(await login('alice')).toBeTruthy()",
          '})',
        ],
      },
    ],
    [
      'Исправлен тайм-аут при входе',
      2,
      [10],
      {
        'src/auth.ts': [
          'export const timeout = 5000',
          'export const retries = 2',
          'export const validateToken = true',
        ],
      },
    ],
    [
      'Вынесена конфигурация клиента',
      1,
      [7],
      { [config]: [...settings.slice(0, 2), ...settings.slice(4, 6), ...settings.slice(7)] },
    ],
    [
      'Добавлен мониторинг очереди',
      0,
      [13],
      { 'src/metrics.ts': ["export const counters = ['requests', 'queue']"] },
    ],
    ['Объединение ветки release/2.3', 1, [12, 8], {}],
    [
      'Релиз 2.3.0',
      3,
      [9],
      { 'CHANGELOG.md': ['# 2.3.0', '', '- Retry authentication requests', '- Update client dependencies'] },
    ],
    [
      'Обновлены зависимости',
      3,
      [12],
      { 'package.json': ['{', '  "name": "orbit-api",', '  "version": "2.3.0"', '}'] },
    ],
    [
      'Исправлена валидация токена',
      2,
      [11],
      {
        'src/auth.ts': [
          'export const timeout = 1000',
          'export const retries = 2',
          'export const validateToken = true',
        ],
      },
    ],
    [
      'Добавлен повтор запроса',
      2,
      [12],
      { 'src/auth.ts': ['export const timeout = 1000', 'export const retries = 2'] },
    ],
    [
      'Новая схема профиля',
      1,
      [13],
      { 'src/profile.ts': ['export type Profile = {', '  id: string', '  name: string', '}'] },
    ],
    [
      'Обновлён контракт API',
      1,
      [14],
      {
        [readme]: ['# Orbit API', '', '## Setup', '', 'Run npm install before starting.'],
        'src/auth.ts': ['export const timeout = 1000'],
      },
    ],
    [
      'Подготовлена миграция',
      1,
      [15],
      { 'db/001.sql': ['ALTER TABLE sessions ADD COLUMN expires_at TIMESTAMP;'] },
    ],
    ['Добавлены метрики запросов', 1, [16], { 'src/metrics.ts': ["export const counters = ['requests']"] }],
    [
      'Начальная структура проекта',
      1,
      [],
      {
        [readme]: ['# Orbit API'],
        'package.json': ['{', '  "name": "orbit-api",', '  "version": "2.2.0"', '}'],
      },
    ],
  ];
  const ages = [
    '5 мин',
    '18 мин',
    '42 мин',
    '1 ч',
    '2 ч',
    '3 ч',
    '4 ч',
    'вчера',
    'вчера',
    'вчера',
    '2 дн',
    '2 дн',
    '2 дн',
    '3 дн',
    '3 дн',
    '4 дн',
    '4 дн',
  ];
  function history(branch) {
    const refs = {
      0: branch,
      2: 'develop',
      4: 'fix/auth-timeout',
      7: 'main',
      8: 'v2.3.0',
      12: 'feature/profile',
    };
    const result = [];
    for (let i = specs.length - 1; i >= 0; i--) {
      const [title, lane, parents, changes] = specs[i];
      const tree = { ...result[parents[0]]?.tree, ...changes };
      if (i === 1)
        Object.assign(tree, result[2].tree, changes, { 'src/metrics.ts': result[3].tree['src/metrics.ts'] });
      if (i === 2) tree['src/auth.ts'] = result[4].tree['src/auth.ts'];
      if (i === 7) Object.assign(tree, result[8].tree);
      result[i] = {
        title,
        hash: hashes[i],
        author: [0, 0, 1, 2, 3, 1, 0, 4][i % 8],
        age: ages[i],
        ref: i && refs[i] === branch ? '' : refs[i] || '',
        lane,
        parents: parents.map((n) => hashes[n]),
        tree,
      };
    }
    return result;
  }
  // Only known fixture IDs cross between pages. No user paths or file contents.
  function link(page, path, pair, file) {
    const base = projectUrl(page, path);
    if (pair?.length !== 2 || !pair.every((hash) => hashes.includes(hash))) return base;
    return base + '&' + new URLSearchParams({ a: pair[0], b: pair[1], file });
  }
  function restore(rows) {
    const query = new URLSearchParams(location.search);
    const [a, b] = ['a', 'b'].map((key) => rows.find((c) => c.hash === query.get(key)));
    if (!a || !b || a === b) return null;
    return {
      a,
      b,
      index: Math.max(
        0,
        compare(a.tree, b.tree).findIndex((p) => p.path === query.get('file')),
      ),
    };
  }
  return { history, compare, link, restore };
})();
if (typeof module !== 'undefined') module.exports = RevisionStore;
