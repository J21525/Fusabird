// Checks the texts of the interface: that every language has all of them and that none was left out of t().
//
//   npm run texts          check
//   npm run texts -- fr    create src/i18n/fr.json, or add to it the texts it lacks, with an empty translation
//
// See src/i18n/README.md

import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import { traverse, parseSync } from '@babel/core';

const FOLDER = 'src/i18n';
// Attributes and properties that hold text a person reads
const READ = /^(label|text|title|placeholder|description|hint|message|emptyText|emptyMessage|alt|aria-label|subtitle|done|button)$/;
// Names and commands that are the same in every language
const SAME = /^(Fusabird|Last\.fm|MusicBrainz|Spotify|YouTube Music|Opus|MP3|AAC|FLAC|WAV \/ AIFF|ALAC \/ M4A|OGG \/ Opus|AAC \/ WMA|APE, WV, DSD\.\.\.|BPM|ISRC|Aa Bb 123|docker compose .*|image: ghcr\.io.*|\d+ (min|h))$/;

const texts = new Map(); // key -> { isPlural, where }
const problems = [];
const hasWords = (text) => /\p{L}{2}/u.test(text);

for (const file of globSync('src/**/*.{js,jsx}').map((path) => path.replaceAll('\\', '/')).filter((path) => !path.startsWith(FOLDER)).sort()) {
  const tree = parseSync(readFileSync(file, 'utf8'), { filename: file, configFile: false, babelrc: false, parserOpts: { plugins: ['jsx'] } });
  const at = (path) => `${file}:${path.node.loc.start.line}`;
  const report = (path, text) => {
    if (hasWords(text) && !SAME.test(text)) problems.push(`${at(path)}  not translated, use t(): ${text}`);
  };
  traverse(tree, {
    CallExpression(path) {
      const { callee, arguments: args } = path.node;
      if (!['t', 'mark', 'plural'].includes(callee.name)) return;
      const isPlural = callee.name === 'plural';
      const key = args[isPlural ? 2 : 0];
      if (key?.type === 'StringLiteral') texts.set(key.value, { isPlural, where: at(path) });
      else if (key?.type === 'TemplateLiteral' || isPlural) problems.push(`${at(path)}  the text has to be a plain string, with {placeholders} for the values`);
    },
    JSXText(path) {
      report(path, path.node.value.replace(/\s+/g, ' ').trim());
    },
    JSXAttribute(path) {
      if (READ.test(path.node.name.name) && path.node.value?.type === 'StringLiteral') report(path, path.node.value.value);
    },
    ObjectProperty(path) {
      const { key, value } = path.node;
      if (READ.test(key.name) && value.type === 'StringLiteral' && /^[A-Z]/.test(value.value)) report(path, value.value);
    },
  });
}

const placeholders = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(' ');
const isTranslated = (value) => (typeof value === 'string' ? value !== '' : Boolean(value?.other));

const wanted = process.argv[2];
if (wanted) {
  Intl.getCanonicalLocales(wanted); // stops with an error when it isn't a language code
  const path = `${FOLDER}/${wanted}.json`;
  const current = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const forms = Object.fromEntries(new Intl.PluralRules(wanted).resolvedOptions().pluralCategories.map((form) => [form, '']));
  const keys = [...texts.keys()].sort((a, b) => a.localeCompare(b, 'en'));
  const next = Object.fromEntries(keys.map((key) => [key, current[key] ?? (texts.get(key).isPlural ? forms : '')]));
  writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`${path}: ${keys.filter((key) => !isTranslated(next[key])).length} of ${keys.length} texts to translate`);
  process.exit();
}

for (const path of globSync(`${FOLDER}/*.json`)) {
  const translations = JSON.parse(readFileSync(path, 'utf8'));
  for (const [key, { isPlural, where }] of texts) {
    const value = translations[key];
    if (!isTranslated(value)) problems.push(`${path}  missing: ${key}  (${where})`);
    else if (isPlural !== (typeof value === 'object')) problems.push(`${path}  ${isPlural ? 'needs' : 'must not have'} plural forms: ${key}`);
    else {
      const expected = placeholders(key);
      for (const text of isPlural ? Object.values(value) : [value]) {
        // "one" may leave out the number: "every hour"
        const found = placeholders(text);
        if (found !== expected && !(isPlural && text !== value.other && found === expected.replace(/\{count\} ?/, '').trim())) {
          problems.push(`${path}  its {placeholders} are not the ones of the English text: ${key}`);
        }
      }
    }
  }
  for (const key of Object.keys(translations)) if (!texts.has(key)) problems.push(`${path}  no longer used: ${key}`);
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problems with the texts`);
  process.exit(1);
}
console.log(`${texts.size} texts, complete in every language`);
