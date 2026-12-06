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
function gmailParse(subject,from,body,msgid,localDate){if(!/@baccredomatic\.cr(?:>|$)/i.test(from)||/declinad[ao]|rechazad[ao]|fondosinsuficientes/i.test(subject+' '+body.slice(0,600)))return null;
if(/notificaci[oó]n de transacci[oó]n/i.test(subject)){const merchant=gmailField(body,'Comercio'),ref=gmailField(body,'Referencia'),kind=gmailField(body,'Tipo de Transacci[oó]n'),m=gmailField(body,'Monto').match(/^(CRC|USD)\s+([\d,.]+)$/i);if(!merchant||!/^\d+$/.test(ref)||kind.toUpperCase()!=='COMPRA'||!m)return null;const amount=gmailAmount(m[2]);if(!amount)return null;return {id:'gmail-bac-'+ref,date:gmailDate(subject)||localDate,type:'expense',amount,currency:m[1].toUpperCase(),category:gmailCategory(merchant),note:merchant+' · aviso BAC',source:'gmail',sourceRef:ref,sourceMessage:msgid,cashEffect:false}}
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
function sincronizarLibertad(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(1000))return;
 let control;
 try{
 const props=PropertiesService.getScriptProperties(),sid=props.getProperty('LF_SHEET');if(!sid)throw Error('Ejecute instalarLibertad primero.');
 const ss=SpreadsheetApp.openById(sid),mov=lfTab_(ss,'Movimientos',LF_HEADER),docs=lfTab_(ss,'Documentos',LF_DOC_HEADER);control=lfTab_(ss,'Control',['campo','valor']);
 const started=Date.now(),last=Number(props.getProperty('LF_LAST'))||0,from=last?Math.floor((last-48*3600000)/1000):Math.floor((started-45*86400000)/1000);
 const txIds=new Set(lfRows_(mov,10).map(r=>String(r[0]))),docIds=new Set(lfRows_(docs,5).map(r=>String(r[0])+'|'+r[3]));
 let pageToken,complete=true,added=0,documents=0,pages=0;
 do{
 const res=Gmail.Users.Messages.list('me',{q:'after:'+from+' '+LF_QUERY,maxResults:100,pageToken:pageToken});const newTx=[],newDocs=[];
 for(const item of res.messages||[]){
 if(Date.now()-started>240000){complete=false;break}
 const m=Gmail.Users.Messages.get('me',item.id,{format:'full'}),p=m.payload||{},h=Object.fromEntries((p.headers||[]).map(x=>[x.name.toLowerCase(),x.value])),subject=h.subject||'',sender=h.from||'',date=Utilities.formatDate(new Date(Number(m.internalDate)),LF_TZ,'yyyy-MM-dd');
 const body=lfBody_(p),t=gmailParse(subject,sender,body,m.id,date);
 if(t&&!txIds.has(t.id)){txIds.add(t.id);newTx.push([t.id,t.date,t.type,t.amount,t.currency,lfSafe_(t.category),lfSafe_(t.note),String(t.sourceRef),m.id,Number(m.internalDate)])}
 if(/estado de cuenta|colilla|comprobante de pago|aguinaldo/i.test(subject)){for(const part of lfParts_(p)){if(!/\.pdf$/i.test(part.filename||''))continue;const k=m.id+'|'+part.filename;if(!docIds.has(k)){docIds.add(k);newDocs.push([m.id,date,lfSafe_(subject),lfSafe_(part.filename),'Pendiente de extracción'])}}}
 }
 if(newTx.length){const range=mov.getRange(mov.getLastRow()+1,1,newTx.length,10);range.setNumberFormat('@');range.setValues(newTx);added+=newTx.length}
 if(newDocs.length){const range=docs.getRange(docs.getLastRow()+1,1,newDocs.length,5);range.setNumberFormat('@');range.setValues(newDocs);documents+=newDocs.length}
 pageToken=res.nextPageToken;pages++;
 if(pages>=10&&pageToken)complete=false;
 }while(pageToken&&complete);
 if(complete)props.setProperty('LF_LAST',String(started));
 control.getRange(2,1,5,2).setValues([['Ultima ejecución',new Date().toISOString()],['Estado',complete?'OK':'PARCIAL: revisar rango y cuota'],['Nuevos avisos',added],['Nuevos documentos',documents],['Intervalo minutos',15]]);
 }catch(e){if(control)control.getRange(2,1,2,2).setValues([['Ultima ejecución',new Date().toISOString()],['Estado','ERROR: '+lfSafe_(e.message||String(e))]]);throw e}finally{lock.releaseLock()}
}
function detenerLibertad(){ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='sincronizarLibertad').forEach(t=>ScriptApp.deleteTrigger(t))}
