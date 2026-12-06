// Libertad Financiera: instalar como script vinculado a una hoja PRIVADA.
// Servicio avanzado Gmail API v1 requerido. No envia ni modifica correos.
const LF_TZ='America/Costa_Rica';
const LF_HEADER=['id','date','type','amount','currency','category','note','sourceRef','sourceMessage','sourceReceived'];
const LF_DOC_HEADER=['messageId','date','subject','filename','status'];
const LF_QUERY='-in:spam -in:trash {from:(baccredomatic.cr) subject:"estado de cuenta" subject:"estado de cuentas" subject:"colilla" subject:"comprobante de pago" subject:"aguinaldo" subject:"notificacion de transaccion" subject:"SINPE"}';
function gmailField(body,label){const m=body.match(new RegExp('(?:^|\\n)\\s*'+label+'\\s*:\\s*([^\\r\\n]+)','i'));return m?m[1].trim():''}
function gmailAmount(s){const a=String(s).trim();if(!/^\d{1,3}(?:,\d{3})*(?:\.\d{2})?$|^\d+(?:\.\d{2})?$/.test(a))return null;const n=Number(a.replace(/,/g,''));return Number.isFinite(n)&&n>0?n:null}
function gmailDate(s){const m=s.match(/(\d{2})[/-](\d{2})[/-](\d{4})/);return m?m[3]+'-'+m[2]+'-'+m[1]:null}
function gmailCategory(name){return /NETFLIX|SPOTIFY|SUNO|DISNEY|PRIME VIDEO|CHATGPT|GOOGLE ONE/i.test(name)?'Suscripciones':/TACO BELL|BURGER KING|RESTAURANT|PIZZA|MC DONALD/i.test(name)?'Alimentación':/GASOLINA|DELTA EL CRUCE|UNOPETROL|ESTACION DE SERVICIO/i.test(name)?'Gasolina':/SUPERMERCADO|WALMART|MAXI PALI|MAS Y MAS/i.test(name)?'Supermercado':'Por clasificar'}
function gmailParse(subject,from,body,msgid,localDate){const mailbox=(from.match(/<([^<>]+)>\s*$/)?.[1]||from).trim();if(!/^[^@<>\s]+@baccredomatic\.cr$/i.test(mailbox)||/declinad[ao]|rechazad[ao]|fondosinsuficientes/i.test(subject+' '+body.slice(0,600)))return null;
if(/notificaci[oó]n de transacci[oó]n/i.test(subject)){const merchant=gmailField(body,'Comercio'),ref=gmailField(body,'Referencia'),kind=gmailField(body,'Tipo de Transacci[oó]n'),m=gmailField(body,'Monto').match(/^(CRC|USD)\s+([\d,.]+)$/i);if(!merchant||!/^\d+$/.test(ref)||kind.toUpperCase()!=='COMPRA'||!m)return null;const amount=gmailAmount(m[2]);if(!amount)return null;return {id:'gmail-bac-'+ref,date:gmailDate(subject)||localDate,type:'pendingout',amount,currency:m[1].toUpperCase(),category:gmailCategory(merchant),note:merchant+' · aviso BAC',source:'gmail',sourceRef:ref,sourceMessage:msgid,cashEffect:false}}
if(/notificaci[oó]n transacci[oó]n sinpe/i.test(subject)){const m=body.match(/por un monto de\s+([\d,.]+)\s+(Colones|D[oó]lares)\s+con el n[uú]mero de referencia\s+(\d+)\s+por concepto de\s+(.+?),\s+la cual se aplic[oó] correctamente el\s+(\d{2}\/\d{2}\/\d{4})/i);if(!m||!/desde su cuenta/i.test(body))return null;const amount=gmailAmount(m[1]);if(!amount)return null;return {id:'gmail-bac-'+m[3],date:gmailDate(m[5]),type:'pendingout',amount,currency:/colones/i.test(m[2])?'CRC':'USD',category:'SINPE pendiente',note:m[4].replace(/_+/g,' ').trim()+' · aviso BAC',source:'gmail',sourceRef:m[3],sourceMessage:msgid,cashEffect:false}}return null}

