// 静态检查：i18n 中英键结构一致性，以及源码中 t('...') 引用的键是否都存在。
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const mod = await import(pathToFileURL(resolve(root, 'assets/js/i18n.js')).href);
const DICT = mod.__dict();

function collect(obj, prefix = '') {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (Array.isArray(v) || v === null || typeof v !== 'object') out.push(path);
    else out.push(...collect(v, path));
  }
  return out;
}

const enKeys = new Set(collect(DICT.en));
const zhKeys = new Set(collect(DICT.zh));
const missingInZh = [...enKeys].filter(k => !zhKeys.has(k));
const missingInEn = [...zhKeys].filter(k => !enKeys.has(k));

// 扫描源码中 t('key') 的静态引用
const files = ['assets/js/app.js', 'assets/js/map2d.js', 'assets/js/globe3d.js'];
const referenced = new Set();
for (const f of files) {
  const src = readFileSync(resolve(root, f), 'utf8');
  for (const m of src.matchAll(/\bt\(\s*['"]([a-zA-Z0-9_.]+)['"]/g)) referenced.add(m[1]);
}
const undefinedRefs = [...referenced].filter(k => !enKeys.has(k));

// 数组型键长度一致性
let arrayMismatch = [];
for (const k of enKeys) {
  if (k.endsWith('.legend') || k.endsWith('.presets') || k.endsWith('.straits')) {
    const get = lang => k.split('.').reduce((o, key) => o[key], DICT[lang]);
    const a = get('en'), b = get('zh');
    if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) {
      arrayMismatch.push(`${k}: en=${a.length} zh=${b.length}`);
    }
  }
}

console.log('EN keys:', enKeys.size, ' ZH keys:', enKeys.size);
console.log('Missing in ZH:', missingInZh);
console.log('Missing in EN:', missingInEn);
console.log('Referenced t() keys missing from dict:', undefinedRefs);
console.log('Array length mismatches:', arrayMismatch);
const ok = !missingInZh.length && !missingInEn.length && !undefinedRefs.length && !arrayMismatch.length;
console.log(ok ? 'I18N CHECK PASSED' : 'I18N CHECK FAILED');
