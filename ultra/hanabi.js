// Lake Hanabi, driven entirely by the concert timeline. No separate animation loop.
// The renderer lives on a private canvas so the player and MP4 encoder share one path.
window.Hanabi = (() => {
  const { vertex, fragment, screen, blur, lake } = HanabiShaders;
  const { random } = Fireworks;
  const tau = 2 * Math.PI;
  const gold = [1, 0.47, 0.118],
    ivory = [1, 0.86, 0.61],
    white = [0.86, 0.93, 1];
  const red = [1, 0.022, 0.064],
    mint = [0.043, 1, 0.52];
  const blue = [0.055, 0.29, 1],
    purple = [0.55, 0.089, 1],
    amber = [1, 0.24, 0.035];

  const palette = [gold, red, mint, purple, blue, amber, ivory, gold, white];
  // Number of stars, lifetime, shutter length, number of embers per star.
  const profiles = {
    willow: [294, 3.91, 0.76, 152],
    peony: [268, 2.22, 0.125, 35],
    chrys: [247, 2.43, 0.245, 67],
    palm: [152, 2.32, 0.29, 76],
    crown: [346, 2.68, 0.4, 105],
    strobe: [175, 1.77, 0.2, 48],
    horsetail: [140, 3.3, 0.52, 98],
    dahlia: [188, 1.98, 0.14, 25],
    ring: [96, 1.92, 0.16, 24],
    tworing: [156, 2.2, 0.17, 32],
    fan: [105, 2.4, 0.37, 64],
    cross: [96, 1.65, 0.15, 18],
  };
  function packet(s) {
    const { kind, seed } = s,
      rand = random(seed);
    const [stars, life, trail, sparks] = profiles[kind];
    const main = palette[s.color];
    const slow = kind === 'willow' || kind === 'horsetail';
    const bright = kind === 'crown' || kind === 'strobe';
    const group = s.formation;
    const scale = s.compact ? 0.46 : group ? 0.58 : Math.max(0.57, Math.min(1.08, s.size / 5));
    const density = s.compact ? 0.18 : group ? 0.23 : 0.86;
    const custom = ['palm', 'ring', 'tworing', 'fan', 'cross', 'horsetail', 'dahlia'].includes(kind);
    const paths = custom ? Fireworks.particles(s) : null;
    const count = paths?.length ?? Math.round(stars * (s.compact ? 0.18 : group ? 0.23 : scale));

    const heads = [],
      smoke = [];
    // Avoid growing large JS arrays during a cue with several simultaneous bursts.
    const dust = new Float32Array(16 * (2400 + count * (4 + Math.ceil(sparks * density * 1.6))));
    let used = 0;
    // Packed vec4 attributes: flight, timing/type, light, fragment appearance.
    // Types: 0 ribbon, 1 ember, 2 secondary burst, 3 smoke, 4–6 rising trail,
    // 7–8 bloom and launch flashes, 9 hot tip.
    function emit(path, life, id, kind, birth, color, intensity, size, seed, ttl, blink) {
      dust[used++] = path[0];
      dust[used++] = path[1];
      dust[used++] = path[2];
      dust[used++] = path[3];
      dust[used++] = life;
      dust[used++] = id;
      dust[used++] = kind;
      dust[used++] = birth;
      dust[used++] = color[0];
      dust[used++] = color[1];
      dust[used++] = color[2];
      dust[used++] = intensity;
      dust[used++] = size;
      dust[used++] = seed;
      dust[used++] = ttl;
      dust[used++] = blink;
    }
    const jitter = () => rand() + rand() + rand() - 1.5;
    const mix = (a, b) => a + rand() * (b - a);
    const angle = rand() * tau;
    function layer(n, radius, life, trail, fragments, colors, layerId) {
      for (let i = 0; i < n; i++) {
        // Stratify latitude, then introduce irregular spacing and groups.
        const z = ((i + rand()) / n) * 2 - 1;
        const phi = angle + i * 2.39996323 + jitter() * 0.093;

        const r = radius * (1 + jitter() * (slow ? 0.19 : 0.105));
        const u = Math.sqrt(1 - z * z) * r;
        const k = mix(1.09, 1.69) * (slow ? 0.86 : 1);
        const v = !layerId && paths?.[i];
        const path = v ? [v.dx, v.dy, v.dz, v.drag] : [Math.cos(phi) * u, Math.sin(phi) * u, z * r, k];
        const t = life * mix(0.74, 1.18);
        const id = kind === 'cross' ? i : rand() * 300;
        const c = v?.tint === 2 ? ivory : colors[Math.floor(rand() * colors.length)];
        const intensity = mix(0.47, 1.85);
        const blink = bright ? 0.92 : 0.28;
        const width = mix(1.2, 2.05) * Math.sqrt(scale);
        heads.push(...path, t, id, 0, 0, ...c, intensity, width, trail * mix(0.6, 1.25), 0, blink);
        emit(
          path,
          t,
          id,
          9,
          0,
          c,
          intensity * (slow ? 0.96 : 2.25),
          width * (slow ? 1.44 : 2.05),
          0,
          0,
          blink,
        );
        const fall = !layerId && kind === 'strobe' && i % 4 === 0;
        const m = Math.floor(fragments * density * mix(0.45, 1.34));
        for (let j = 0; j < m; j++) {
          const last = fall && j > m * 0.35;
          const e = last ? t * 0.81 : t * (0.008 + 0.97 * Math.pow(rand(), 1.34));
          const hot = rand() < 0.15;
          const tint = last
            ? ivory
            : slow
              ? hot
                ? ivory
                : main
              : bright
                ? hot
                  ? white
                  : ivory
                : rand() < 0.64
                  ? c
                  : main;
          const ttl = last ? mix(0.44, 1) : mix(0.23, slow || bright ? 1.55 : 0.77);
          emit(
            path,
            t,
            id,
            last ? 2 : 1,
            e,
            tint,
            (hot ? mix(1.14, 3.18) : mix(0.15, 0.74)) * intensity,
            mix(0.87, 1.72) * Math.sqrt(scale),
            rand() * 50,
            ttl,
            rand(),
          );
        }
        if (!layerId && rand() < 0.46) {
          for (let j = 0; j < 8; j++) {
            smoke.push(
              ...path,
              t,
              id,
              3,
              (j + rand()) * 0.166,
              ...c,
              s.compact ? 0.006 : 0.018,
              mix(0.027, 0.069),
              rand(),
              6,
              0,
            );
          }
        }
      }
    }
    const core = s.color === 8 ? white : ivory;
    layer(count, 1, life, trail, sparks, [main, main, main, core], 0);
    if (!paths && !s.compact) {
      layer(
        Math.floor(count * 0.34),
        mix(0.43, 0.6),
        life * 0.69,
        trail * 0.7,
        sparks * 0.47,
        [core, main],
        1,
      );
      layer(Math.floor(54 * scale), 0.29, 0.62, 0.095, 10, [core, main], 2);
    }
    // Rising comet, ignition flash, and a ribbon of smoke.
    const origin = [0, 0, 0, 1];
    for (let i = 0; i < 540; i++) {
      emit(
        origin,
        1,
        rand() * 65,
        4,
        rand(),
        gold,
        mix(0.29, 1.5),
        mix(0.7, 1.8),
        0,
        mix(0.14, 0.74),
        rand(),
      );
    }
    emit(origin, 1, 0, 5, 0, ivory, 3.7, 4.6, 0, 0, 0);
    emit(origin, 1, 0, 7, 0, ivory, 6, 68, 0, 0, s.noteBurst ? 1 : 0);
    emit(origin, 1, 0, 8, 0, gold, 4, 32, 0, 0, 0);
    for (let i = 0; i < 92; i++)
      smoke.push(...origin, 1, rand() * 55, 6, i / 92, ...gold, 0.085, mix(0.009, 0.017), rand(), 5.7, 0);
    if (used > dust.length) throw RangeError('Fragment capacity exceeded');
    const data = new Float32Array(heads.length + used + smoke.length);
    data.set(heads);
    data.set(dust.subarray(0, used), heads.length);
    data.set(smoke, heads.length + used);
    return { data, heads: heads.length / 16, dust: used / 16, smoke: smoke.length / 16 };
  }
  function create() {
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
    });
    if (!g) throw Error('需要支持 WebGL 2 的浏览器，请开启硬件加速后刷新。');
    const hdr = g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float');
    function program(v, f) {
      const p = g.createProgram();
      for (const [type, source] of [
        [g.VERTEX_SHADER, v],
        [g.FRAGMENT_SHADER, f],
      ]) {
        const shader = g.createShader(type);
        g.shaderSource(shader, source);
        g.compileShader(shader);
        if (!g.getShaderParameter(shader, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(shader));
        g.attachShader(p, shader);
        g.deleteShader(shader);
      }
      g.linkProgram(p);
      if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(p));
      const uniforms = {};
      for (let j = 0; j < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); j++) {
        const { name } = g.getActiveUniform(p, j);
        uniforms[name.split('[')[0]] = g.getUniformLocation(p, name);
      }
      return { ...uniforms, use: () => g.useProgram(p) };
    }
    const sparks = program(vertex, fragment),
      down = program(screen, blur),
      composite = program(screen, lake);
    function texture(repeat = false) {
      const tex = g.createTexture();
      g.bindTexture(g.TEXTURE_2D, tex);
      for (const mode of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER])
        g.texParameteri(g.TEXTURE_2D, mode, g.LINEAR);
      for (const mode of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
        g.texParameteri(g.TEXTURE_2D, mode, repeat ? g.REPEAT : g.CLAMP_TO_EDGE);
      return tex;
    }
    const plate = texture();
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4));
    let loaded = false;
    const noise = texture(true);
    const rand = random(4099);
    const field = Uint8Array.from({ length: 65536 }, () => rand() * 256);
    g.texImage2D(g.TEXTURE_2D, 0, g.R8, 256, 256, 0, g.RED, g.UNSIGNED_BYTE, field);
    const layers = Array.from({ length: 8 }, () => ({ tex: texture(), fb: g.createFramebuffer() }));

    function resize(w, h) {
      if (canvas.width === w && canvas.height === h && layers[0].w) return;
      canvas.width = w;
      canvas.height = h;
      layers.forEach((l, i) => {
        const div = i === 7 ? 4 : 2 ** i;
        l.w = Math.max(1, Math.round(canvas.width / div));
        l.h = Math.max(1, Math.round(canvas.height / div));
        g.bindTexture(g.TEXTURE_2D, l.tex);
        g.texImage2D(
          g.TEXTURE_2D,
          0,
          hdr ? g.RGBA16F : g.RGBA8,
          l.w,
          l.h,
          0,
          g.RGBA,
          hdr ? g.HALF_FLOAT : g.UNSIGNED_BYTE,
          null,
        );
        g.bindFramebuffer(g.FRAMEBUFFER, l.fb);
        g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, l.tex, 0);
        if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) throw Error('渲染缓冲不可用');
      });
    }

    const shows = new Map();
    const steps = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, steps);
    g.bufferData(
      g.ARRAY_BUFFER,
      Float32Array.from({ length: 22 }, (_, i) => Math.floor(i / 2) / 10),
      g.STATIC_DRAW,
    );
    function release(s) {
      g.deleteVertexArray(s.vao);
      g.deleteBuffer(s.buffer);
    }
    function add(s) {
      const { data, heads, dust, smoke } = packet(s);
      const vao = g.createVertexArray(),
        buffer = g.createBuffer();
      g.bindVertexArray(vao);
      g.bindBuffer(g.ARRAY_BUFFER, buffer);
      g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW);
      for (let i = 0; i < 4; i++) {
        g.enableVertexAttribArray(i);
        g.vertexAttribPointer(i, 4, g.FLOAT, false, 64, i * 16);
      }
      g.bindBuffer(g.ARRAY_BUFFER, steps);
      g.vertexAttribPointer(4, 1, g.FLOAT, false, 4, 0);
      const entry = { vao, buffer, heads, dust, smoke };
      shows.set(s, entry);
      return entry;
    }
    function target(l) {
      g.bindFramebuffer(g.FRAMEBUFFER, l?.fb || null);
      g.viewport(0, 0, l?.w || canvas.width, l?.h || canvas.height);
    }
    function bind(unit, loc, tex) {
      g.activeTexture(g.TEXTURE0 + unit);
      g.bindTexture(g.TEXTURE_2D, tex);
      g.uniform1i(loc, unit);
    }
    const lights = new Float32Array(48),
      tints = new Float32Array(48);
    // Reconstruct the active set on every frame, including after a seek, A/B
    // switch or discontinuous export. Cache only buffers that are still visible.
    function render(stage, time, poster, backdrop, look) {
      const { ctx, config, cam, w, h } = stage;
      resize(stage.canvas.width, stage.canvas.height);
      if (!loaded && hanabiLake.naturalWidth) {
        g.bindTexture(g.TEXTURE_2D, plate);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, hanabiLake);
        loaded = true;
      }
      const photo = loaded && backdrop === 'city';
      if (!photo) {
        const shore = stage.background(time, backdrop, look);
        if (look.water) {
          stage.water(time, shore, look);
          stage.pontoons();
        } else stage.meadow(shore);
      }
      const aspect = w / h;
      const shore = stage.project(0, 0, Fireworks.bankZ);
      const cover = poster && stage.viewId === 'near' && config.staging !== 'scatter';
      const water =
        cover && look.water
          ? 0.205
          : look.water && shore
            ? Math.max(-1, Math.min(0.47, 1 - shore[1] / h))
            : -1;
      const list = poster ? stage.preview : stage.script.list;
      const ahead = config.launch && !poster ? stage.script.maxLead : 0;
      const duration = Math.sqrt(config.decay / 1.25);
      const items = [],
        active = new Set();
      let lo = 0,
        hi = list.length,
        latest;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (list[m].t < time - 7.4 * duration) lo = m + 1;
        else hi = m;
      }
      for (let i = lo; i < list.length && list[i].t <= time + ahead; i++) {
        const s = list[i],
          elapsed = time - s.t;
        if (elapsed >= 0) latest = s;
        const tracer = !!(s.tracer && config.launch && !poster);
        if (elapsed < 0 && (!tracer || elapsed < -s.lead)) continue;
        const lifetime =
          s.stroke === 'roll' || s.stroke === 'ghost' ? 0.29 : s.compact ? 0.5 : s.formation ? 0.72 : 1;
        const age = elapsed < 0 ? elapsed : elapsed / (lifetime * duration);
        if (age > (s.compact ? 4.2 : 7.4)) continue;
        const lift = stage.liftDrift(s.lead);
        const cx = s.cx + lift * stage.windX,
          cz = s.z + lift * stage.windZ;
        const p = stage.project(cx, s.cy, cz);
        if (!p) continue;
        let x = (p[0] - w * 0.5) / h,
          y = 1 - p[1] / h,
          unit = p[2] / h;
        const crowd = ((s.crowd || 0) * config.overlap) / 100;
        let radius =
          s.size *
          unit *
          (1 - 0.49 * crowd) *
          (s.formation ? 1 : s.compact ? 0.91 : stage.viewId === 'near' ? 1.46 : 1.21);
        if (cover) {
          const portrait = aspect < 0.85;
          const layout = portrait
            ? [
                [0.46, 0.68, 0.36],
                [0.24, 0.49, 0.2],
                [0.73, 0.513, 0.24],
              ]
            : [
                [0.478, 0.611, 0.36],
                [0.214, 0.49, 0.2],
                [0.773, 0.513, 0.24],
              ];
          const [u, v, r] = layout[s.cover];
          x = (u - 0.5) * aspect;
          y = v + (config.height - 100) * 0.002;
          radius = r * Math.min(1, aspect * 1.13);
          unit = 0.052;
        }
        if (age > 0 && (Math.abs(x) > aspect * 0.5 + radius * 2.2 || y < -radius * 2 || y > 1.6 + radius * 2))
          continue;
        const fade = Math.exp(-4 * crowd * Math.max(0, age - 0.12));
        const energy =
          fade *
          (s.compact ? 0.51 : s.formation ? 0.65 : 1) *
          (1 - 0.27 * crowd) *
          Math.min(1, 0.31 + radius * 3.8) *
          Math.min(1, 0.58 + aspect * 0.5);
        const size = Math.max(0.29, Math.min(1.25, radius / 0.25));
        const attack = poster ? 1 : config.attack / 75;
        const entry = shows.get(s) ?? add(s);
        active.add(s);
        const sinceBurst = Math.max(0, elapsed);
        const flash = s.noteBurst ? Math.max(0, 1 - sinceBurst / 0.12) ** 2 : Math.exp(-sinceBurst * 10);
        const tail = Math.exp(-Math.max(0, age - 0.56) * 1.18);
        const power =
          age < 0 ? 0.038 + 0.52 * Math.exp(-(age + s.lead) * 9) : flash * 1.6 * attack + tail * 0.38;
        let lx = x,
          ly = y;
        if (age < 0) {
          const pos = Fireworks.flight(s, age),
            shift = stage.liftDrift(s.lead + age);
          const q = stage.project(pos[0] + shift * stage.windX, pos[1], pos[2] + shift * stage.windZ);
          if (q) {
            lx = (q[0] - w * 0.5) / h;
            ly = 1 - q[1] / h;
          }
        }
        items.push({
          s,
          entry,
          x,
          y,
          radius,
          age,
          unit,
          tracer,
          attack: s.noteBurst ? attack * flash : attack,
          energy,
          size,
          lx,
          ly,
          power: power * size * energy,
        });
      }
      for (const [s, entry] of shows)
        if (!active.has(s)) {
          release(entry);
          shows.delete(s);
        }
      // Limit only the number of lights scattering through the haze, never the
      // number of score events. A complete finale can contain over 30 shells.
      items.sort((a, b) => b.power - a.power);
      const n = Math.min(12, items.length);
      for (let i = 0; i < n; i++) {
        const { s, age, lx, ly, radius, power } = items[i];
        lights.set([lx, ly - water, 4 / (radius * radius + 0.01), power], i * 4);
        const rgb = age < 0 ? gold : palette[s.color].map((v) => v + (1 - v) * Math.exp(-age * 10) * 0.54);
        tints.set([...rgb, 1], i * 4);
      }
      sparks.use();
      g.uniformMatrix3fv(sparks.camera, false, [
        cam.rx,
        cam.ux,
        -cam.fx,
        0,
        cam.uy,
        -cam.fy,
        cam.rz,
        cam.uz,
        -cam.fz,
      ]);
      g.enable(g.BLEND);
      g.blendFunc(g.ONE, g.ONE);
      for (const mist of [false, true]) {
        const l = layers[mist ? 7 : 0];
        target(l);
        g.clear(g.COLOR_BUFFER_BIT);
        for (const { s, entry, x, y, radius, age, unit, tracer, attack, energy, size } of items) {
          if (!mist && age > 6.3) continue;
          const { vao, heads, dust, smoke } = entry;
          g.bindVertexArray(vao);
          g.uniform4f(sparks.view, aspect, l.h, s.lead, cover ? 2.6 : cam.f / h);
          g.uniform4f(sparks.burst, x, y, radius, age);
          g.uniform2f(sparks.wind, stage.windX * unit, stage.windZ * unit);
          g.uniform3f(
            sparks.bank,
            (s.bank - s.cx) * unit,
            (Fireworks.deck - s.cy) * unit,
            (Fireworks.bankZ - s.z) * unit,
          );
          g.uniform2f(sparks.plane, water, unit);
          g.uniform4f(sparks.params, tracer ? 1 : 0, attack, energy, size);
          g.uniform1i(sparks.crossShape, s.kind === 'cross' ? 1 : 0);
          if (mist) g.drawArrays(g.POINTS, heads + dust, smoke);
          else {
            if (age >= 0) {
              for (let a = 0; a < 4; a++) g.vertexAttribDivisor(a, 1);
              g.enableVertexAttribArray(4);
              g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 22, heads);
              g.disableVertexAttribArray(4);
              for (let a = 0; a < 4; a++) g.vertexAttribDivisor(a, 0);
            }
            g.drawArrays(g.POINTS, heads, dust);
          }
        }
      }
      g.bindVertexArray(null);
      g.disable(g.BLEND);
      down.use();
      for (let i = 1; i <= 6; i++) {
        const prev = layers[i - 1];
        target(layers[i]);
        bind(0, down.frame, prev.tex);
        g.uniform2f(down.delta, 0.65 / prev.w, 0.65 / prev.h);
        g.drawArrays(g.TRIANGLES, 0, 3);
      }
      target();
      composite.use();
      g.uniform4fv(composite.lights, lights);
      g.uniform4fv(composite.tints, tints);
      g.uniform1i(composite.count, n);
      g.uniform1f(composite.time, time);
      g.uniform1f(composite.aspect, aspect);
      g.uniform1f(composite.lake, water);
      g.uniform1f(composite.brightness, config.brightness / 90);
      g.uniform1i(composite.photo, photo ? 1 : 0);
      g.uniform1f(composite.pan, cam.fx * 0.029);
      const slots = {
        plate,
        noiseMap: noise,
        fire: layers[0].tex,
        smoke: layers[7].tex,
        nearGlow: layers[1].tex,
        midGlow: layers[3].tex,
        farGlow: layers[5].tex,
        haze: layers[6].tex,
      };
      Object.entries(slots).forEach(([name, tex], unit) => bind(unit, composite[name], tex));
      g.drawArrays(g.TRIANGLES, 0, 3);

      ctx.save();
      if (!photo) ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(canvas, 0, 0, w, h);
      ctx.restore();
      return latest ? Fireworks.kinds[latest.kind] : '升空';
    }
    function dispose() {
      shows.clear();
      g.getExtension('WEBGL_lose_context')?.loseContext();
    }
    return { render, dispose, lost: () => g.isContextLost() };
  }
  return { create };
})();