function instalarLibertad(){
 const ss=SpreadsheetApp.getActiveSpreadsheet();if(!ss)throw new Error('Abra Apps Script desde Extensiones de su hoja privada.');
 PropertiesService.getScriptProperties().setProperty('LF_SHEET',ss.getId());
 lfTab_(ss,'Movimientos',LF_HEADER);lfTab_(ss,'Documentos',LF_DOC_HEADER);lfTab_(ss,'Control',['campo','valor']);
 // Solo elimina activadores de ESTA funcion.
 ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='sincronizarLibertad').forEach(t=>ScriptApp.deleteTrigger(t));
 ScriptApp.newTrigger('sincronizarLibertad').timeBased().everyMinutes(15).create();
 sincronizarLibertad();
}
function lfTab_(ss,name,header){let sh=ss.getSheetByName(name);if(!sh){sh=ss.insertSheet(name);sh.getRange(1,1,1,header.length).setValues([header]);sh.setFrozenRows(1)}else if(sh.getLastRow()===0){sh.getRange(1,1,1,header.length).setValues([header]);sh.setFrozenRows(1)}else if(sh.getRange(1,1,1,header.length).getValues()[0].join('|')!==header.join('|'))throw Error('Encabezados no coinciden en '+name);return sh}
function lfRows_(sh,n){return sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,n).getValues():[]}
function lfSafe_(s){s=String(s??'');return /^[=+\-@\t\r]/.test(s)?"'"+s:s}
function lfDecode_(s){if(!s)return '';try{return Utilities.newBlob(Utilities.base64DecodeWebSafe(s)).getDataAsString('UTF-8')}catch(e){return ''}}
function lfParts_(p){return [p,...(p.parts||[]).flatMap(lfParts_)]}
function lfBody_(p){const parts=lfParts_(p),plain=parts.filter(x=>x.mimeType==='text/plain').map(x=>lfDecode_(x.body?.data)).join('\n');if(plain.trim())return plain;return parts.filter(x=>x.mimeType==='text/html').map(x=>lfDecode_(x.body?.data)).join('\n').replace(/<\/(?:p|div|tr|td|li)>|<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&#(?:243|xF3);/gi,'ó').replace(/&#(?:250|xFA);/gi,'ú')}
// Las ventanas cerradas se guardan antes de consultar. Un reintento conserva
// el rango y puede repetir una página sin duplicar las filas que ya se escribieron.
function lfWindow_(props, now) {
 const saved = props.getProperty('LF_WINDOW');
 if (saved) return JSON.parse(saved);
 const last = Number(props.getProperty('LF_LAST')) || 0;
 const window = {
  after: last ? Math.floor((last - 48 * 3600000) / 1000) : Math.floor((now - 45 * 86400000) / 1000),
  before: Math.floor(now / 1000),
  pageToken: ''
 };
 props.setProperty('LF_WINDOW', JSON.stringify(window));
 return window;
}

function lfAppend_(sheet, rows) {
 if (!rows.length) return;
 const range = sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length);
 range.setNumberFormat('@');
 range.setValues(rows);
}

function lfReadMessage_(id, txIds, docIds, newTx, newDocs) {
 const message = Gmail.Users.Messages.get('me', id, {format: 'full'});
 const payload = message.payload || {};
 const headers = Object.fromEntries((payload.headers || []).map(h => [h.name.toLowerCase(), h.value]));
 const subject = headers.subject || '';
 const received = Number(message.internalDate);
 const date = Utilities.formatDate(new Date(received), LF_TZ, 'yyyy-MM-dd');
 const tx = gmailParse(subject, headers.from || '', lfBody_(payload), message.id, date);
 if (tx && !txIds.has(tx.id)) {
  txIds.add(tx.id);
  newTx.push([tx.id, tx.date, 'pendingout', tx.amount, tx.currency, lfSafe_(tx.category), lfSafe_(tx.note), String(tx.sourceRef), message.id, received]);
 }
 if (!/estado de cuenta|colilla|comprobante de pago|aguinaldo/i.test(subject)) return;
 for (const part of lfParts_(payload)) {
  if (!/\.pdf$/i.test(part.filename || '')) continue;
  const filename = lfSafe_(part.filename);
  const key = message.id + '|' + part.filename;
  if (docIds.has(key)) continue;
  docIds.add(key);
  newDocs.push([message.id, date, lfSafe_(subject), filename, 'Pendiente de extracción']);
 }
}

function sincronizarLibertad() {
 const lock = LockService.getScriptLock();
 if (!lock.tryLock(1000)) return;
 let control;
 try {
  const props = PropertiesService.getScriptProperties();
  const sid = props.getProperty('LF_SHEET');
  if (!sid) throw Error('Ejecute instalarLibertad primero.');
  const ss = SpreadsheetApp.openById(sid);
  const mov = lfTab_(ss, 'Movimientos', LF_HEADER);
  const docs = lfTab_(ss, 'Documentos', LF_DOC_HEADER);
  control = lfTab_(ss, 'Control', ['campo', 'valor']);
  const started = Date.now();
  const window = lfWindow_(props, started);
  const txIds = new Set(lfRows_(mov, LF_HEADER.length).map(row => String(row[0])));
  const docIds = new Set(lfRows_(docs, LF_DOC_HEADER.length).map(row => row[0] + '|' + row[3]));
  let complete = false;
  let added = 0;
  let documents = 0;
  for (let page = 0; page < 10 && Date.now() - started < 210000; page++) {
   const options = {q: 'after:' + window.after + ' before:' + window.before + ' ' + LF_QUERY, maxResults: 25};
   if (window.pageToken) options.pageToken = window.pageToken;
   let result;
   try {
    result = Gmail.Users.Messages.list('me', options);
   } catch (error) {
    if (!window.pageToken || !/invalid page token|page token.*expired/i.test(String(error.message))) throw error;
    window.pageToken = '';
    props.setProperty('LF_WINDOW', JSON.stringify(window));
    break;
   }
   const newTx = [];
   const newDocs = [];
   let pageComplete = true;
   for (const item of result.messages || []) {
    if (Date.now() - started > 240000) {
     pageComplete = false;
     break;
    }
    try {
     lfReadMessage_(item.id, txIds, docIds, newTx, newDocs);
    } catch (error) {
     // Gmail puede eliminar un mensaje después de devolverlo en la lista.
     if (!/requested entity was not found|message not found/i.test(String(error.message))) throw error;
    }
   }
   lfAppend_(mov, newTx);
   lfAppend_(docs, newDocs);
   SpreadsheetApp.flush();
   added += newTx.length;
   documents += newDocs.length;
   if (!pageComplete) break;
   if (!result.nextPageToken) {
    props.setProperty('LF_LAST', String(window.before * 1000));
    props.deleteProperty('LF_WINDOW');
    complete = true;
    break;
   }
   window.pageToken = result.nextPageToken;
   props.setProperty('LF_WINDOW', JSON.stringify(window));
  }
  control.getRange(2, 1, 5, 2).setValues([
   ['Ultima ejecución', new Date().toISOString()],
   ['Estado', complete ? 'OK' : 'PARCIAL: se reanudará automáticamente'],
   ['Nuevos avisos', added],
   ['Nuevos documentos', documents],
   ['Intervalo minutos', 15]
  ]);
 } catch (error) {
  if (control) control.getRange(2, 1, 2, 2).setValues([
   ['Ultima ejecución', new Date().toISOString()],
   ['Estado', 'ERROR: consulte el estado de ejecución del script']
  ]);
  // El mensaje original del proveedor puede contener identificadores privados.
  throw Error('Falló la sincronización de Gmail o Sheets. La ventana se conserva para el reintento.');
 } finally {
  lock.releaseLock();
 }
}

function detenerLibertad() {
 ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sincronizarLibertad').forEach(t => ScriptApp.deleteTrigger(t));
 const sid = PropertiesService.getScriptProperties().getProperty('LF_SHEET');
 if (sid) lfTab_(SpreadsheetApp.openById(sid), 'Control', ['campo', 'valor']).getRange(3, 1, 1, 2).setValues([['Estado', 'DETENIDA']]);
}
