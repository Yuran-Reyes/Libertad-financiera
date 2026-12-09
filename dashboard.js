function dashboardPayments(debts, commitments, date) {
 const entries = [
  ...debts.filter(debt=>debt.minimum!==0 && (debt.due || debt.balance!==0 || debt.minimum>0))
   .map(debt=>({...debt,kind:'debt',amount:debt.minimum})),
  ...commitments.filter(item=>item.paid!==true)
   .map(item=>({...item,kind:'commitment',due:item.due||item.date}))
 ];
 const groups={overdue:[],next:[],undated:[]};
 for (const item of entries) {
  const valid=typeof item.due==='string' && /^\d{4}-\d{2}-\d{2}$/.test(item.due) &&
   Number.isFinite(Date.parse(item.due)) && new Date(item.due).toISOString().slice(0,10)===item.due;
  groups[item.overdue===true?'overdue':!valid?'undated':item.due<date?'overdue':'next'].push(item);
 }
 for (const list of [groups.overdue,groups.next]) list.sort((a,b)=>(a.due||'').localeCompare(b.due||''));
 return groups;
}

function movementMatches(movement, filter, month) {
 switch(filter){
  case 'expense': return ['expense','credit'].includes(movement.type);
  case 'income': return movement.type==='income';
  case 'review': return ['pendingin','pendingout'].includes(movement.type);
  case 'payment': return movement.type==='payment';
  case 'month': return movement.date.startsWith(month);
  default: return true;
 }
}

if(typeof module!=='undefined') module.exports={dashboardPayments,movementMatches};

function quarterPaymentPlan(groups, payday) {
 const scheduled=groups.next.filter(item=>!payday||item.due<=payday);
 const due=[...groups.overdue,...scheduled];
 const totals={CRC:0,USD:0};
 for(const item of due){
  if(item.kind==='statement'){
   totals.CRC+=item.crc;
   totals.USD+=item.usd;
  }else if(Number.isFinite(item.amount)){
   totals[item.currency==='USD'?'USD':'CRC']+=item.amount;
  }
 }
 return {totals,unknown:due.some(item=>item.kind!=='statement'&&!Number.isFinite(item.amount))||groups.undated.length>0};
}

if(typeof module!=='undefined')module.exports.quarterPaymentPlan=quarterPaymentPlan;
