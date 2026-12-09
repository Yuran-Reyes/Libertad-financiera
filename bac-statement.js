const reportMonths = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];

function bacReportDate(value) {
 const match = /^(\d{1,2})-([A-Z]{3})-(\d{2}|\d{4})$/i.exec(value ?? '');
 if (!match) return null;
 const month = reportMonths.indexOf(match[2].toUpperCase()) + 1;
 const year = match[3].length === 2 ? '20' + match[3] : match[3];
 if (!month) return null;
 const date = year + '-' + String(month).padStart(2,'0') + '-' + match[1].padStart(2,'0');
 const ms = Date.parse(date + 'T00:00:00Z');
 return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === date ? date : null;
}

function parseBacCardStatement(text) {
 const lines = text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toUpperCase().split('\n');
 const line = pattern => lines.find(value=>pattern.test(value)) || '';
 if (!line(/NUMERO DE TARJETA/) || !line(/LIMITE DE CREDITO/)) return null;
 const cut = bacReportDate(line(/FECHA DE CORTE:/).match(/FECHA DE CORTE:\s*([\w-]+)/)?.[1]);
 const due = bacReportDate(line(/FECHA LIMITE PAGO MINIMO:/).match(/FECHA LIMITE PAGO MINIMO:\s*([\w-]+)/)?.[1]);
 const total = line(/TOTAL PAGO MINIMO\s+[0-9]/);
 const amounts = /TOTAL PAGO MINIMO\s+([\d,]+\.\d{2})\s+([\d,]+\.\d{2})\s+TOTAL PAGO DE CONTADO\s+([\d,]+\.\d{2})\s+([\d,]+\.\d{2})(?:\s|$)/.exec(total);
 if (!cut || !due || due < cut || !amounts) return null;
 const [minimumCRC,minimumUSD,fullCRC,fullUSD] = amounts.slice(1).map(value=>Number(value.replaceAll(',','')));
 if ([minimumCRC,minimumUSD,fullCRC,fullUSD].some(value=>!Number.isFinite(value))) return null;
 const label=lines.findIndex(row=>/NUMERO DE TARJETA/.test(row));
 const last4=lines.slice(label,label+4).join(' ').match(/(?:[X*•][ -]?){8,15}(\d{4})(?!\d)/)?.[1];
 return {cut,due,minimumCRC,minimumUSD,fullCRC,fullUSD,...(last4?{last4}:{})};
}

function pdfTextRows(items) {
 const rows = new Map();
 for (const item of items) {
  if (!item.str?.trim()) continue;
  const y = Math.round(item.transform[5]);
  const row = rows.get(y) || [];
  row.push(item);
  rows.set(y,row);
 }
 return [...rows].sort(([a],[b])=>b-a).map(([,row])=>
  row.sort((a,b)=>a.transform[4]-b.transform[4]).map(item=>item.str).join(' ')).join('\n');
}

async function readBacStatement(data, parse=parseBacCardStatement) {
 const pdfjs = await import('./vendor/pdfjs/pdf.min.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs',location.href).href;
 const task = pdfjs.getDocument({data,isEvalSupported:false,isOffscreenCanvasSupported:false});
 try {
  const pdf = await task.promise;
  const pages = [];
  for (let number=1; number<=Math.min(2,pdf.numPages); number++){
   const page = await pdf.getPage(number);
   pages.push(pdfTextRows((await page.getTextContent()).items));
  }
  return parse(pages.join('\n'));
 } finally {
  await task.destroy();
 }
}

if (typeof module !== 'undefined') module.exports = {parseBacCardStatement,pdfTextRows};

function latestBacCardReports(entries) {
 const reports=entries.flatMap(entry=>Array.isArray(entry?.reports)?entry.reports:[])
  .filter(report=>report&&/^\d{4}-\d{2}-\d{2}$/.test(report.cut)&&/^\d{4}-\d{2}-\d{2}$/.test(report.due)&&
   [report.minimumCRC,report.minimumUSD,report.fullCRC,report.fullUSD].every(amount=>Number.isFinite(amount)&&amount>=0))
  .sort((a,b)=>b.cut.localeCompare(a.cut));
 const cards=new Map();
 for(const report of reports){
  const key=/^\d{4}$/.test(report.last4)?report.last4:'unknown';
  if(!cards.has(key))cards.set(key,report);
 }
 if(cards.size>1)cards.delete('unknown');
 return [...cards.values()];
}

if(typeof module!=='undefined')module.exports.latestBacCardReports=latestBacCardReports;

function statementNumericDate(value){
 const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value??'');
 if(!m)return null;
 const date=m[3]+'-'+m[2]+'-'+m[1];
 const instant=Date.parse(date+'T00:00:00Z');
 return Number.isFinite(instant)&&new Date(instant).toISOString().slice(0,10)===date?date:null;
}

