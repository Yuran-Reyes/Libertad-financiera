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
