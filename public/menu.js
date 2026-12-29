/* TAHADDI — tela inicial (4 botões), Arsenal 3D (mercado de desenhos) e miniaturas 3D. */
(function () {
  'use strict';
  var T = window.THREE;
  function $(id) { return document.getElementById(id); }
  function make(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  var A = window.TahaddiArsenal;

  /* ---------- cena 3D compartilhada (miniaturas e vitrine) ---------- */
  function stage(canvas, w, h) {
    var r = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); r.setSize(w, h, false); r.outputColorSpace = T.SRGBColorSpace;
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    var s = new T.Scene(); s.add(new T.HemisphereLight(0xdfe8ff, 0x4a3a28, 2.2));
    var key = new T.DirectionalLight(0xffffff, 2.6); key.position.set(3, 4, 2); s.add(key);
    var rim = new T.DirectionalLight(0x6fa8ff, 1.8); rim.position.set(-3, 1, -3); s.add(rim);
    return { r: r, s: s, cam: new T.PerspectiveCamera(30, w / h, 0.02, 20) };
  }
  function frameModel(st, group, zoom) {
    var box = new T.Box3().setFromObject(group), c = box.getCenter(new T.Vector3()), sz = box.getSize(new T.Vector3());
    group.position.sub(c);
    var fit = Math.max(sz.z / st.cam.aspect, sz.y * 1.15) / (2 * Math.tan(st.cam.fov * Math.PI / 360));
    st.cam.position.set(fit * (zoom || 1.12), 0, 0); st.cam.lookAt(0, 0, 0);
  }
  function free(group) { group.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); }

  var thumbs = {}, thumbStage = null;
  function thumb(id, skin) {
    var key = id + ':' + (skin || 'padrao');
    if (thumbs[key]) return thumbs[key];
    try {
      if (!thumbStage) thumbStage = stage(document.createElement('canvas'), 220, 80);
      var m = A.build(id, { skin: skin, lod: true }).group, holder = new T.Group(); holder.add(m);
      frameModel(thumbStage, m, 1.04);
      thumbStage.s.add(holder); thumbStage.r.render(thumbStage.s, thumbStage.cam);
      thumbs[key] = thumbStage.r.domElement.toDataURL();
      thumbStage.s.remove(holder); free(holder);
    } catch (e) { return ''; }
    return thumbs[key];
  }

  /* ---------- Arsenal 3D ---------- */
  var ui = null, view = null, current = 'ak', preview = 'padrao', model = null, rot = 0, drag = null, raf = 0;
  function S() { return window.__tahaddiSkins; }
  function buildArsenal() {
    ui = make('div', 'hidden'); ui.id = 'arsenalUI';
    ui.innerHTML = '<div class="arHead"><div><b>ARSENAL 3D</b><small>Desenhos das armas · ganhe créditos eliminando e vencendo rodadas</small></div>' +
      '<div id="arCredits"></div><button type="button" id="arClose">✕ FECHAR</button></div>' +
      '<div class="arBody"><div id="arGuns"></div><div class="arView"><canvas id="arCanvas"></canvas><div id="arName"></div><div class="arHint">arraste para girar</div></div></div>' +
      '<div id="arSkins"></div><button type="button" id="arBuy"></button>';
    document.body.appendChild(ui);
    var S3 = S();
    Object.keys(S3.catalog).forEach(function (id) {
      var b = make('button', 'arGun', S3.catalog[id].short); b.type = 'button'; b.dataset.id = id;
      b.addEventListener('click', function () { current = id; preview = S3.of(id); refresh(); });
      $('arGuns').appendChild(b);
    });
    $('arClose').addEventListener('click', close);
    $('arBuy').addEventListener('click', function () {
      var s = S(), sk = A.skinById(preview), st = s.store;
      if (!st.owned[preview] && preview !== 'padrao') {
        if (st.credits < sk.price) return;
        st.credits -= sk.price; st.owned[preview] = true;
        if (s.SFX.buy) s.SFX.buy();
      }
      st.eq[current] = preview; s.save(); s.apply(); refresh();
    });
    var cv = $('arCanvas');
    cv.addEventListener('pointerdown', function (e) { drag = e.clientX; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', function (e) { if (drag !== null) { rot += (e.clientX - drag) * 0.012; drag = e.clientX; } });
    cv.addEventListener('pointerup', function () { drag = null; });
  }
  function refresh() {
    var s = S(), st = s.store;
    $('arCredits').textContent = '◈ ' + st.credits + ' créditos';
    [].forEach.call($('arGuns').children, function (b) { b.classList.toggle('sel', b.dataset.id === current); });
    var list = $('arSkins'); list.innerHTML = '';
    A.SKINS.forEach(function (sk) {
      var owned = sk.id === 'padrao' || st.owned[sk.id];
      var b = make('button', 'arSkin' + (sk.id === preview ? ' sel' : ''));
      b.type = 'button';
      var sw = make('i');
      if (sk.colors) sw.style.backgroundImage = 'url(' + A.swatch(sk).toDataURL() + ')';
      b.appendChild(sw);
      b.appendChild(make('span', '', sk.name));
      b.appendChild(make('em', '', s.of(current) === sk.id ? 'EM USO' : owned ? 'SEU' : '◈ ' + sk.price));
      b.addEventListener('click', function () { preview = sk.id; refresh(); });
      list.appendChild(b);
    });
    var cur = A.skinById(preview), have = preview === 'padrao' || st.owned[preview], btn = $('arBuy');
    btn.textContent = s.of(current) === preview ? '✓ EQUIPADO' : have ? 'EQUIPAR' : st.credits >= cur.price ? 'COMPRAR E EQUIPAR · ◈ ' + cur.price : 'FALTAM ◈ ' + (cur.price - st.credits);
    btn.disabled = s.of(current) === preview || (!have && st.credits < cur.price);
    $('arName').textContent = s.catalog[current].name + ' · ' + cur.name;
    if (model) { view.s.remove(model); free(model); }
    model = new T.Group();
    var m = A.build(current, { skin: preview }).group; model.add(m); frameModel(view, m); view.s.add(model);
  }
  function loop() {
    raf = requestAnimationFrame(loop);
    var cv = $('arCanvas'), w = cv.clientWidth, h = cv.clientHeight;
    if (w && h && (view.w !== w || view.h !== h)) {
      view.w = w; view.h = h; view.r.setSize(w, h, false); view.cam.aspect = w / h; view.cam.updateProjectionMatrix(); refresh();
    }
    if (drag === null) rot += 0.006;
    if (model) model.rotation.y = rot;
    view.r.render(view.s, view.cam);
  }
  function open(id) {
    if (!S()) return;
    if (!ui) buildArsenal();
    if (id && S().catalog[id]) current = id;
    preview = S().of(current);
    ui.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
    if (!view) view = stage($('arCanvas'), 600, 320);
    view.w = 0; refresh();
    cancelAnimationFrame(raf); loop();
  }
  function close() { ui.classList.add('hidden'); cancelAnimationFrame(raf); }

  /* ---------- tela inicial ---------- */
  function home() {
    var menu = $('menu'); if (!menu) return;
    var h = make('div'); h.id = 'homeScreen';
    h.innerHTML = '<img src="tahaddi-logo.png" alt="TAHADDI">' +
      '<nav><button type="button" data-a="casual"><b>JOGO CASUAL</b><small>contra bots</small></button>' +
      '<button type="button" data-a="online"><b>MODO ONLINE</b><small>salas públicas e código</small></button>' +
      '<button type="button" data-a="config"><b>CONFIGURAÇÕES</b></button>' +
      '<button type="button" data-a="sair"><b>SAIR</b></button></nav>';
    menu.appendChild(h);
    var panel = menu.querySelector('.panel');
    var top = make('div', 'setupTop', '<button type="button" id="btnBack">‹ VOLTAR</button><button type="button" id="btnArsenal">🎨 ARSENAL 3D</button>');
    panel.insertBefore(top, panel.firstChild);
    function show(isHome) { menu.classList.toggle('home', isHome); }
    h.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var a = b.dataset.a;
      if (a === 'casual') show(false);
      else if (a === 'online') $('btnOnline').click();
      else if (a === 'config') window.__tahaddi.openSettings();
      /* (o botão "editar HUD" só faz sentido durante a partida) */
      else quit();
    });
    $('btnBack').addEventListener('click', function () { show(true); });
    $('btnArsenal').addEventListener('click', function () { open(); });
    $('btnPlay').innerHTML = '<span>▶ INICIAR PARTIDA</span>';
    show(true);
    var wasHidden = false;
    new MutationObserver(function () {
      var hidden = menu.classList.contains('hidden');
      if (wasHidden && !hidden) show(true);
      wasHidden = hidden;
    }).observe(menu, { attributes: true, attributeFilter: ['class'] });
    var bm = document.querySelector('#buyMenu .buyHead');
    if (bm) {
      var sk = make('button', 'buySkins', '🎨 DESENHOS'); sk.type = 'button';
      sk.addEventListener('click', function () { open(window.__tahaddiBridge.player.current); });
      bm.appendChild(sk);
    }
  }
  function quit() {
    var o = make('div'); o.id = 'byeScreen';
    o.innerHTML = '<div><b>ATÉ A PRÓXIMA</b><p>Pode fechar esta aba.</p><button type="button">VOLTAR AO JOGO</button></div>';
    document.body.appendChild(o);
    o.querySelector('button').addEventListener('click', function () { o.remove(); });
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    window.close();
  }

  window.TahaddiMenu = { thumb: thumb, openArsenal: open };
  home();
})();