function parseCoopecajaStatement(text){
 const normalized=text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toUpperCase();
 const cut=statementNumericDate(normalized.match(/FECHA DE CORTE:\s*(\d{2}\/\d{2}\/\d{4})/)?.[1]);
 const rows=normalized.split('\n').map(line=>line.trim()).filter(Boolean);
 const header=rows.findIndex(line=>/MONTO TOTAL DEL.*MONTO DE.*TASA NOMINAL.*SALDO ACTUAL/.test(line));
 const schedule=rows.findIndex(line=>/CUOTA EN TRANSITO.*FECHA DE.*FECHA DEL PROXIMO/.test(line));
 if(!cut||header<0||schedule<0||!rows.slice(header,header+3).some(line=>/LA CUOTA/.test(line)))return null;
 const terms=rows.slice(header+1,header+5).find(line=>/^\d[\d,]*\.\d{2}\s+\d[\d,]*\.\d{2}\s+\d+\.\d{2}\s*%/.test(line));
 const columns=terms?.match(/^([\d,]+\.\d{2})\s+([\d,]+\.\d{2})\s+(\d+\.\d{2})\s*%\s+([\d,]+\.\d{2})/);
 const amount=Number(columns?.[2]?.replaceAll(',',''));
 const nominalRate=Number(columns?.[3]);
 const reportedBalance=Number(columns?.[4]?.replaceAll(',',''));
 const scheduleLine=rows.slice(schedule+1,schedule+5).find(line=>(line.match(/\d{2}\/\d{2}\/\d{4}/g)||[]).length===2);
 const due=statementNumericDate(scheduleLine?.match(/\d{2}\/\d{2}\/\d{4}/g)?.[1]);
 const currency=/MONEDA DEL[\s\S]{0,600}\bCOL\b/.test(normalized)?'CRC':null;
 if(!due||!currency||!Number.isFinite(amount)||amount<=0)return null;
 return {cut,due,amount,currency,nominalRate,reportedBalance};
}

function parseCredixStatement(text){
 const normalized=text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toUpperCase();
 const cut=statementNumericDate(normalized.match(/FECHA DE CORTE\s*:?[ \t]*(\d{2}\/\d{2}\/\d{4})/)?.[1]);
 const due=statementNumericDate(normalized.match(/FECHA (?:Y HORA )?LIMITE DE PAGO MINIMO\s*:?[ \t]*(\d{2}\/\d{2}\/\d{4})/)?.[1]);
 const row=normalized.match(/TOTAL PAGO MINIMO\*?\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+TOTAL PAGO DE CONTADO\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})/);
 if(!cut||!due||due<cut||!row)return null;
 const [minimumCRC,minimumUSD,fullCRC,fullUSD]=row.slice(1).map(v=>Number(v.replaceAll('.','').replace(',','.')));
 if(![minimumCRC,minimumUSD,fullCRC,fullUSD].every(Number.isFinite))return null;
 return {cut,due,minimumCRC,minimumUSD,fullCRC,fullUSD};
}
if(typeof module!=='undefined')Object.assign(module.exports,{parseCoopecajaStatement,parseCredixStatement});

function parseCoopecajaCollection(subject, body){
 const normalize=value=>String(value||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/\s+/g,' ');
 if(!/\bgestion (?:de )?cobros?\b/i.test(normalize(subject)))return null;
 const match=normalize(body).match(/\bmonto pendiente correspondiente a sus creditos por un monto de ([\d,]+\.\d{2}) colones y capital social por un monto de ([\d,]+\.\d{2}) colones\b/i);
 if(!match)return null;
 const amounts=match.slice(1);
 if(amounts.some(value=>!/^\d+(?:\.\d{2})$|^\d{1,3}(?:,\d{3})+\.\d{2}$/.test(value)))return null;
 const [creditCents,capitalCents]=amounts.map(value=>Number(value.replace(/[,.]/g,'')));
 const total=creditCents+capitalCents;
 if(!Number.isSafeInteger(total)||total<=0)return null;
 return {amount:total/100,credits:creditCents/100,capitalSocial:capitalCents/100,currency:'CRC'};
}
if(typeof module!=='undefined')module.exports.parseCoopecajaCollection=parseCoopecajaCollection;

function parseBnCardStatement(text){
 const normalized=text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toUpperCase();
 const dueText=normalized.match(/FECHA LIMITE DE PAGO MINIMO\s*:?\s*(\d{2}\/\d{2}\/\d{4})/)?.[1];
 const minimum=currency=>normalized.match(new RegExp('(?:^|\\n)[ \\t]*(?:(\\d{2}/\\d{2}/\\d{4})[ \\t]+)?PAGO MINIMO EN '+currency+'[ \\t]+([\\d,]+\\.\\d{2})\\b'));
 const crc=minimum('COLONES'),usd=minimum('DOLARES');
 const due=statementNumericDate(dueText||crc?.[1]);
 if(!crc||!usd||!due||(!dueText&&!usd[1])||
  [crc[1],usd[1]].some(date=>date&&statementNumericDate(date)!==due))return null;
 const [minimumCRC,minimumUSD]=[crc[2],usd[2]].map(value=>Number(value.replaceAll(',','')));
 if(![minimumCRC,minimumUSD].every(v=>Number.isFinite(v)&&v>=0))return null;
 return {due,minimumCRC,minimumUSD};
}
if(typeof module!=='undefined')module.exports.parseBnCardStatement=parseBnCardStatement;
