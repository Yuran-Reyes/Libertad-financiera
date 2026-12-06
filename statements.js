/* Importación local de estados de cuenta normalizados. */
function parseStatement(text) {
 const records = [];
 const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
 const field = /(?:"((?:[^"]|"")*)"|([^,"\n]*))([,\n]|$)/gy;
 let record = [];
 while (field.lastIndex < source.length) {
  const match = field.exec(source);
  if (!match || !match[0]) throw Error('El CSV contiene un campo inválido.');
  record.push((match[1] === undefined ? match[2] : match[1].replaceAll('""', '"')).trim());
  if (match[3] !== ',') {
   if (record.some(Boolean)) records.push(record);
   record = [];
  }
 }
 if (record.length) records.push([...record, '']);
 const header = records.shift();
 if (header?.join(',') !== 'fecha,referencia,moneda,monto,descripcion') throw Error('Revise los cinco encabezados del CSV.');
 if (!records.length || records.length > 500) throw Error('El archivo debe contener de 1 a 500 movimientos.');
 return records.map((row, index) => {
  const [date, reference, currency, amount, note] = row;
  const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date + 'T00:00:00Z') : NaN;
  const cents = /^-?\d+(?:\.\d{1,2})?$/.test(amount) ? Math.round(Number(amount) * 100) : NaN;
  if (row.length !== 5 || !Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date ||
      !/^[A-Za-z0-9_-]{1,80}$/.test(reference) || !['CRC', 'USD'].includes(currency) ||
      !Number.isSafeInteger(cents) || cents === 0 || !note || note.length > 300) {
   throw Error('Revise la fecha, referencia, moneda, monto y descripción del movimiento ' + (index + 1) + '.');
  }
  return { date, reference, currency, amount: Math.abs(cents) / 100, type: cents < 0 ? 'pendingout' : 'pendingin', note };
 });
}

function reconcileStatement(rows, existing, account, bank) {
 const tx = [...existing];
 const results = [];
 const seen = new Map();
 const conflicted = new Set();
 for (const row of rows) {
  const key = row.currency + ':' + row.reference;
  const previous = seen.get(key);
  if (previous && JSON.stringify(previous) !== JSON.stringify(row)) conflicted.add(key);
  seen.set(key, row);
 }
 for (const row of rows) {
  const key = row.currency + ':' + row.reference;
  const statementId = [bank, account, key].map(encodeURIComponent).join(':');
  const sameMovement = movement => movement.amount === row.amount && movement.date === row.date && movement.currency === row.currency;
  const imported = tx.find(movement => movement.statementId === statementId);
  const matches = tx.filter(movement => !movement.statementId && sameMovement(movement) &&
   bank === 'bac' && row.type === 'pendingout' && ['pendingout', 'expense', 'credit'].includes(movement.type) &&
   String(movement.id).startsWith('gmail-bac-') && String(movement.sourceRef) === row.reference);
  let status;
  if (conflicted.has(key) || imported && (!sameMovement(imported) || imported.statementDirection !== row.type)) status = 'Referencia en conflicto';
  else if (imported) status = 'Ya registrado';
  else if (matches.length === 1) {
   const match = matches[0];
   tx[tx.indexOf(match)] = { ...match, statementId, statementBank: bank, statementReference: row.reference, statementDirection: row.type };
   status = 'Aviso conciliado';
  } else if (tx.some(sameMovement)) status = 'Posible duplicado. Revisar';
  else {
   tx.push({ ...row, id: 'estado:' + statementId, statementId, statementBank: bank,
    statementReference: row.reference, statementDirection: row.type, category: 'Por clasificar', cashEffect: false });
   status = 'Nuevo pendiente';
  }
  results.push({ row, status });
 }
 return { tx, results };
}

if (typeof module !== 'undefined') module.exports = { parseStatement, reconcileStatement };
