import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merchantLookupKeys, selectMerchantRule } from './merchant-rules.js';

test('known store aliases produce exact and canonical rule keys', () => {
  const pairs = [
    ['  JERÓNIMO  MARTINS COL  ', 'JERONIMO MARTINS COL'],
    ['JERONIMO MARTINS COL', 'JERONIMO MARTINS COL'],
    ['Mercado Ara (Jerónimo Martins)', 'JERONIMO MARTINS COL'],
    ['EDS PREMIUM EL RETOR', 'EDS PREMIUM'],
    ['EDS PREMIUM SAN RAFAEL', 'EDS PREMIUM'],
    ['VALE TRUVE', 'TRUVE'], ['TRUVE', 'TRUVE'],
    ['DLO*GOOGLE Spotify M', 'GOOGLE SPOTIFY MUSIC'],
    ['GOOGLE Spotify Music', 'GOOGLE SPOTIFY MUSIC'],
    ['SPOTIFY PREMIUM', 'GOOGLE SPOTIFY MUSIC'],
    ['TIENDA D1 SAN RAFAEL', 'TIENDA D1'],
    ['TIENDAS D1 MEDELLIN', 'TIENDA D1'],
    ['Mercado Pago*HOMESAL', 'MERCADO PAGO'],
    ['MERCADOPAGO', 'MERCADO PAGO'],
    ['LONG HANG CC PREMIUM', 'LONG HANG CC PREMIUM'],
    ['LONGHANG CC PREMIUM', 'LONG HANG CC PREMIUM']
  ];
  for (const [merchant, alias] of pairs) assert.equal(merchantLookupKeys(merchant).at(-1), alias, merchant);
});

test('does not match unrelated merchants, deceptive prefixes or unknown items', () => {
  for (const input of ['NOT EDS PREMIUM', 'EDS PREMIUMPLUS', 'TRUVE FOODS', 'SPOTIFY LAND', 'GOOGLE SPOTIFY GIFT', 'TIENDA D10', 'MERCADO PAGOX', 'LONG HANG CC PREMIUMPLUS', 'OXXO', 'FARMATODO']) {
    assert.deepEqual(merchantLookupKeys(input), [input]);
  }
  assert.deepEqual(merchantLookupKeys('EDS PREMIUM EL RETOR', 'income'), ['EDS PREMIUM EL RETOR']);
  assert.deepEqual(merchantLookupKeys(null), []);
});

test('exact title overrides; alias fills absent title; reimbursement remains from exact rule', () => {
  const keys = merchantLookupKeys('EDS PREMIUM EL RETOR');
  const canonical = { merchant_key: 'EDS PREMIUM', category_id: 'gas', subcategory_id: 'fuel', note: 'Gasolina', reimbursable: false, reimburse_by: '' };
  const exact = { merchant_key: 'EDS PREMIUM EL RETOR', category_id: 'misc', subcategory_id: 'unknown', note: null, reimbursable: true, reimburse_by: 'Otra persona' };
  assert.equal(selectMerchantRule([canonical], keys).note, 'Gasolina');
  assert.equal(selectMerchantRule([exact,canonical], keys).note, 'Gasolina');
  assert.equal(selectMerchantRule([exact,canonical], keys).category_id, 'gas');
  assert.equal(selectMerchantRule([exact,canonical], keys).reimbursable, true);
  assert.equal(selectMerchantRule([exact,canonical], keys).reimburse_by, 'Otra persona');
  assert.equal(selectMerchantRule([{...exact,note:'Compra concreta'},canonical],keys).note,'Compra concreta');
  assert.deepEqual(selectMerchantRule([exact], keys), exact);
  assert.equal(selectMerchantRule([], keys), null);
});
