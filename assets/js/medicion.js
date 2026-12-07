/* Medición del sitio: Google Analytics 4 y seguimiento de Clientify, con consentimiento de cookies.
   Se carga en el <head> de cada página, antes que el formulario de Clientify.

   - GA4 mide desde que entra la persona; el aviso de cookies le da la opción de rechazar (Google Consent Mode v2).
     Si rechaza, no se carga GA4 y se borran sus cookies de Analytics.
   - El seguimiento de Clientify (CRM) se carga siempre.
   - Al enviarse el formulario de Clientify se manda "generate_lead" a GA4.
   - Novix no usa el Pixel de Meta: se bloquea la copia que intenta cargar el formulario de Clientify.
   - En la vista previa local (localhost) no se envía nada a ningún servicio. */
(function () {
  var GA4_ID = 'G-5WBGN57CX6';   // propiedad de Analytics de Novix (flujo "Novix", https://novix.com)
  var CLIENTIFY_CODE = 'CF-17491-17491-369HY';
  var FORMS = { es: '296635', en: '296644', pt: '296642' };
  var KEY = 'novix-cookies';         // 'aceptadas' | 'rechazadas'

  var w = window, d = document;
  var live = !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && location.protocol !== 'file:';
  // Modo prueba (solo vista previa): corre toda la lógica pero sin cargar ni enviar nada a Google ni a Clientify.
  var prueba = false;
  try { prueba = !live && localStorage.getItem('novix-medicion-prueba') === '1'; } catch (e) {}
  if (prueba) live = true;
  w.NOVIX_TRACK = live;

  function lang() {
    var l = (new URLSearchParams(location.search).get('lang')) || d.documentElement.lang || 'es';
    return FORMS[l] ? l : 'es';
  }
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function store(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  /* ---------- Google Analytics 4 con Consent Mode v2 ---------- */
  w.dataLayer = w.dataLayer || [];
  function gtag() { w.dataLayer.push(arguments); }
  w.gtag = gtag;
  var rechazo = stored() === 'rechazadas';
  gtag('consent', 'default', {
    ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',   // sin publicidad
    analytics_storage: rechazo ? 'denied' : 'granted',
    functionality_storage: 'granted', security_storage: 'granted'
  });

  var gaLoaded = false, granted = false;
  var realAppend = Node.prototype.appendChild, realInsert = Node.prototype.insertBefore;

  function loadScript(src) {
    if (prueba) { (w.NOVIX_PRUEBA = w.NOVIX_PRUEBA || []).push(src); return; }
    var s = d.createElement('script'); s.async = true; s.src = src; s.setAttribute('data-novix', '1');
    realAppend.call(d.head, s);
  }

  function loadGA() {
    if (gaLoaded || !live) return;
    gaLoaded = true;
    gtag('js', new Date());
    gtag('config', GA4_ID);            // una sola page_view por visita
    loadScript('https://www.googletagmanager.com/gtag/js?id=' + GA4_ID);
  }

  /* ---------- Aviso de formulario enviado ---------- */
  // El formulario de Clientify llama fbq('track','Form submitted') cuando se envía bien.
  // Definimos fbq nosotros: así Clientify no carga el Pixel de Meta y nos enteramos del envío.
  w.fbq = function (cmd, name) {
    if (cmd === 'track' && name === 'Form submitted') onLead();
  };
  w.fbq.loaded = true; w.fbq.queue = []; w.fbq.push = w.fbq; w.fbq.version = '2.0';

  /* ---------- Conversión: formulario enviado ---------- */
  var leadSent = false;
  function onLead() {
    if (leadSent) return; leadSent = true; setTimeout(function () { leadSent = false; }, 3000);
    var l = lang();
    gtag('event', 'generate_lead', { language: l, form_id: FORMS[l], page_location: location.href });
  }

  /* ---------- Evitar la segunda carga de gtag.js (y el código de Meta) que agrega el formulario de Clientify ---------- */
  function blocked(node) {
    if (!node || node.nodeName !== 'SCRIPT' || node.getAttribute('data-novix')) return false;
    var src = node.getAttribute('src') || '';
    return /googletagmanager\.com\/gtag\/js(\?|$)/.test(src) || /connect\.facebook\.net\/.*\/fbevents\.js/.test(src);
  }
  Node.prototype.appendChild = function (node) { return blocked(node) ? node : realAppend.call(this, node); };
  Node.prototype.insertBefore = function (node, ref) { return blocked(node) ? node : realInsert.call(this, node, ref); };

  /* ---------- Consentimiento ---------- */
  function grant() {
    granted = true;
    gtag('consent', 'update', { analytics_storage: 'granted' });
    loadGA();
  }
  function borrarCookiesGA() {
    d.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (!/^_ga/.test(n)) return;
      var dom = location.hostname.replace(/^www\./, '');
      ['', '; domain=' + dom, '; domain=.' + dom].forEach(function (x) {
        d.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + x;
      });
    });
  }
  if (!rechazo) grant();          // se mide salvo que la persona haya rechazado

  /* ---------- Seguimiento de Clientify (CRM) ---------- */
  if (live && typeof w.trackerCode === 'undefined') {
    (function (u, o) {
      w[o] = w[o] || function () { (w[o].q = w[o].q || []).push(arguments); };
      loadScript(u);
    })('https://analytics.clientify.net/tracker.js', 'ana');
    w.ana('setTrackerUrl', 'https://analytics.clientify.net');
    w.ana('setTrackingCode', CLIENTIFY_CODE);
    w.ana('trackPageview');
  }

  /* ---------- Formulario de Clientify: se carga recién cuando la persona se acerca a él ----------
     Hace lo mismo que el código de Clientify (superforms/script/<id>.js), pero sin document.write, para que
     el formulario (más de 2 MB) no frene la carga de la página. */
  function cargarFormulario(caja) {
    if (caja.getAttribute('data-cargado')) return;
    caja.setAttribute('data-cargado', '1');
    var id = FORMS[lang()];
    var rnd = ''; for (var i = 0; i < 5; i++) rnd += 'abcdefghijklmnopqrstuvw'.charAt(Math.floor(Math.random() * 23));
    var n = 0;
    try { var u = localStorage.getItem('unid'); n = u != null ? Number(u) + 1 : 0; localStorage.setItem('unid', n); } catch (e) {}
    var lugar = d.createElement('div'); lugar.id = '_form_embedformselectorc' + rnd; caja.appendChild(lugar);
    var d1 = d.createElement('div'); d1.id = '17491'; d1.className = 'id1' + rnd; d.body.appendChild(d1);
    var d2 = d.createElement('div'); d2.id = id; d2.className = 'id2' + rnd; d.body.appendChild(d2);
    var s = d.createElement('script'); s.async = false; s.type = 'text/javascript'; s.className = 'loadjs'; s.id = n;
    s.src = 'https://api.clientify.net/static/js/superformbuilderembedv2/launcher/clientify_regularembed.js?' + rnd;
    realAppend.call(d.head, s);
  }
  function formularios() {
    var cajas = d.querySelectorAll('.cf-form[data-clientify]');
    if (!cajas.length) return;
    if (!('IntersectionObserver' in w)) { cajas.forEach(cargarFormulario); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); cargarFormulario(e.target); } });
    }, { rootMargin: '800px 0px' });
    cajas.forEach(function (c) { io.observe(c); });
  }

  /* ---------- Banner de cookies ---------- */
  var TXT = {
    es: { msg: 'Usamos cookies de Google Analytics para medir las visitas y mejorar el sitio. Si lo prefiere, puede rechazarlas.',
          ok: 'Aceptar', no: 'Rechazar', label: 'Aviso de cookies', pref: 'Configurar cookies' },
    en: { msg: 'We use Google Analytics cookies to measure visits and improve the site. You can decline them if you prefer.',
          ok: 'Accept', no: 'Decline', label: 'Cookie notice', pref: 'Cookie settings' },
    pt: { msg: 'Usamos cookies do Google Analytics para medir as visitas e melhorar o site. Se preferir, você pode recusá-los.',
          ok: 'Aceitar', no: 'Recusar', label: 'Aviso de cookies', pref: 'Configurar cookies' }
  };

  function banner() {
    var old = d.getElementById('cookie-banner'); if (old) old.remove();
    var t = TXT[lang()];
    var b = d.createElement('div');
    b.id = 'cookie-banner'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-live', 'polite'); b.setAttribute('aria-label', t.label);
    b.innerHTML = '<div class="cb-in"><p class="cb-txt"></p><div class="cb-btns">' +
      '<button type="button" class="btn btn-line cb-no"></button><button type="button" class="btn btn-navy cb-ok"></button></div></div>';
    b.querySelector('.cb-txt').textContent = t.msg;
    b.querySelector('.cb-ok').textContent = t.ok;
    b.querySelector('.cb-no').textContent = t.no;
    b.querySelector('.cb-ok').onclick = function () { store('aceptadas'); b.remove(); if (!granted) grant(); };
    b.querySelector('.cb-no').onclick = function () {
      store('rechazadas'); b.remove();
      if (granted) { gtag('consent', 'update', { analytics_storage: 'denied' }); borrarCookiesGA(); location.reload(); }
    };
    d.body.appendChild(b);
  }

  function prefsLink() {
    // "Configurar cookies" en el pie de página: vuelve a mostrar el aviso
    var a = d.querySelector('footer a[data-cookies]');
    if (a) a.onclick = function (e) { e.preventDefault(); banner(); };
  }

  var css = '#cookie-banner{position:fixed;left:16px;right:16px;bottom:16px;z-index:90;background:var(--white,#fff);color:var(--ink,#1D1D1B);' +
    'border:1px solid var(--line,#DCDDDF);border-top:2px solid var(--navy,#005B9D);box-shadow:0 24px 50px -24px rgba(29,29,27,.35);max-width:1100px;margin:0 auto;}' +
    '#cookie-banner .cb-in{display:flex;align-items:center;gap:28px;padding:20px 24px;}' +
    '#cookie-banner .cb-txt{flex:1;margin:0;font-size:14.5px;line-height:1.55;color:var(--gray,#5F6062);}' +
        '#cookie-banner .cb-btns{display:flex;gap:10px;flex-shrink:0;}' +
    '#cookie-banner .btn{margin:0;}' +
    '@media (max-width:720px){#cookie-banner .cb-in{flex-direction:column;align-items:stretch;gap:16px;padding:18px;}#cookie-banner .cb-btns .btn{flex:1;justify-content:center;}}';

  function start() {
    var st = d.createElement('style'); st.textContent = css; d.head.appendChild(st);
    prefsLink();
    formularios();
    var v = stored();
    if (v !== 'aceptadas' && v !== 'rechazadas') banner();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();

  w.novixCookies = { banner: banner, aceptadas: function () { return granted; } };
})();
