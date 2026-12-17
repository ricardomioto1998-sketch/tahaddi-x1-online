/* TAHADDI — melhorias: armas mais detalhadas, sons de rodada,
   indicador de microfone. Carregado antes de online.js. */
(function () {
  'use strict';
  var B = window.__tahaddiBridge;
  if (!B) return;
  var THREE = B.THREE;

  /* ---- textura de metal escovado + polímero para as armas ---- */
  function gunTexture(base, streak) {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 900; i++) {
      g.strokeStyle = 'rgba(' + streak + ',' + (Math.random() * 0.16) + ')';
      g.lineWidth = Math.random() * 1.6;
      var y = Math.random() * 256;
      g.beginPath(); g.moveTo(0, y); g.lineTo(256, y + (Math.random() * 6 - 3)); g.stroke();
    }
    for (var j = 0; j < 500; j++) {
      g.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.18) + ')';
      g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  var metalTex = gunTexture('#3a4046', '210,220,228');
  var polymerTex = gunTexture('#2c2f33', '170,178,186');

  function detailWeapon(group, idx) {
    if (!group || group.userData.detailed) return;
    group.userData.detailed = true;
    group.traverse(function (o) {
      if (o.isMesh && o.material && o.material.isMeshStandardMaterial) {
        var col = o.material.color ? o.material.color.getHex() : 0;
        /* peças escuras de metal ganham textura escovada; madeira/pele ficam */
        if (col === 0x454b51 || col === 0x596066 || col === 0x232528 || col === 0x33373b) {
          o.material = o.material.clone();
          o.material.map = col === 0x596066 || col === 0x33373b ? polymerTex : metalTex;
          o.material.roughness = 0.38;
          o.material.metalness = 0.82;
          o.material.needsUpdate = true;
        }
      }
    });
    var add = group.userData.add;
    if (!add) return;
    var dark = new THREE.MeshStandardMaterial({ color: 0x1c1e21, roughness: 0.42, metalness: 0.8, map: metalTex });
    var grip = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.9, metalness: 0.1, map: polymerTex });
    if (idx === 0) { /* fuzil: trilho picatinny, seletor, mira traseira, lanterna */
      for (var i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.052, 0.018, 0.045), dark, 0, 0.078, -0.52 + i * 0.085);
      add(new THREE.CylinderGeometry(0.016, 0.016, 0.05, 8), dark, 0.045, 0.01, 0.02, 0, Math.PI / 2);
      add(new THREE.BoxGeometry(0.012, 0.035, 0.05), dark, -0.018, 0.105, 0.14);
      add(new THREE.BoxGeometry(0.012, 0.035, 0.05), dark, 0.018, 0.105, 0.14);
      add(new THREE.CylinderGeometry(0.02, 0.024, 0.09, 10), dark, 0.055, -0.01, -0.55, Math.PI / 2);
    } else if (idx === 1) { /* escopeta: mira de fibra, bandoleira */
      add(new THREE.SphereGeometry(0.009, 8, 8), new THREE.MeshBasicMaterial({ color: 0x35e065 }), 0, 0.085, -0.8);
      add(new THREE.TorusGeometry(0.16, 0.012, 6, 20), grip, 0, -0.2, -0.1);
    } else if (idx === 2) { /* pistola: serrilha do ferrolho, mira de três pontos */
      for (var k = 0; k < 5; k++) add(new THREE.BoxGeometry(0.056, 0.05, 0.012), dark, 0, 0.03, 0.02 + k * 0.022);
      var dot = new THREE.MeshBasicMaterial({ color: 0x7dff9a });
      add(new THREE.SphereGeometry(0.007, 8, 8), dot, 0, 0.082, -0.24);
      add(new THREE.SphereGeometry(0.006, 8, 8), dot, -0.016, 0.082, 0.05);
      add(new THREE.SphereGeometry(0.006, 8, 8), dot, 0.016, 0.082, 0.05);
    } else if (idx === 3) { /* SMG: empunhadura frontal, trilho lateral */
      add(new THREE.BoxGeometry(0.045, 0.13, 0.06), grip, 0, -0.13, -0.36, 0.25);
      for (var m = 0; m < 5; m++) add(new THREE.BoxGeometry(0.05, 0.016, 0.04), dark, 0, 0.072, -0.3 + m * 0.08);
    } else if (idx === 4) { /* sniper: bipé, torres da luneta, freio de boca */
      add(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 8), dark, -0.07, -0.16, -0.55, 0, 0.5);
      add(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 8), dark, 0.07, -0.16, -0.55, 0, -0.5);
      add(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 12), dark, 0, 0.16, -0.08);
      add(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 12), dark, 0.055, 0.115, -0.08, 0, Math.PI / 2);
      for (var n = 0; n < 3; n++) add(new THREE.BoxGeometry(0.075, 0.012, 0.02), dark, 0, 0.02, -1.02 - n * 0.035);
    } else if (idx === 5) { /* faca: fio dourado e serrilha */
      var gold = new THREE.MeshStandardMaterial({ color: 0xC99A50, roughness: 0.3, metalness: 0.9, map: metalTex });
      add(new THREE.BoxGeometry(0.016, 0.012, 0.34), gold, 0, 0.078, -0.36);
      for (var q = 0; q < 5; q++) add(new THREE.BoxGeometry(0.018, 0.02, 0.018), dark, 0, -0.012, -0.2 - q * 0.045);
    }
  }
  if (B.weaponGroups) B.weaponGroups.forEach(detailWeapon);

  /* ---- sons de rodada a partir das mudanças de fase ---- */
  var lastPhase = B.phase, lastScore = '';
  setInterval(function () {
    try {
      var phase = B.phase;
      var score = B.score ? (B.score.me + '-' + B.score.enemy) : '';
      if (phase !== lastPhase) {
        if (phase === 'live' && B.SFX.roundStart) B.SFX.roundStart();
        lastPhase = phase;
      }
      if (score !== lastScore) {
        if (lastScore && phase === 'over') {
          var a = score.split('-').map(Number), b = lastScore.split('-').map(Number);
          if (a[0] > b[0] && B.SFX.roundWin) B.SFX.roundWin();
          else if (a[1] > b[1] && B.SFX.roundLose) B.SFX.roundLose();
        }
        lastScore = score;
      }
    } catch (e) { /* ignora */ }
  }, 250);

  /* ---- HUD do microfone (quem fala) ---- */
  window.__voiceHud = function (text, on) {
    var el = document.getElementById('voiceHud');
    var txt = document.getElementById('voiceHudTxt');
    if (!el) return;
    if (txt && text) txt.textContent = text;
    el.classList.toggle('on', !!on);
  };
})();
