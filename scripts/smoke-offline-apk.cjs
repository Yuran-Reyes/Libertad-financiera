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
  let profileAddress='example@example.test';
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
  await page.addInitScript(()=>{
   window.LibertadAndroid={
    saveBackup:contents=>{window.savedBackup=contents},
    connectGoogle:()=>window.nativeGoogleReady(false),
    rememberGoogle:()=>{},
    disconnectGoogle:()=>{}
   };
  });
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.hostname!=='appassets.androidplatform.net')return route.abort();
   if(url.pathname==='/google/gmail/users/me/profile')return route.fulfill({json:{emailAddress:profileAddress}});
   if(url.pathname==='/google/gmail/users/me/messages')return route.fulfill({json:{messages:[]}});
   const file=path.join(assets,url.pathname.slice(1));
   if(!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file});
  });
  await page.goto('https://appassets.androidplatform.net/index.html');
  await page.getByText('Tus finanzas en este teléfono',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Abrir ajustes'}).click();
  const backup={version:1,tx:[{id:'sample',date:'2026-12-07',type:'income',amount:15000,currency:'CRC',note:'Ejemplo',category:'Salario'}],debts:[],settings:{},emergency:{date:'2026-12-07',reportedAvailable:45000,pending:[]}};
  await page.locator('#backupfile').setInputFiles({name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
  await page.getByRole('button',{name:'Restaurar respaldo',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#cashsummary').innerText.includes('45'));
  await page.reload();
  assert.equal(await page.locator('#offlinewelcome').isVisible(),false);
  await page.locator('nav [data-go="mov"]').click();
  await page.getByRole('button',{name:'Ingresos',exact:true}).click();
  await page.getByText('Ejemplo',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Ajustes',exact:true}).click();
  await page.getByRole('button',{name:'Exportar respaldo',exact:true}).click();
  assert.equal(await page.evaluate(()=>JSON.parse(window.savedBackup).emergency.reportedAvailable),45000);
  await page.getByRole('button',{name:'Sincronizar',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#gmailstatus').textContent.includes('Última consulta'));
  assert.equal(await page.locator('#gmailclient').isVisible(),false);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('libertad-financiera-pwa-v1')).tx.length),1);
  profileAddress='different@example.test';
  await page.evaluate(()=>window.nativeGoogleReady(false));
  assert.match(await page.locator('#gmailstatus').textContent(),/misma cuenta/);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('libertad-financiera-pwa-v1')).tx.length),1);
  assert.deepEqual(errors,[]);
  console.log('Activos del APK: primer inicio sin acceso externo, importación, recarga, consulta, exportación y autorización de Google simuladas.');
 } finally {
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1});
