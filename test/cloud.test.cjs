const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const code = readFileSync('cloud/Code.gs', 'utf8');
function fixture({ failPage, locked = false } = {}) {
 const properties = new Map([['LF_SHEET', 'synthetic']]);
 const sheets = new Map();
 const queries = [];
 const message = ref => ({
  id: String(ref), internalDate: Date.parse('2026-06-01T03:00:00Z'),
  payload: {
   mimeType: 'text/plain',
   headers: [
    {name: 'From', value: 'Avisos <avisos@baccredomatic.cr>'},
    {name: 'Subject', value: 'Notificación de transacción'}
   ],
   body: {data: Buffer.from('Comercio: Ejemplo\nReferencia: '+ref+'\nTipo de Transacción: COMPRA\nMonto: USD 12.50').toString('base64url')}
  }
 });
 const ctx = {
  SpreadsheetApp: {openById: () => ({
   getSheetByName: name => sheets.get(name),
   insertSheet(name) {
    const rows = [];
    const sheet = {
     rows, getLastRow: () => rows.length, setFrozenRows() {},
     getRange(start, column, length, width) {
      return {
       getValues: () => rows.slice(start - 1, start - 1 + length),
       setNumberFormat() {},
       setValues(input) {input.forEach((row, offset) => {rows[start - 1 + offset] = [...row];});}
      };
     }
    };
    sheets.set(name, sheet);
    return sheet;
   }
  }), flush() {}},
  PropertiesService: {getScriptProperties: () => ({
   getProperty: name => properties.get(name),
   setProperty: (name, value) => properties.set(name, value),
   deleteProperty: name => properties.delete(name)
  })},
  LockService: {getScriptLock: () => ({tryLock: () => !locked, releaseLock() {}})},
  Utilities: {
   formatDate: (_, zone) => {assert.equal(zone, 'America/Costa_Rica'); return '2026-05-31';},
   base64DecodeWebSafe: s => Buffer.from(s, 'base64url'),
   newBlob: data => ({getDataAsString: () => data.toString('utf8')})
  },
  Gmail: {Users: {Messages: {
   list(_, options) {
    queries.push(options);
    const page = Number(options.pageToken || 0);
    if (failPage === page) {
     failPage = undefined;
     throw Error('synthetic quota error');
    }
    return {messages: [{id: page % 2 + 1}], nextPageToken: page < 11 ? String(page + 1) : ''};
   },
   get: (_, id) => message(id)
  }}}
 };
 return {api: runInNewContext(code + '\n({sincronizarLibertad, gmailParse, lfBody_})', ctx), properties, sheets, queries};
}

test('reanuda el punto guardado y conserva un solo aviso por referencia', () => {
 const {api, properties, sheets, queries} = fixture();
 api.sincronizarLibertad();
 const checkpoint = JSON.parse(properties.get('LF_WINDOW'));
 assert.equal(checkpoint.pageToken, '1');
 assert.equal(properties.has('LF_LAST'), false);
 for (let i=1; i<12; i++) api.sincronizarLibertad();
 assert.equal(queries[1].pageToken, '1');
 assert.equal(queries[0].q, queries[11].q);
 assert.equal(properties.has('LF_WINDOW'), false);
 assert.equal(properties.get('LF_LAST'), String(checkpoint.before * 1000));
 const rows = sheets.get('Movimientos').rows.slice(1);
 assert.equal(rows.length, 2);
 assert.deepEqual(Array.from(rows[0].slice(1, 5)), ['2026-05-31', 'pendingout', 12.5, 'USD']);
});

test('reintenta la página fallida y evita registrar detalles privados en Control', () => {
 const {api, properties, sheets, queries} = fixture({failPage: 1});
 api.sincronizarLibertad();
 assert.throws(() => api.sincronizarLibertad(), /Falló la sincronización/);
 assert.equal(JSON.parse(properties.get('LF_WINDOW')).pageToken, '1');
 assert.doesNotMatch(JSON.stringify(sheets.get('Control').rows), /synthetic quota error/);
 api.sincronizarLibertad();
 assert.equal(queries[2].pageToken, '1');
 assert.equal(sheets.get('Movimientos').rows.length, 3);
});

test('omite la ejecución cuando otra instancia tiene el bloqueo', () => {
 const {api, queries, sheets} = fixture({locked: true});
 api.sincronizarLibertad();
 assert.equal(queries.length, 0);
 assert.equal(sheets.size, 0);
});

test('rechaza avisos desconocidos, declinados y SINPE entrantes ambiguos', () => {
 const {api} = fixture();
 const body = 'Comercio: Ejemplo\nReferencia: 7\nTipo de Transacción: COMPRA\nMonto: CRC 2,000.00';
 assert.equal(api.gmailParse('Notificación de transacción', 'ejemplo@example.com', body, 'x', '2026-06-01'), null);
 assert.equal(api.gmailParse('Notificación de transacción declinada', 'aviso@baccredomatic.cr', body, 'x', '2026-06-01'), null);
 assert.equal(api.gmailParse('Notificación transacción SINPE', 'aviso@baccredomatic.cr', 'Movimiento recibido en su cuenta', 'x', '2026-06-01'), null);
});

test('lee un SINPE BAC con acentos HTML y separaciones entre celdas', () => {
 const {api}=fixture();
 const html='<table><tr><td>desde su cuenta</td><td>por un monto de 1,200.00 Colones</td></tr>'+
  '<tr><td>con el n&uacute;mero de referencia 12345</td><td>por concepto de Ejemplo,</td></tr>'+
  '<tr><td>la cual se aplic&oacute; correctamente el 01/06/2026</td></tr></table>';
 const body=api.lfBody_({mimeType:'text/html',body:{data:Buffer.from(html).toString('base64url')}});
 const tx=api.gmailParse('Notificacion Transaccion SINPE Movil','avisos@baccredomatic.cr',body,'example','2026-06-01');
 assert.equal(tx.type,'pendingout');
 assert.equal(tx.amount,1200);
 assert.equal(tx.currency,'CRC');
 assert.equal(tx.sourceRef,'12345');
});
