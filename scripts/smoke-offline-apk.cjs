const { chromium, devices } = require(process.env.LF_PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
 const assets = process.argv[2];
 if (!assets) throw Error('Indique la carpeta assets/web extraída del APK.');
 const browser = await chromium.launch({executablePath:process.env.LF_CHROMIUM,args:['--no-sandbox']});
 try {
  const page = await browser.newPage({...devices['Pixel 7']});
  const errors = [];
  let listCalls=0;
  let profileStatus=200, profileReason='';
  let profileAddress='example@example.test';
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
  await page.addInitScript(()=>{
   window.LibertadAndroid={
    saveBackup:contents=>{window.savedBackup=contents},
    connectGoogle:()=>window.nativeGoogleReady(false),
    rememberGoogle:()=>{window.syncEnabled=true},
    googleSyncEnabled:()=>window.syncEnabled===true,
    disconnectGoogle:()=>{window.syncEnabled=false},
    checkForUpdate:()=>window.nativeUpdateStatus('Versión 1.1.4 disponible.','1.1.4')
   };
  });
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.hostname!=='appassets.androidplatform.net')return route.abort();
   if(url.pathname==='/google/gmail/users/me/profile')return route.fulfill({status:profileStatus,json:{emailAddress:profileAddress,reason:profileReason}});
   if(url.pathname==='/google/gmail/users/me/messages'){
    listCalls++;
    assert.match(url.searchParams.get('q'),/^after:\d+ /);
    const incomingOnly=url.searchParams.get('q').endsWith('subject:SINPE');
    return route.fulfill({json:{messages:incomingOnly?[{id:'def456'}]:[{id:'abc123'},{id:'def456'},{id:'fee456'}]}});
   }
   if(url.pathname==='/google/gmail/users/me/messages/abc123')return route.fulfill({json:{
    id:'abc123',internalDate:String(Date.now()-86400000),payload:{
     mimeType:'text/plain',
     headers:[{name:'Subject',value:'Notificación de transacción'},{name:'From',value:'avisos@baccredomatic.cr'},{name:'Authentication-Results',value:'mx.google.com; dmarc=pass header.from=baccredomatic.cr'}],
     body:{data:Buffer.from('Comercio: Ejemplo histórico\nReferencia: 7777\nTipo de Transacción: COMPRA\nMonto: CRC 1,250.00').toString('base64url')}
    }
   }});
   if(url.pathname==='/google/gmail/users/me/messages/def456')return route.fulfill({json:{
    id:'def456',internalDate:String(Date.now()-86400000),payload:{
     mimeType:'text/html',
     headers:[{name:'Subject',value:'Notificación Transacción SINPE MOVIL'},{name:'From',value:'avisos@baccredomatic.cr'},{name:'Authentication-Results',value:'mx.google.com; dmarc=pass header.from=baccredomatic.cr'}],
     body:{data:Buffer.from('<p>BAC le comunica que recibi&oacute; una transferencia SINPE MOVIL con el número de referencia 987654321012345 a su número de teléfono 7******1 por un monto de 2,500.00 Colones por concepto Prueba, la cual se aplicó correctamente el 07/12/2026 a las 11:30.</p>').toString('base64url')}
    }
   }});
   if(url.pathname==='/google/gmail/users/me/messages/fee456')return route.fulfill({json:{
    id:'fee456',internalDate:String(Date.now()-5000),payload:{
     mimeType:'text/plain',
     headers:[{name:'Subject',value:'Notificación Transacción SINPE MOVIL'},{name:'From',value:'avisos@baccredomatic.cr'},{name:'Authentication-Results',value:'mx.google.com; dmarc=pass header.from=baccredomatic.cr'}],
     body:{data:Buffer.from('Envió una transferencia desde su cuenta por un monto de 1,000.00 Colones con el número de referencia 3456789 por concepto de Ejemplo saliente, la cual se aplicó correctamente el 07/12/2026 a las 12:30.').toString('base64url')}
    }
   }});
   const file=path.join(assets,url.pathname.slice(1));
   if(!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file});
  });
  await page.goto('https://appassets.androidplatform.net/index.html');
  await page.getByText('Tus finanzas en este teléfono',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Abrir ajustes'}).click();
  await page.getByRole('button',{name:'Actualizar app'}).click();
  assert.equal(await page.locator('#native-update-status').textContent(),'Versión 1.1.4 disponible.');
  await page.locator('nav [data-go="inicio"]').click();
  await page.getByRole('button',{name:'Actualizar a 1.1.4'}).click();
  assert.equal(await page.locator('#inicio').isVisible(),true);
  await page.getByRole('button',{name:'Recuperar mi plan',exact:true}).click();
  assert.equal(await page.locator('#backupfile').isVisible(),true);
  await page.locator('nav [data-go="inicio"]').click();
  await page.getByRole('button',{name:'Ajustes',exact:true}).click();
  const backup={version:1,tx:[{id:'sample',date:'2026-12-07',type:'income',amount:15000,currency:'CRC',note:'Ejemplo',category:'Salario'}],debts:[],settings:{},emergency:{date:'2026-12-07',reportedAvailable:45000,pending:[]}};
  await page.locator('#backupfile').setInputFiles({name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
  await page.getByRole('button',{name:'Restaurar respaldo',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#cashsummary').innerText.includes('45'));
  await page.reload();
  assert.equal(await page.locator('#offlinewelcome').isVisible(),false);
  await page.locator('nav [data-go="mov"]').click();
  await page.getByRole('button',{name:'Ingresos',exact:true}).click();
  await page.getByText('Ejemplo',{exact:true}).waitFor();
  assert.match(await page.locator('#filtered-totals').innerText(),/Total de ingresos.*15\s?000/s);
  await page.getByRole('button',{name:'Gastos',exact:true}).click();
  assert.equal(await page.getByText('Ejemplo',{exact:true}).count(),0);
  assert.match(await page.locator('#filtered-totals').innerText(),/Total de gastos/);
  await page.getByRole('button',{name:'Ajustes',exact:true}).click();
  await page.getByRole('button',{name:'Exportar respaldo',exact:true}).click();
  assert.equal(await page.evaluate(()=>JSON.parse(window.savedBackup).emergency.reportedAvailable),45000);
  await page.locator('#native-sync').click();
  await page.waitForFunction(()=>document.querySelector('#gmailstatus').textContent.includes('Última consulta'));
  assert.match(await page.locator('#gmailstatus').textContent(),/3 correos encontrados.*3 nuevos guardados/);
  const history=await page.evaluate(()=>JSON.parse(localStorage.getItem('libertad-financiera-pwa-v1')));
  assert.equal(history.tx[1].type,'expense');
  assert.equal(history.tx[1].cashEffect,false);
  assert.equal(history.emergency.reportedAvailable,45000);
  assert.equal(history.tx[2].type,'income');
  assert.equal(history.tx[2].amount,2500);
  assert.equal(history.tx[2].cashEffect,false);
  await page.locator('nav [data-go="inicio"]').click();
  await page.locator('[data-sinpe-add]').click();
  assert.equal(await page.locator('[data-sinpe-add]').count(),0);
  await page.locator('nav [data-go="mov"]').click();
  await page.getByRole('button',{name:'Por revisar',exact:true}).click();
  await page.getByRole('button',{name:'Restar del disponible',exact:true}).click();
  assert.equal(await page.locator('[data-sinpe-out]').count(),0);
  await page.getByText(/Restado del disponible/).waitFor();
  assert.match(await page.locator('#cashsummary strong').textContent(),/46\s?500/);
  await page.locator('#native-sync').click();
  await page.waitForFunction(()=>document.querySelector('#gmailstatus').textContent.includes('3 ya guardados o descartados'));
  assert.equal(await page.locator('#gmailclient').isVisible(),false);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('libertad-financiera-pwa-v1')).tx.length),4);
  assert.match(await page.locator('#cashsummary strong').textContent(),/46\s?500/);
  const beforeReconnect=listCalls;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.waitForFunction(()=>document.querySelector('#native-sync').disabled===false);
  assert.equal(listCalls,beforeReconnect+1);
  await page.evaluate(()=>window.nativeResumeSync());
  assert.equal(listCalls,beforeReconnect+1);
  await page.getByRole('button',{name:'Ajustes',exact:true}).click();
  await page.locator('#backupfile').setInputFiles({name:'plan.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...backup,settings:{income:300000,living:120000},tx:[],emergency:{pending:[{id:'late-demo',name:'Cooperativa de ejemplo',amount:null,overdue:true},{id:'future-demo',name:'Tarjeta de ejemplo',amount:750,currency:'CRC',due:'2026-12-25',verificationOnly:true}]}}))});
  await page.getByRole('button',{name:'Recuperar datos del plan',exact:true}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('libertad-financiera-pwa-v1')).settings.income===300000);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('libertad-financiera-pwa-v1')).tx.length),4);
  await page.getByRole('heading',{name:'Atendé primero Cooperativa de ejemplo'}).waitFor();
  await page.getByRole('heading',{name:'Tu ruta de deudas a ahorro'}).waitFor();
  await page.getByText('Qué gastos podés recortar',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Ver pagos vencidos',exact:true}).click();
  await page.locator('#calendar').getByText('Cooperativa de ejemplo',{exact:true}).waitFor();
  assert.match(await page.locator('#calendar .overdue').innerText(),/fecha por confirmar.*Por confirmar/s);
  await page.locator('#calendar').getByText('Tarjeta de ejemplo',{exact:true}).waitFor();
  assert.match(await page.locator('#dailysummary').innerText(),/750.*total es parcial.*Para gastar/s);
  await page.getByRole('button',{name:'Ya lo pagué',exact:true}).click();
  assert.equal(await page.locator('#calendar').getByText('Tarjeta de ejemplo',{exact:true}).count(),0);
  profileStatus=401;
  await page.evaluate(()=>window.nativeGoogleReady(false));
  assert.match(await page.locator('#gmailstatus').textContent(),/Gmail 401/);
  profileStatus=403;
  await page.evaluate(()=>window.nativeGoogleReady(false));
  assert.match(await page.locator('#gmailstatus').textContent(),/Gmail API.*Gmail 403/);
  profileReason='api_disabled';
  await page.evaluate(()=>window.nativeGoogleReady(false));
  assert.match(await page.locator('#gmailstatus').textContent(),/deshabilitada.*Gmail 403/);
  profileReason='scope';
  await page.evaluate(()=>window.nativeGoogleReady(false));
  assert.match(await page.locator('#gmailstatus').textContent(),/permiso de lectura.*Gmail 403/);
  profileStatus=200;
  await page.evaluate(()=>window.nativeGoogleReady(false));
  assert.match(await page.locator('#gmailstatus').textContent(),/Última consulta/);
  profileAddress='different@example.test';
  await page.evaluate(()=>window.nativeGoogleReady(false));
  assert.match(await page.locator('#gmailstatus').textContent(),/misma cuenta/);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('libertad-financiera-pwa-v1')).tx.length),4);
  assert.deepEqual(errors,[]);
  console.log('Activos del APK: primer inicio sin acceso externo, importación, recarga, consulta, exportación y autorización de Google simuladas.');
 } finally {
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1});
