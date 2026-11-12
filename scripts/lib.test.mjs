// Unit-tests voor de lastigste pure functies: `npm test`
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractJson, stripCites } from '../api/_lib.js';
import { escapeHtml, fixLabel } from '../js/utils.js';
import { maturity, drinkWindow } from '../js/model.js';

test('extractJson: inleidende zin + ```json-blok', () => {
  const t = 'Hier is het JSON-object:\n```json\n{"a": 1, "b": "x}"}\n```\nSucces!';
  assert.deepEqual(extractJson(t), { a: 1, b: 'x}' });
});

test('extractJson: zonder codeblok, eerste geldige {...}', () => {
  const t = 'Ik vond {geen json} maar wel {"omschrijving": "mooi {rond}", "prijs": 12.5} tot slot.';
  assert.deepEqual(extractJson(t), { omschrijving: 'mooi {rond}', prijs: 12.5 });
});

test('extractJson: array voorkeur', () => {
  assert.deepEqual(extractJson('Resultaat: [{"naam":"x"}]', { prefer: 'array' }), [{ naam: 'x' }]);
  assert.equal(extractJson('niets hier'), null);
});

test('stripCites verwijdert citatie-tags maar houdt de tekst', () => {
  assert.equal(stripCites('Een <cite index="1-2">sappige</cite> wijn'), 'Een sappige wijn');
});

test("escapeHtml maakt apostrofs en tags onschadelijk", () => {
  assert.equal(escapeHtml(`Domaine de l'Écu <b>"x"</b>`), 'Domaine de l&#39;Écu &lt;b&gt;&quot;x&quot;&lt;/b&gt;');
});

test('fixLabel zet een spatie na voorvoegsel met punt', () => {
  assert.equal(fixLabel('VDP.Ortswein'), 'VDP. Ortswein');
  assert.equal(fixLabel('Dr. Loosen'), 'Dr. Loosen');
});

test('rijping: Barolo is langer houdbaar dan een rosé', () => {
  const barolo = drinkWindow({ kleur: 'rood', naam: 'Barolo', jaartal: 2019 });
  const rose = drinkWindow({ kleur: 'rosé', jaartal: 2019 });
  assert.ok(barolo.end > rose.end);
  const now = new Date('2026-06-01');
  assert.equal(maturity({ kleur: 'rosé', jaartal: 2019 }, now).phase, 'over');
  assert.equal(maturity({ kleur: 'rood', naam: 'Barolo', jaartal: 2023 }, now).phase, 'jong');
});
