function gmailHistoryStart(date, days=45) {
 const midnight = Date.parse(date + 'T00:00:00Z');
 return new Date(midnight-days*86400000).toISOString().slice(0,10);
}

function gmailCostaRicaAfter(date) {
 if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
 const midnight = Date.parse(date + 'T00:00:00-06:00');
 if (!Number.isFinite(midnight)||new Date(midnight).toISOString().slice(0,10)!==date) return null;
 return Math.floor(midnight/1000)-1;
}

function gmailHistoricalNotice(notice) {
 if (notice.authenticated !== true) return null;
 return {...notice,type:'pendingout',cashEffect:false};
}

if(typeof module!=='undefined')module.exports={gmailHistoryStart,gmailCostaRicaAfter,gmailHistoricalNotice};

function classifyBacPurchase(notice, original) {
 const verified=notice.authenticated===true && notice.bankPurchase===true && Boolean(notice.sourceMessage);
 if(!verified)return null;
 if(original&&(original.type!=='pendingout'||original.id!==notice.id||original.sourceMessage!==notice.sourceMessage||
  original.date!==notice.date||original.currency!==notice.currency||original.amount!==notice.amount))return null;
 const movement=original||notice;
 return {...movement,type:notice.type==='credit'?'credit':'expense',bankPurchase:true,cashEffect:original?.cashEffect===true};
}

if(typeof module!=='undefined')module.exports.classifyBacPurchase=classifyBacPurchase;

function parseBacIncomingSinpe(subject, body) {
 if (!/^notificaci[oó]n (?:de transferencia|transacci[oó]n) sinpe m[oó]vil\b/i.test(subject.trim())) return null;
 const text = body.replace(/\s+/g, ' ');
 const match = text.match(/\brecibi[oó] una transferencia sinpe m[oó]vil con el n[uú]mero de referencia (\d+) a su n[uú]mero de tel[eé]fono \S+ por un monto de (\d+(?:\.\d{2})?|\d{1,3}(?:,\d{3})+(?:\.\d{2})?) (colones|d[oó]lares) por concepto (?:de )?(.+?), la cual se aplic[oó] correctamente el (\d{2})\/(\d{2})\/(\d{4}) a las ([01]\d|2[0-3]):([0-5]\d)\b/i);
 if (!match) return null;
 const [,sourceRef,value,currency,concept,day,month,year,hour,minute] = match;
 const date = year+'-'+month+'-'+day;
 if (gmailCostaRicaAfter(date) === null) return null;
 const amount = Number(value.replaceAll(',', ''));
 if (!Number.isFinite(amount) || amount <= 0) return null;
 return {
  sourceRef,date,amount,currency:/colones/i.test(currency)?'CRC':'USD',
  occurredAt:Date.parse(date+'T'+hour+':'+minute+':00-06:00'),
  type:'income',sinpeIn:true,category:'SINPE recibido',note:concept.trim()+' · aviso BAC'
 };
}

if(typeof module!=='undefined')module.exports.parseBacIncomingSinpe=parseBacIncomingSinpe;
