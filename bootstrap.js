(() => {
  const form = document.getElementById('entry-form');
  const notice = document.getElementById('startup-notice');
  const message = document.getElementById('startup-message');
  const controls = ['entry-fields', 'entry-submit', 'open-about', 'go-home'].map(id => document.getElementById(id));
  let ready = false, failed = false;
  const blockSubmit = event => { if (!ready) { event.preventDefault(); event.stopImmediatePropagation(); } };
  form.addEventListener('submit', blockSubmit, true);
  const fail = text => {
    failed = true; document.body.dataset.bootState = 'failed';
    for (const control of controls) control.disabled = true;
    message.textContent = text; notice.hidden = false; notice.setAttribute('role', 'alert');
  };
  if (!['http:', 'https:'].includes(location.protocol)) {
    fail('This app needs its local service. Double-click Open Home Decision.cmd in the project folder, then open the localhost URL it shows. Opening index.html directly cannot start the app.');
    return;
  }
  const scriptURL = new URL(document.currentScript.src);
  const appURL = new URL('./app.js', scriptURL);
  if (scriptURL.searchParams.has('v')) appURL.searchParams.set('v', scriptURL.searchParams.get('v'));
  const timer = setTimeout(() => fail('The app did not finish starting. Please reload this page. Your saved projects have not been removed.'), 10000);
  import(appURL.href).then(() => {
    clearTimeout(timer);
    if (failed) return;
    ready = true; document.body.dataset.bootState = 'ready';
    for (const control of controls) control.disabled = ['entry-fields','entry-submit'].includes(control.id)&&(document.body.dataset.authState!=='signed-in'||document.body.dataset.projectCapacity==='full');
    notice.hidden = true;
  }).catch(error => {
    clearTimeout(timer);
    console.error('Home Decision startup failed.', error);
    fail('The app could not load. Please reload this page. Your saved projects have not been removed.');
  });
})();
