/* Gym Rat · entrada con Supabase y puente window.claude.use("db"/"user") para la app. */
(function () {
  var cfg = window.SUPA || {};
  window.GYM = true;
  var sb = window.supabase.createClient(cfg.url, cfg.anon, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'gymrat-auth' } });
  window.sb = sb;
  var ready, lista = new Promise(function (r) { ready = r; });
  var uid = null;

  function snap(path, row) {
    return { id: path.split('/').pop(), exists: !!row, data: function () { return row ? JSON.parse(JSON.stringify(row.data)) : undefined; }, metadata: { fromCache: false, hasPendingWrites: false } };
  }
  function fail(r) { if (r.error) { var e = new Error(r.error.message); e.code = r.error.code; throw e; } return r; }
  function docRef(path) {
    return {
      id: path.split('/').pop(), path: path,
      get: async function () { var r = fail(await sb.from('gym_docs').select('data').eq('path', path).maybeSingle()); return snap(path, r.data); },
      set: async function (d) { fail(await sb.from('gym_docs').upsert({ user_id: uid, path: path, data: d, updated_at: new Date().toISOString() }, { onConflict: 'user_id,path' })); },
      delete: async function () { fail(await sb.from('gym_docs').delete().eq('path', path)); },
      collection: function (sub) { return colRef(path + '/' + sub); }
    };
  }
  function colRef(path) {
    return {
      path: path, doc: function (id) { return docRef(path + '/' + id); },
      get: async function () {
        var out = [], from = 0;
        for (;;) {
          var r = fail(await sb.from('gym_docs').select('path,data').like('path', path + '/%').order('path').range(from, from + 999));
          out = out.concat(r.data || []); if (!r.data || r.data.length < 1000) break; from += 1000;
        }
        var docs = out.filter(function (x) { return x.path.slice(path.length + 1).indexOf('/') < 0; }).map(function (x) { return snap(x.path, x); });
        return { docs: docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } };
      }
    };
  }
  var db = { doc: docRef, collection: colRef };
  var user = { id: async function () { return uid; }, isOwner: async function () { return true; } };
  window.claude = { use: function (n) { return n === 'db' ? lista.then(function () { return db; }) : n === 'user' ? lista.then(function () { return user; }) : Promise.resolve(null); } };
  window.gymSignOut = async function () { try { await sb.auth.signOut(); } catch (e) {} try { localStorage.removeItem('miplan-salud-v1'); localStorage.removeItem('miplan-salud-v1-draft'); } catch (e) {} location.replace(location.pathname); };
  window.gymStepsUrl = function () { return cfg.url + '/rest/v1/rpc/gym_pasos?apikey=' + cfg.anon; };
  window.gymSetPassword = async function (pw) { var r = await sb.auth.updateUser({ password: pw }); if (r.error) throw r.error; return true; };
  window.gymToken = async function (nueva) { var r = await sb.rpc('gym_token', { nueva: !!nueva }); if (r.error) throw r.error; return r.data; };
  window.gymReloadDay = async function (k) { var r = await sb.from('gym_docs').select('data').eq('path', 'data/users/' + uid + '/profile/days/' + k).maybeSingle(); return r.data ? r.data.data : null; };

  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function box(html) {
    var d = document.getElementById('gym-login') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'gym-login' }));
    d.innerHTML = '<form class="gl" novalidate><img src="icono-192.png" alt="" width="96" height="96"><h1>Gym Rat</h1>' + html + '<p class="gl-msg" role="alert"></p></form>';
    return d.querySelector('form');
  }
  function msg(f, t) { f.querySelector('.gl-msg').textContent = t; }
  function loginForm() {
    var f = box('<p>Tu compañero de gimnasio. Entra con tu email.</p><label for="gl-e">Email</label><input id="gl-e" type="email" autocomplete="username" required>' +
      '<label for="gl-p">Contraseña</label><input id="gl-p" type="password" autocomplete="current-password" required><button type="submit">Entrar</button>' +
      '<button type="button" class="alt" id="gl-r">He olvidado mi contraseña</button><p class="small">Por ahora la app es solo con invitación.</p>');
    f.addEventListener('submit', async function (e) {
      e.preventDefault(); msg(f, 'Entrando…');
      var r = await sb.auth.signInWithPassword({ email: f.querySelector('#gl-e').value.trim(), password: f.querySelector('#gl-p').value });
      if (r.error) msg(f, /invalid/i.test(r.error.message) ? 'Email o contraseña incorrectos.' : 'No he podido entrar. Prueba otra vez.');
    });
    f.querySelector('#gl-r').addEventListener('click', async function () {
      var em = f.querySelector('#gl-e').value.trim(); if (!em) { msg(f, 'Escribe tu email arriba.'); return; }
      var r = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname });
      msg(f, r.error ? 'Ahora no puedo enviar el correo. Pídele a Anne que te cambie la contraseña.' : 'Te he enviado un correo para poner una contraseña nueva.');
    });
  }
  function newPassForm() {
    var f = box('<p>Elige tu contraseña nueva.</p><label for="gl-n">Contraseña nueva (mínimo 8)</label><input id="gl-n" type="password" autocomplete="new-password" minlength="8" required><button type="submit">Guardar y entrar</button>');
    f.addEventListener('submit', async function (e) {
      e.preventDefault(); var p = f.querySelector('#gl-n').value; if (p.length < 8) { msg(f, 'Mínimo 8 caracteres.'); return; }
      var r = await sb.auth.updateUser({ password: p }); if (r.error) { msg(f, 'No se ha podido guardar. Prueba otra vez.'); return; }
      history.replaceState(null, '', location.pathname); enter(r.data.user);
    });
  }
  function enter(u) {
    if (!u || uid) return; uid = u.id; window.gymEmail = u.email;
    var d = document.getElementById('gym-login'); if (d) d.remove();
    ready();
  }
  var recovery = /type=(recovery|invite)/.test(location.hash);
  sb.auth.onAuthStateChange(function (ev, s) {
    if (ev === 'PASSWORD_RECOVERY' || (recovery && s)) { recovery = false; newPassForm(); return; }
    if (s && s.user && !document.querySelector('#gl-n')) enter(s.user);
  });
  sb.auth.getSession().then(function (r) { var s = r.data && r.data.session; if (s && !recovery) enter(s.user); else if (!recovery) loginForm(); });
  if ('serviceWorker' in navigator) addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
})();
