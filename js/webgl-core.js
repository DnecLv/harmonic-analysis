/* ==========================================================================
   HarmonicCore — WebGL 1.0 Stage, Safe Math Parser, 1D/2D FFT & Fourier Engine
   Self-contained classic script (works via file:// and http://, zero deps)
   ========================================================================== */
(function (global) {
  'use strict';

  var DEFAULT_VERTEX_SRC = [
    'attribute vec2 a_pos;',
    'varying vec2 v_uv;',
    'void main() {',
    '  v_uv = a_pos * 0.5 + 0.5;',
    '  gl_Position = vec4(a_pos, 0.0, 1.0);',
    '}'
  ].join('\n');

  var BLIT_FRAGMENT_SRC = [
    'precision mediump float;',
    'varying vec2 v_uv;',
    'uniform sampler2D u_fallbackTex;',
    'void main() {',
    '  vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);',
    '  gl_FragColor = texture2D(u_fallbackTex, uv);',
    '}'
  ].join('\n');

  /* ------------------------------------------------------------------------
     1. WebGL 1.0 Stage Lifecycle Manager
     ------------------------------------------------------------------------ */

  function compileShader(gl, type, source, label) {
    var shader = gl.createShader(type);
    if (!shader) {
      return { ok: false, shader: null, log: label + ': gl.createShader returned null' };
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
      gl.deleteShader(shader);
      return { ok: false, shader: null, log: label + ': ' + log };
    }
    return { ok: true, shader: shader, log: '' };
  }

  function linkProgram(gl, vertSrc, fragSrc) {
    var vertRes = compileShader(gl, gl.VERTEX_SHADER, vertSrc, 'VertexShader');
    if (!vertRes.ok) {
      return { ok: false, program: null, vertShader: null, fragShader: null, log: vertRes.log };
    }

    var fragRes = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc, 'FragmentShader');
    if (!fragRes.ok) {
      gl.deleteShader(vertRes.shader);
      return { ok: false, program: null, vertShader: null, fragShader: null, log: fragRes.log };
    }

    var program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vertRes.shader);
      gl.deleteShader(fragRes.shader);
      return { ok: false, program: null, vertShader: null, fragShader: null, log: 'gl.createProgram returned null' };
    }

    gl.attachShader(program, vertRes.shader);
    gl.attachShader(program, fragRes.shader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      var linkLog = gl.getProgramInfoLog(program) || 'Unknown program link error';
      gl.deleteProgram(program);
      gl.deleteShader(vertRes.shader);
      gl.deleteShader(fragRes.shader);
      return { ok: false, program: null, vertShader: null, fragShader: null, log: 'ProgramLink: ' + linkLog };
    }

    return {
      ok: true,
      program: program,
      vertShader: vertRes.shader,
      fragShader: fragRes.shader,
      log: ''
    };
  }

  function toUint8Pixels(dataRGBA) {
    if (!dataRGBA) return null;
    if (dataRGBA instanceof Uint8Array) return dataRGBA;
    if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(dataRGBA)) {
      return new Uint8Array(dataRGBA.buffer, dataRGBA.byteOffset, dataRGBA.byteLength);
    }
    return new Uint8Array(dataRGBA);
  }

  function createGLStage(canvas, options) {
    if (!canvas || typeof canvas.getContext !== 'function') {
      console.warn('[HarmonicCore] createGLStage: invalid canvas element');
      return null;
    }

    options = options || {};
    var maxDpr = (typeof options.maxDpr === 'number' && options.maxDpr > 0) ? options.maxDpr : 2;
    var autoPlay = options.autoPlay !== undefined ? !!options.autoPlay : true;
    var vertexSrc = options.vertexSrc || DEFAULT_VERTEX_SRC;
    var fragmentSrc = options.fragmentSrc || '';

    // The fragment shaders smooth their own lines on a full-screen quad.
    // Multisampling the quad just multiplies the backing-store cost.
    var ctxAttrs = { antialias: false, alpha: false, preserveDrawingBuffer: true };
    var gl = null;
    try {
      gl = canvas.getContext('webgl', ctxAttrs) || canvas.getContext('experimental-webgl', ctxAttrs);
    } catch (err) {
      console.warn('[HarmonicCore] WebGL context creation threw:', err);
      gl = null;
    }

    var program = null;
    var vertShader = null;
    var fragShader = null;
    var isWebGL = false;
    var ctx2d = null;
    var fallbackCanvas = null;
    var blitProgram = null;
    var blitShaders = [];
    var blitBuffer = null;
    var blitTex = null;

    if (!gl) {
      console.warn('[HarmonicCore] WebGL 1.0 context unavailable; falling back to 2D canvas.');
    } else if (!fragmentSrc) {
      console.warn('[HarmonicCore] Missing fragmentSrc; falling back to 2D canvas.');
    } else {
      var linked = linkProgram(gl, vertexSrc, fragmentSrc);
      if (!linked.ok) {
        console.warn('[HarmonicCore] Shader/program failure; falling back to 2D canvas.\n' + linked.log);
      } else {
        program = linked.program;
        vertShader = linked.vertShader;
        fragShader = linked.fragShader;
        isWebGL = true;
      }
    }

    if (!isWebGL) {
      try {
        ctx2d = canvas.getContext('2d');
      } catch (e2d) {
        ctx2d = null;
      }

      // If WebGL context had already locked the canvas before shader failure,
      // draw 2D fallback into an offscreen canvas and blit via a minimal shader.
      if (!ctx2d && typeof document !== 'undefined' && typeof document.createElement === 'function') {
        fallbackCanvas = document.createElement('canvas');
        ctx2d = fallbackCanvas.getContext('2d');
        if (gl) {
          var blitLinked = linkProgram(gl, DEFAULT_VERTEX_SRC, BLIT_FRAGMENT_SRC);
          if (blitLinked.ok) {
            blitProgram = blitLinked.program;
            blitShaders.push(blitLinked.vertShader, blitLinked.fragShader);
            blitBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, blitBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
            blitTex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, blitTex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          }
        }
      }
      gl = isWebGL ? gl : (blitProgram ? gl : null);
    }

    var quadBuffer = null;
    var aPosLoc = -1;
    var uniformCache = Object.create(null);
    var trackedTextures = [];
    var textureSizes = typeof WeakMap === 'function' ? new WeakMap() : null;

    function setupQuad() {
      gl.useProgram(program);
      quadBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      aPosLoc = gl.getAttribLocation(program, 'a_pos');
    }
    if (isWebGL && gl && program) setupQuad();

    var destroyed = false;
    var initialized = false;
    var manualPaused = !autoPlay;
    var isVisible = typeof IntersectionObserver !== 'function';
    var rafId = 0;
    var lastTimestamp = 0;
    var elapsedTimeSec = 0;

    var resizeObserver = null;
    var intersectionObserver = null;
    var hasWindowResizeFallback = false;

    function getUniformLoc(name) {
      if (!isWebGL || !gl || !program || destroyed) return null;
      if (Object.prototype.hasOwnProperty.call(uniformCache, name)) {
        return uniformCache[name];
      }
      var loc = gl.getUniformLocation(program, name);
      uniformCache[name] = loc;
      return loc;
    }

    function syncDimensions() {
      var dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, maxDpr);
      var rect = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : null;
      var cssW = (rect && rect.width > 0) ? rect.width : (canvas.clientWidth || 640);
      var cssH = (rect && rect.height > 0) ? rect.height : (canvas.clientHeight || 360);
      var backingW = Math.max(1, Math.round(cssW * dpr));
      var backingH = Math.max(1, Math.round(cssH * dpr));

      var changed = (canvas.width !== backingW || canvas.height !== backingH ||
        ctx.cssWidth !== cssW || ctx.cssHeight !== cssH || ctx.dpr !== dpr);

      if (canvas.width !== backingW) canvas.width = backingW;
      if (canvas.height !== backingH) canvas.height = backingH;
      if (fallbackCanvas) {
        if (fallbackCanvas.width !== backingW) fallbackCanvas.width = backingW;
        if (fallbackCanvas.height !== backingH) fallbackCanvas.height = backingH;
      }

      ctx.width = backingW;
      ctx.height = backingH;
      ctx.cssWidth = cssW;
      ctx.cssHeight = cssH;
      ctx.dpr = dpr;

      return changed;
    }

    function blitFallbackToGL() {
      if (!gl || !blitProgram || !blitTex || !blitBuffer || !fallbackCanvas) return;
      gl.useProgram(blitProgram);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, blitTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fallbackCanvas);
      var uTex = gl.getUniformLocation(blitProgram, 'u_fallbackTex');
      if (uTex !== null) gl.uniform1i(uTex, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, blitBuffer);
      var posLoc = gl.getAttribLocation(blitProgram, 'a_pos');
      if (posLoc >= 0) {
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function renderFrame(dtSec) {
      if (destroyed) return;
      if (isWebGL && gl && program) {
        gl.useProgram(program);
        if (typeof options.onRender === 'function') {
          options.onRender(ctx, elapsedTimeSec, dtSec);
        }
      } else if (ctx2d && typeof options.onFallback === 'function') {
        ctx2d.setTransform(ctx.dpr, 0, 0, ctx.dpr, 0, 0);
        ctx2d.save();
        try {
          options.onFallback(ctx2d, ctx.cssWidth, ctx.cssHeight, elapsedTimeSec);
        } finally {
          ctx2d.restore();
        }
        if (fallbackCanvas && blitProgram) {
          blitFallbackToGL();
        }
      }
    }

    function tick(nowMs) {
      rafId = 0;
      if (destroyed || manualPaused || !isVisible) return;
      var dtSec = 0;
      if (lastTimestamp > 0) {
        dtSec = Math.min(Math.max((nowMs - lastTimestamp) / 1000, 0), 0.1);
      }
      lastTimestamp = nowMs;
      elapsedTimeSec += dtSec;
      renderFrame(dtSec);
      if (!destroyed && !manualPaused && isVisible && typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(tick);
      }
    }

    function startLoop() {
      if (destroyed || manualPaused || !isVisible || rafId !== 0) return;
      if (typeof requestAnimationFrame !== 'function') return;
      lastTimestamp = 0;
      rafId = requestAnimationFrame(tick);
    }

    function stopLoop() {
      if (rafId !== 0 && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      rafId = 0;
      lastTimestamp = 0;
    }

    var ctx = {
      gl: isWebGL ? gl : null,
      program: isWebGL ? program : null,
      canvas: canvas,
      isWebGL: isWebGL,
      width: 0,
      height: 0,
      cssWidth: 640,
      cssHeight: 360,
      dpr: 1,

      drawQuad: function () {
        if (!isWebGL || !gl || !program || destroyed) return;
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
        if (aPosLoc >= 0) {
          gl.enableVertexAttribArray(aPosLoc);
          gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 0, 0);
        }
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },

      setUniform1f: function (name, v) {
        var loc = getUniformLoc(name);
        if (loc !== null) gl.uniform1f(loc, v);
      },

      setUniform2f: function (name, x, y) {
        var loc = getUniformLoc(name);
        if (loc !== null) gl.uniform2f(loc, x, y);
      },

      setUniform3f: function (name, x, y, z) {
        var loc = getUniformLoc(name);
        if (loc !== null) gl.uniform3f(loc, x, y, z);
      },

      setUniform4f: function (name, x, y, z, w) {
        var loc = getUniformLoc(name);
        if (loc !== null) gl.uniform4f(loc, x, y, z, w);
      },

      setUniform1i: function (name, v) {
        var loc = getUniformLoc(name);
        if (loc !== null) gl.uniform1i(loc, v | 0);
      },

      setUniformTexture: function (name, texture, unit) {
        if (!isWebGL || !gl || !program || destroyed || !texture) return;
        var loc = getUniformLoc(name);
        if (loc === null) return;
        var u = unit | 0;
        gl.activeTexture(gl.TEXTURE0 + u);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform1i(loc, u);
      },

      createDataTexture: function (w, h, dataRGBA, filterMode) {
        if (!isWebGL || !gl || destroyed) return null;
        var tw = Math.max(1, w | 0);
        var th = Math.max(1, h | 0);
        var tex = gl.createTexture();
        if (!tex) return null;

        var filter = gl.LINEAR;
        if (filterMode === gl.NEAREST || (typeof filterMode === 'string' && filterMode.toUpperCase() === 'NEAREST')) {
          filter = gl.NEAREST;
        }

        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);

        var pixels = toUint8Pixels(dataRGBA);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

        trackedTextures.push(tex);
        if (textureSizes) textureSizes.set(tex, { w: tw, h: th });
        return tex;
      },

      updateDataTexture: function (tex, w, h, dataRGBA) {
        if (!isWebGL || !gl || !tex || destroyed) return;
        var tw = Math.max(1, w | 0);
        var th = Math.max(1, h | 0);
        var pixels = toUint8Pixels(dataRGBA);
        if (!pixels) return;

        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

        var prev = textureSizes ? textureSizes.get(tex) : null;
        if (prev && prev.w === tw && prev.h === th) {
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, tw, th, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        } else {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          if (textureSizes) textureSizes.set(tex, { w: tw, h: th });
        }
      },

      setPaused: function (paused) {
        if (destroyed) return;
        manualPaused = !!paused;
        if (manualPaused) {
          stopLoop();
        } else if (isVisible) {
          startLoop();
        }
      },

      isPaused: function () {
        return manualPaused;
      },

      triggerRender: function () {
        if (destroyed || !isVisible) return;
        renderFrame(0);
      },

      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        stopLoop();
        canvas.removeEventListener('webglcontextlost', onContextLost);
        canvas.removeEventListener('webglcontextrestored', onContextRestored);
        if (fallbackCanvas) fallbackCanvas.remove();

        if (resizeObserver) {
          resizeObserver.disconnect();
          resizeObserver = null;
        }
        if (intersectionObserver) {
          intersectionObserver.disconnect();
          intersectionObserver = null;
        }
        if (hasWindowResizeFallback && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
          window.removeEventListener('resize', onWindowResize);
          hasWindowResizeFallback = false;
        }

        if (gl && (!gl.isContextLost || !gl.isContextLost())) {
          for (var i = 0; i < trackedTextures.length; i++) {
            gl.deleteTexture(trackedTextures[i]);
          }
          if (quadBuffer) gl.deleteBuffer(quadBuffer);
          if (program) gl.deleteProgram(program);
          if (vertShader) gl.deleteShader(vertShader);
          if (fragShader) gl.deleteShader(fragShader);
          if (blitTex) gl.deleteTexture(blitTex);
          if (blitBuffer) gl.deleteBuffer(blitBuffer);
          if (blitProgram) gl.deleteProgram(blitProgram);
          for (var j = 0; j < blitShaders.length; j++) {
            if (blitShaders[j]) gl.deleteShader(blitShaders[j]);
          }
        }

        trackedTextures.length = 0;
        uniformCache = Object.create(null);
      }
    };

    // Keep the original DOM node for its controls and pointer listeners.
    // A 2D sibling displays the same live data if the GPU is temporarily lost.
    function onContextLost(event) {
      event.preventDefault();
      if (destroyed || !isWebGL) return;
      ctx.isWebGL = isWebGL = false;
      fallbackCanvas = document.createElement('canvas');
      fallbackCanvas.className = 'stage-fallback';
      fallbackCanvas.setAttribute('aria-hidden', 'true');
      canvas.after(fallbackCanvas);
      ctx2d = fallbackCanvas.getContext('2d');
      syncDimensions();
      ctx.triggerRender();
    }

    function onContextRestored() {
      if (destroyed || isWebGL || !gl) return;
      var restored = linkProgram(gl, vertexSrc, fragmentSrc);
      if (!restored.ok) return;
      ctx.program = program = restored.program;
      vertShader = restored.vertShader;
      fragShader = restored.fragShader;
      trackedTextures.length = 0;
      uniformCache = Object.create(null);
      setupQuad();
      ctx.isWebGL = isWebGL = true;
      if (typeof options.onInit === 'function') options.onInit(ctx);
      ctx.triggerRender();
      if (fallbackCanvas) fallbackCanvas.remove();
      fallbackCanvas = ctx2d = null;
    }

    if (isWebGL) {
      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);
    }

    function onWindowResize() {
      if (destroyed || !isVisible) return;
      if (syncDimensions() && initialized) ctx.triggerRender();
    }

    if (isVisible) syncDimensions();

    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(onWindowResize);
      resizeObserver.observe(canvas);
    } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', onWindowResize);
      hasWindowResizeFallback = true;
    }

    if (typeof IntersectionObserver === 'function') {
      intersectionObserver = new IntersectionObserver(function (entries) {
        if (destroyed) return;
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].target === canvas) {
            var nowVisible = !!entries[i].isIntersecting;
            if (nowVisible !== isVisible) {
              isVisible = nowVisible;
              if (!isVisible) {
                stopLoop();
              } else {
                syncDimensions();
                ctx.triggerRender();
                startLoop();
              }
            }
          }
        }
      }, { rootMargin: '120px' });
      intersectionObserver.observe(canvas);
    }

    if (typeof options.onInit === 'function') {
      options.onInit(ctx);
    }
    initialized = true;
    ctx.triggerRender();

    if (!manualPaused && isVisible) {
      startLoop();
    }

    return ctx;
  }

  /* ------------------------------------------------------------------------
     2. Safe Recursive-Descent Mathematical Expression Parser (Pure AST)
     ------------------------------------------------------------------------ */

  var MATH_FUNCS = {
    sin: { minArgs: 1, maxArgs: 1, fn: function (a) { return Math.sin(a[0]); } },
    cos: { minArgs: 1, maxArgs: 1, fn: function (a) { return Math.cos(a[0]); } },
    tan: { minArgs: 1, maxArgs: 1, fn: function (a) { return Math.tan(a[0]); } },
    abs: { minArgs: 1, maxArgs: 1, fn: function (a) { return Math.abs(a[0]); } },
    sqrt: { minArgs: 1, maxArgs: 1, fn: function (a) { return Math.sqrt(a[0]); } },
    exp: { minArgs: 1, maxArgs: 1, fn: function (a) { return Math.exp(a[0]); } },
    log: { minArgs: 1, maxArgs: 1, fn: function (a) { return Math.log(a[0]); } },
    floor: { minArgs: 1, maxArgs: 1, fn: function (a) { return Math.floor(a[0]); } },
    ceil: { minArgs: 1, maxArgs: 1, fn: function (a) { return Math.ceil(a[0]); } },
    sign: { minArgs: 1, maxArgs: 1, fn: function (a) { return a[0] > 0 ? 1 : (a[0] < 0 ? -1 : 0); } },
    step: {
      minArgs: 1,
      maxArgs: 2,
      fn: function (a) {
        if (a.length === 1) return a[0] >= 0 ? 1 : 0;
        return a[1] >= a[0] ? 1 : 0;
      }
    },
    rect: { minArgs: 1, maxArgs: 1, fn: function (a) { return Math.abs(a[0]) <= 0.5 ? 1 : 0; } },
    tri: { minArgs: 1, maxArgs: 1, fn: function (a) { return Math.max(0, 1 - Math.abs(a[0])); } },
    saw: {
      minArgs: 1,
      maxArgs: 1,
      fn: function (a) {
        var u = a[0] / (2 * Math.PI);
        return 2 * (u - Math.floor(u + 0.5));
      }
    },
    min: {
      minArgs: 2,
      maxArgs: Infinity,
      fn: function (a) {
        var m = a[0];
        for (var i = 1; i < a.length; i++) {
          if (a[i] < m) m = a[i];
        }
        return m;
      }
    },
    max: {
      minArgs: 2,
      maxArgs: Infinity,
      fn: function (a) {
        var m = a[0];
        for (var i = 1; i < a.length; i++) {
          if (a[i] > m) m = a[i];
        }
        return m;
      }
    }
  };

  function isDigit(ch) {
    return ch >= '0' && ch <= '9';
  }

  function isIdentStart(ch) {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
  }

  function isIdentPart(ch) {
    return isIdentStart(ch) || isDigit(ch);
  }

  function tokenizeMath(expr) {
    var tokens = [];
    var len = expr.length;
    var i = 0;

    while (i < len) {
      var ch = expr.charAt(i);
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
        i++;
        continue;
      }

      if (isDigit(ch) || ch === '.') {
        var start = i;
        var hasDigits = false;
        var dotCount = 0;
        while (i < len) {
          var c = expr.charAt(i);
          if (isDigit(c)) {
            hasDigits = true;
            i++;
          } else if (c === '.') {
            dotCount++;
            if (dotCount > 1) {
              return { ok: false, error: '第 ' + (i + 1) + ' 个字符附近数字存在多个小数点' };
            }
            i++;
          } else {
            break;
          }
        }
        if (!hasDigits) {
          return { ok: false, error: '第 ' + (start + 1) + ' 个字符处存在孤立的小数点 "."' };
        }
        // Scientific notation only when followed by valid exponent digits
        if (i < len && (expr.charAt(i) === 'e' || expr.charAt(i) === 'E')) {
          var expIdx = i + 1;
          if (expIdx < len && (expr.charAt(expIdx) === '+' || expr.charAt(expIdx) === '-')) {
            expIdx++;
          }
          if (expIdx < len && isDigit(expr.charAt(expIdx))) {
            i = expIdx;
            while (i < len && isDigit(expr.charAt(i))) {
              i++;
            }
          }
        }
        var rawNum = expr.slice(start, i);
        var numVal = Number(rawNum);
        if (!Number.isFinite(numVal)) {
          return { ok: false, error: '数值 "' + rawNum + '" 超出可表示范围' };
        }
        tokens.push({ type: 'NUM', value: numVal, text: rawNum, pos: start });
        continue;
      }

      if (isIdentStart(ch)) {
        var idStart = i;
        i++;
        while (i < len && isIdentPart(expr.charAt(i))) {
          i++;
        }
        var name = expr.slice(idStart, i);
        tokens.push({ type: 'IDENT', value: name, text: name, pos: idStart });
        continue;
      }

      if (ch === '<' || ch === '>' || ch === '=' || ch === '!') {
        var next = i + 1 < len ? expr.charAt(i + 1) : '';
        if (next === '=') {
          var op2 = ch + '=';
          tokens.push({ type: 'OP', value: op2, text: op2, pos: i });
          i += 2;
          continue;
        }
        if (ch === '<' || ch === '>') {
          tokens.push({ type: 'OP', value: ch, text: ch, pos: i });
          i++;
          continue;
        }
        if (ch === '=') {
          return { ok: false, error: '第 ' + (i + 1) + ' 个字符处不支持赋值符号 "="，比较请使用 <、<=、>、>=' };
        }
        return { ok: false, error: '第 ' + (i + 1) + ' 个字符处存在不支持的符号 "!"' };
      }

      if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
        tokens.push({ type: 'OP', value: ch, text: ch, pos: i });
        i++;
        continue;
      }

      if (ch === '(' || ch === ')' || ch === ',' || ch === '?' || ch === ':') {
        tokens.push({ type: ch, value: ch, text: ch, pos: i });
        i++;
        continue;
      }

      return { ok: false, error: '表达式包含不支持的字符 "' + ch + '"（第 ' + (i + 1) + ' 个字符）' };
    }

    tokens.push({ type: 'EOF', value: '', text: '', pos: len });
    return { ok: true, tokens: tokens };
  }

  function evalAst(node, x) {
    switch (node.kind) {
      case 'NUM':
        return node.value;
      case 'VAR':
        return x;
      case 'UNARY':
        return node.op === '-' ? -evalAst(node.arg, x) : evalAst(node.arg, x);
      case 'BIN': {
        var l = evalAst(node.left, x);
        var r = evalAst(node.right, x);
        switch (node.op) {
          case '+': return l + r;
          case '-': return l - r;
          case '*': return l * r;
          case '/': return l / r;
          case '^': return Math.pow(l, r);
          case '<': return l < r ? 1 : 0;
          case '<=': return l <= r ? 1 : 0;
          case '>': return l > r ? 1 : 0;
          case '>=': return l >= r ? 1 : 0;
          case '==': return l === r ? 1 : 0;
          case '!=': return l !== r ? 1 : 0;
          default: return NaN;
        }
      }
      case 'TERNARY':
        return evalAst(node.cond, x) !== 0
          ? evalAst(node.whenTrue, x)
          : evalAst(node.whenFalse, x);
      case 'CALL': {
        var args = node.evalBuf;
        for (var i = 0; i < node.args.length; i++) {
          args[i] = evalAst(node.args[i], x);
        }
        return node.impl(args);
      }
      default:
        return NaN;
    }
  }

  function compileMathExpr(expr) {
    if (typeof expr !== 'string') {
      return { ok: false, error: '数学表达式必须是字符串' };
    }
    if (expr.trim().length === 0) {
      return { ok: false, error: '请输入数学表达式，例如：step(sin(x)) * 2 - 1' };
    }

    var lex = tokenizeMath(expr);
    if (!lex.ok) {
      return { ok: false, error: lex.error };
    }

    var tokens = lex.tokens;
    var cursor = 0;
    var MAX_DEPTH = 256;

    function peek() {
      return tokens[cursor];
    }

    function consume() {
      var tok = tokens[cursor];
      cursor++;
      return tok;
    }

    function parseTernary(depth) {
      if (depth > MAX_DEPTH) {
        return { ok: false, error: '表达式嵌套层级过深，请简化括号或三元结构' };
      }
      var condRes = parseComparison(depth + 1);
      if (!condRes.ok) return condRes;

      if (peek().type === '?') {
        consume();
        var trueRes = parseTernary(depth + 1);
        if (!trueRes.ok) return trueRes;
        if (peek().type !== ':') {
          return { ok: false, error: '三元条件表达式 "? :" 缺少冒号 ":"' };
        }
        consume();
        var falseRes = parseTernary(depth + 1);
        if (!falseRes.ok) return falseRes;
        return {
          ok: true,
          node: {
            kind: 'TERNARY',
            cond: condRes.node,
            whenTrue: trueRes.node,
            whenFalse: falseRes.node
          }
        };
      }
      return condRes;
    }

    function parseComparison(depth) {
      var leftRes = parseAdditive(depth + 1);
      if (!leftRes.ok) return leftRes;
      var node = leftRes.node;

      while (peek().type === 'OP' && (
        peek().value === '<' || peek().value === '<=' ||
        peek().value === '>' || peek().value === '>=' ||
        peek().value === '==' || peek().value === '!='
      )) {
        var op = consume().value;
        var rightRes = parseAdditive(depth + 1);
        if (!rightRes.ok) return rightRes;
        node = { kind: 'BIN', op: op, left: node, right: rightRes.node };
      }
      return { ok: true, node: node };
    }

    function parseAdditive(depth) {
      var leftRes = parseMultiplicative(depth + 1);
      if (!leftRes.ok) return leftRes;
      var node = leftRes.node;

      while (peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
        var op = consume().value;
        var rightRes = parseMultiplicative(depth + 1);
        if (!rightRes.ok) return rightRes;
        node = { kind: 'BIN', op: op, left: node, right: rightRes.node };
      }
      return { ok: true, node: node };
    }

    function parseMultiplicative(depth) {
      var leftRes = parseUnary(depth + 1);
      if (!leftRes.ok) return leftRes;
      var node = leftRes.node;

      while (peek().type === 'OP' && (peek().value === '*' || peek().value === '/')) {
        var op = consume().value;
        var rightRes = parseUnary(depth + 1);
        if (!rightRes.ok) return rightRes;
        node = { kind: 'BIN', op: op, left: node, right: rightRes.node };
      }
      return { ok: true, node: node };
    }

    function parseUnary(depth) {
      if (depth > MAX_DEPTH) {
        return { ok: false, error: '表达式嵌套层级过深' };
      }
      if (peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
        var op = consume().value;
        var argRes = parseUnary(depth + 1);
        if (!argRes.ok) return argRes;
        return { ok: true, node: { kind: 'UNARY', op: op, arg: argRes.node } };
      }
      return parsePower(depth + 1);
    }

    function parsePower(depth) {
      var baseRes = parsePrimary(depth + 1);
      if (!baseRes.ok) return baseRes;

      if (peek().type === 'OP' && peek().value === '^') {
        consume();
        // Right-associative power while allowing negative exponents like 2^-3
        var expRes = parseUnary(depth + 1);
        if (!expRes.ok) return expRes;
        return { ok: true, node: { kind: 'BIN', op: '^', left: baseRes.node, right: expRes.node } };
      }
      return baseRes;
    }

    function parsePrimary(depth) {
      if (depth > MAX_DEPTH) {
        return { ok: false, error: '表达式嵌套层级过深' };
      }
      var tok = peek();

      if (tok.type === 'NUM') {
        consume();
        return { ok: true, node: { kind: 'NUM', value: tok.value } };
      }

      if (tok.type === '(') {
        consume();
        if (peek().type === ')') {
          return { ok: false, error: '第 ' + (tok.pos + 1) + ' 个字符处括号内不能为空' };
        }
        var innerRes = parseTernary(depth + 1);
        if (!innerRes.ok) return innerRes;
        if (peek().type !== ')') {
          return { ok: false, error: '括号未闭合，缺少右括号 ")"' };
        }
        consume();
        return innerRes;
      }

      if (tok.type === 'IDENT') {
        consume();
        var rawName = tok.value;
        var lower = rawName.toLowerCase();

        if (peek().type === '(') {
          if (!Object.prototype.hasOwnProperty.call(MATH_FUNCS, lower)) {
            if (lower === 'x' || lower === 'pi' || lower === 'e') {
              return { ok: false, error: '"' + rawName + '" 是变量或常数，不能作为函数调用' };
            }
            return { ok: false, error: '未知函数 "' + rawName + '"' };
          }
          var fnMeta = MATH_FUNCS[lower];
          consume(); // '('
          var args = [];
          if (peek().type !== ')') {
            while (true) {
              var argRes = parseTernary(depth + 1);
              if (!argRes.ok) return argRes;
              args.push(argRes.node);
              if (peek().type === ',') {
                consume();
                if (peek().type === ')') {
                  return { ok: false, error: '函数 "' + rawName + '" 参数列表中逗号后缺少参数' };
                }
                continue;
              }
              break;
            }
          }
          if (peek().type !== ')') {
            return { ok: false, error: '函数 "' + rawName + '" 调用缺少右括号 ")"' };
          }
          consume(); // ')'

          if (args.length < fnMeta.minArgs || args.length > fnMeta.maxArgs) {
            if (fnMeta.minArgs === fnMeta.maxArgs) {
              return { ok: false, error: '函数 "' + rawName + '" 需要 ' + fnMeta.minArgs + ' 个参数，实际传入 ' + args.length + ' 个' };
            }
            if (fnMeta.maxArgs === Infinity) {
              return { ok: false, error: '函数 "' + rawName + '" 至少需要 ' + fnMeta.minArgs + ' 个参数，实际传入 ' + args.length + ' 个' };
            }
            return { ok: false, error: '函数 "' + rawName + '" 需要 ' + fnMeta.minArgs + ' 到 ' + fnMeta.maxArgs + ' 个参数，实际传入 ' + args.length + ' 个' };
          }

          return {
            ok: true,
            node: {
              kind: 'CALL',
              impl: fnMeta.fn,
              args: args,
              evalBuf: new Array(args.length)
            }
          };
        }

        if (lower === 'x') {
          return { ok: true, node: { kind: 'VAR' } };
        }
        if (lower === 'pi') {
          return { ok: true, node: { kind: 'NUM', value: Math.PI } };
        }
        if (lower === 'e') {
          return { ok: true, node: { kind: 'NUM', value: Math.E } };
        }
        if (Object.prototype.hasOwnProperty.call(MATH_FUNCS, lower)) {
          return { ok: false, error: '函数 "' + rawName + '" 缺少参数括号 ()' };
        }
        return { ok: false, error: '未知变量或常数 "' + rawName + '"（仅支持变量 x、常数 pi / e 及内置函数）' };
      }

      if (tok.type === 'EOF') {
        return { ok: false, error: '表达式不完整，末尾缺少运算数或子表达式' };
      }
      return { ok: false, error: '第 ' + (tok.pos + 1) + ' 个字符附近存在意外符号 "' + tok.text + '"' };
    }

    var astRes = parseTernary(0);
    if (!astRes.ok) {
      return { ok: false, error: astRes.error };
    }

    var trailing = peek();
    if (trailing.type !== 'EOF') {
      if (trailing.type === ')') {
        return { ok: false, error: '第 ' + (trailing.pos + 1) + ' 个字符处存在多余的右括号 ")"' };
      }
      if (trailing.type === ':') {
        return { ok: false, error: '第 ' + (trailing.pos + 1) + ' 个字符处存在孤立的冒号 ":"（缺少 "?"）' };
      }
      return { ok: false, error: '第 ' + (trailing.pos + 1) + ' 个字符处存在多余内容 "' + trailing.text + '"，请检查是否缺少运算符' };
    }

    var rootAst = astRes.node;
    return {
      ok: true,
      fn: function compiledExpression(x) {
        var val = evalAst(rootAst, Number(x));
        return Number.isFinite(val) ? val : 0;
      }
    };
  }

  /* ------------------------------------------------------------------------
     3. 1D & 2D Fast Fourier Transform Engine (Radix-2 Cooley-Tukey)
     ------------------------------------------------------------------------ */

  function isPowerOfTwo(n) {
    return typeof n === 'number' && (n | 0) === n && n > 0 && (n & (n - 1)) === 0;
  }

  function runFFT1D(re, im, inverse) {
    if (!re || !im || re.length !== im.length || !isPowerOfTwo(re.length)) {
      throw new Error('HarmonicCore.FFT: re and im must have identical power-of-2 length');
    }
    var n = re.length;
    if (n <= 1) return;

    // Bit-reversal permutation
    for (var i = 1, j = 0; i < n; i++) {
      var bit = n >> 1;
      for (; j & bit; bit >>= 1) {
        j ^= bit;
      }
      j ^= bit;
      if (i < j) {
        var tmpRe = re[i];
        re[i] = re[j];
        re[j] = tmpRe;
        var tmpIm = im[i];
        im[i] = im[j];
        im[j] = tmpIm;
      }
    }

    // Cooley-Tukey butterfly stages with exact twiddles per stage offset
    var sign = inverse ? 2 * Math.PI : -2 * Math.PI;
    for (var len = 2; len <= n; len <<= 1) {
      var half = len >> 1;
      var ang = sign / len;
      for (var k = 0; k < half; k++) {
        var wRe = Math.cos(k * ang);
        var wIm = Math.sin(k * ang);
        for (var idx = k; idx < n; idx += len) {
          var pair = idx + half;
          var tRe = wRe * re[pair] - wIm * im[pair];
          var tIm = wRe * im[pair] + wIm * re[pair];
          re[pair] = re[idx] - tRe;
          im[pair] = im[idx] - tIm;
          re[idx] += tRe;
          im[idx] += tIm;
        }
      }
    }

    if (inverse) {
      var invN = 1 / n;
      for (var m = 0; m < n; m++) {
        re[m] *= invN;
        im[m] *= invN;
      }
    }
  }

  function runFFT2D(re, im, size, inverse) {
    if (!isPowerOfTwo(size)) {
      throw new Error('HarmonicCore.FFT: 2D size must be a power of 2');
    }
    var total = size * size;
    if (!re || !im || re.length < total || im.length < total) {
      throw new Error('HarmonicCore.FFT: 2D buffers must have length >= size * size');
    }
    if (size === 1) return;

    var bufRe = new Float64Array(total);
    var bufIm = new Float64Array(total);
    for (var p = 0; p < total; p++) {
      bufRe[p] = re[p];
      bufIm[p] = im[p];
    }

    var sliceRe = new Float64Array(size);
    var sliceIm = new Float64Array(size);

    // Row pass
    for (var y = 0; y < size; y++) {
      var rowOff = y * size;
      for (var x = 0; x < size; x++) {
        sliceRe[x] = bufRe[rowOff + x];
        sliceIm[x] = bufIm[rowOff + x];
      }
      runFFT1D(sliceRe, sliceIm, inverse);
      for (var x2 = 0; x2 < size; x2++) {
        bufRe[rowOff + x2] = sliceRe[x2];
        bufIm[rowOff + x2] = sliceIm[x2];
      }
    }

    // Column pass
    for (var cx = 0; cx < size; cx++) {
      for (var cy = 0; cy < size; cy++) {
        var idx = cy * size + cx;
        sliceRe[cy] = bufRe[idx];
        sliceIm[cy] = bufIm[idx];
      }
      runFFT1D(sliceRe, sliceIm, inverse);
      for (var cy2 = 0; cy2 < size; cy2++) {
        var idx2 = cy2 * size + cx;
        re[idx2] = sliceRe[cy2];
        im[idx2] = sliceIm[cy2];
      }
    }
  }

  var FFT = {
    fft1d: function (re, im) {
      runFFT1D(re, im, false);
    },

    ifft1d: function (re, im) {
      runFFT1D(re, im, true);
    },

    fft2d: function (re, im, size) {
      runFFT2D(re, im, size, false);
    },

    ifft2d: function (re, im, size) {
      runFFT2D(re, im, size, true);
    },

    fftShift2d: function (srcFloat32, size) {
      var n = size | 0;
      if (n <= 0 || !srcFloat32 || srcFloat32.length < n * n) {
        throw new Error('HarmonicCore.FFT.fftShift2d: invalid size or source array');
      }
      var out = new Float32Array(n * n);
      var half = n >> 1;
      for (var y = 0; y < n; y++) {
        var sy = (y + half) % n;
        var dstRow = y * n;
        var srcRow = sy * n;
        for (var x = 0; x < n; x++) {
          var sx = (x + half) % n;
          out[dstRow + x] = srcFloat32[srcRow + sx];
        }
      }
      return out;
    },

    convolveCircular1d: function (xArr, hArr) {
      if (!xArr || !hArr || xArr.length !== hArr.length || !isPowerOfTwo(xArr.length)) {
        throw new Error('HarmonicCore.FFT.convolveCircular1d: inputs must have equal power-of-2 length');
      }
      var n = xArr.length;
      var xRe = new Float64Array(n);
      var xIm = new Float64Array(n);
      var hRe = new Float64Array(n);
      var hIm = new Float64Array(n);

      for (var i = 0; i < n; i++) {
        xRe[i] = xArr[i];
        hRe[i] = hArr[i];
      }

      runFFT1D(xRe, xIm, false);
      runFFT1D(hRe, hIm, false);

      for (var k = 0; k < n; k++) {
        var yr = xRe[k] * hRe[k] - xIm[k] * hIm[k];
        var yi = xRe[k] * hIm[k] + xIm[k] * hRe[k];
        xRe[k] = yr;
        xIm[k] = yi;
      }

      runFFT1D(xRe, xIm, true);

      var out = new Float32Array(n);
      for (var j = 0; j < n; j++) {
        out[j] = xRe[j];
      }
      return out;
    }
  };

  /* ------------------------------------------------------------------------
     4. Fourier Series Utilities on [-pi, pi]
     ------------------------------------------------------------------------ */

  function safeCallFn(fn, x) {
    var v = fn(x);
    return Number.isFinite(v) ? v : 0;
  }

  var Fourier = {
    computeSeries: function (fn, maxN, samples) {
      var order = Math.max(0, maxN | 0);
      var m = Math.max(16, (samples === undefined ? 512 : samples) | 0);
      var a = new Float32Array(order + 1);
      var b = new Float32Array(order + 1);

      var twoPi = 2 * Math.PI;
      var dx = twoPi / m;
      var fVals = new Float64Array(m);
      var sum0 = 0;

      for (var j = 0; j < m; j++) {
        var x = -Math.PI + (j + 0.5) * dx;
        var fx = safeCallFn(fn, x);
        fVals[j] = fx;
        sum0 += fx;
      }

      var a0 = sum0 / m;
      var scale = 2 / m;

      for (var k = 1; k <= order; k++) {
        var x0 = -Math.PI + 0.5 * dx;
        var c = Math.cos(k * x0);
        var s = Math.sin(k * x0);
        var dc = Math.cos(k * dx);
        var ds = Math.sin(k * dx);
        var sumCos = 0;
        var sumSin = 0;

        for (var idx = 0; idx < m; idx++) {
          var v = fVals[idx];
          sumCos += v * c;
          sumSin += v * s;
          var cNext = c * dc - s * ds;
          s = s * dc + c * ds;
          c = cNext;
        }

        a[k] = sumCos * scale;
        b[k] = sumSin * scale;
      }

      return { a0: a0, a: a, b: b };
    },

    evalPartialSum: function (series, N, x, useFejer) {
      if (!series || !series.a || !series.b) return 0;
      var maxAvail = Math.min(series.a.length, series.b.length) - 1;
      var order = Math.min(Math.max(0, N | 0), maxAvail);
      var fejer = !!useFejer;
      var sum = Number.isFinite(series.a0) ? series.a0 : 0;

      if (order <= 0) return sum;

      var c1 = Math.cos(x);
      var s1 = Math.sin(x);
      var ck = 1;
      var sk = 0;
      var invFejerDen = 1 / (order + 1);

      for (var k = 1; k <= order; k++) {
        var ckNext = ck * c1 - sk * s1;
        sk = sk * c1 + ck * s1;
        ck = ckNext;
        var w = fejer ? (1 - k * invFejerDen) : 1;
        sum += w * (series.a[k] * ck + series.b[k] * sk);
      }

      return sum;
    },

    l2Error: function (fn, series, N, useFejer, samples) {
      var m = Math.max(1, (samples === undefined ? 256 : samples) | 0);
      var dx = (2 * Math.PI) / m;
      var errSqSum = 0;

      for (var j = 0; j < m; j++) {
        var x = -Math.PI + (j + 0.5) * dx;
        var target = safeCallFn(fn, x);
        var approx = Fourier.evalPartialSum(series, N, x, useFejer);
        var diff = target - approx;
        errSqSum += diff * diff;
      }

      return Math.sqrt(errSqSum / m);
    }
  };

  /* ------------------------------------------------------------------------
     Export onto window.HarmonicCore
     ------------------------------------------------------------------------ */

  global.HarmonicCore = {
    createGLStage: createGLStage,
    SafeMathParser: {
      compile: compileMathExpr
    },
    FFT: FFT,
    Fourier: Fourier
  };
})(typeof window !== 'undefined' ? window : globalThis);
