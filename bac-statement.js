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

async function readBacStatement(data) {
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
  return parseBacCardStatement(pages.join('\n'));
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
