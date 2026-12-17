(() => {
  'use strict';

  const MAX_CANVAS_SIZE = 1000;
  const FRAME_INTERVAL = 32;
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll('.hero-flow').forEach(setupHeroFlow);

  function setupHeroFlow(canvas) {
    const surface = canvas.parentElement;
    if (!('ResizeObserver' in window)) return;
    let gl;
    try {
      gl = canvas.getContext('webgl', {
        alpha: false, antialias: false, depth: false, powerPreference: 'low-power'
      });
    } catch {
      return;
    }
    if (!gl) return;
    const program = createProgram(gl);
    if (!program) return;

    const uniforms = {};
    for (const name of ['resolution', 'clock', 'baseColor', 'shadowColor', 'lightColor']) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }

    let frame = 0;
    let lastTime = 0;
    let elapsed = 0;
    let visible = true;
    let lost = false;

    function updateColors() {
      const style = getComputedStyle(surface);

      function setColor(uniform, variable) {
        const hex = style.getPropertyValue(variable).trim();
        const red = parseInt(hex.slice(1, 3), 16);
        const green = parseInt(hex.slice(3, 5), 16);
        const blue = parseInt(hex.slice(5, 7), 16);
        gl.uniform3f(uniform, red / 255, green / 255, blue / 255);
      }
      setColor(uniforms.baseColor, '--flow-base');
      setColor(uniforms.shadowColor, '--flow-shadow');
      setColor(uniforms.lightColor, '--flow-light');
    }

    function draw() {
      if (lost) return;
      gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
      gl.uniform1f(uniforms.clock, reducedMotion.matches ? 4 : elapsed);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      canvas.hidden = false;
    }

    function resize() {
      // Limit the canvas resolution to reduce GPU work on large screens.
      const width = surface.clientWidth;
      const height = surface.clientHeight;
      const scale = Math.min(1, MAX_CANVAS_SIZE / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      draw();
    }

    function canAnimate() {
      return visible && !lost && !document.hidden && !reducedMotion.matches;
    }

    function tick(time) {
      frame = 0;
      if (!canAnimate()) {
        lastTime = 0;
        return;
      }
      if (!lastTime || time - lastTime >= FRAME_INTERVAL) {
        const delta = lastTime ? Math.min(time - lastTime, 80) : 33;
        lastTime = time;
        elapsed += delta / 1000;
        draw();
      }
      frame = requestAnimationFrame(tick);
    }

    function schedule() {
      if (canAnimate() && !frame) frame = requestAnimationFrame(tick);
    }
    new ResizeObserver(resize).observe(surface);
    new MutationObserver(() => {
      if (lost) return;
      updateColors();
      draw();
    }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        if (visible) schedule();
      });
      observer.observe(surface);
    }

    document.addEventListener('visibilitychange', schedule);
    reducedMotion.addEventListener('change', () => {
      cancelAnimationFrame(frame);
      frame = lastTime = 0;
      draw();
      schedule();
    });
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      lost = true;
      cancelAnimationFrame(frame);
      canvas.hidden = true;
    });
    updateColors();
    resize();
    schedule();
  }

  function createProgram(gl) {
    const vertex = `attribute vec2 position;
      void main() { gl_Position = vec4(position, 0.0, 1.0); }`;
    const fragment = `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      uniform vec2 resolution;
      uniform float clock;
      uniform vec3 baseColor;
      uniform vec3 shadowColor;
      uniform vec3 lightColor;
      float roundedJoin(float a, float b) {
        return .5 * (a + b + sqrt((a-b)*(a-b) + .008));
      }
      vec2 flow(vec2 p) {
        float t = clock * 1.44;
        for (int i = 0; i < 4; i++) {
          float offset = float(i) * 1.71;
          vec2 bend = vec2(sin(p.y * 2.8 + cos(p.x * 1.7 + t) + offset),
            cos(p.x * 2.6 + sin(p.y * 1.8 - t * .8) - offset));
          p += .145 * bend;
        }
        return p;
      }
      float materialHeight(vec2 p) {
        vec2 q = flow(p * 1.05);
        float sides = sqrt(q.x*q.x + .002) * .87 + q.y * .5 - .34;
        float field = roundedJoin(sides, -q.y - .32);
        float rise = field / sqrt(field * field + .012);
        return .11 * rise;
      }
      void main() {
        vec2 uv = gl_FragCoord.xy / resolution;
        float aspect = resolution.x / resolution.y;
        vec2 p = (uv - .5) * vec2(aspect, 1.0);
        float e = .003;
        float height = materialHeight(p);
        vec2 slope = vec2(materialHeight(p + vec2(e,0.0)) - height,
          materialHeight(p + vec2(0.0,e)) - height) / e;
        vec3 normal = normalize(vec3(-slope, 1.0));
        vec3 light = normalize(vec3(-.35,.48,1.0));
        vec3 halfLight = normalize(light + vec3(0.0,0.0,1.0));
        float diffuse = clamp(dot(normal, light), 0.0, 1.0);
        float sheen = pow(max(dot(normal, halfLight),0.0), 28.0);
        vec3 color = mix(baseColor, shadowColor, (1.0 - diffuse) * .45);
        color = mix(color, lightColor, sheen * .56);
        float grain = fract(sin(dot(gl_FragCoord.xy,vec2(17.17,93.53))) * 4375.85) - .5;
        color += grain * .018;
        gl_FragColor = vec4(color,1.0);
      }`;
    const shaders = [];
    let program;
    let buffer;

    function release() {
      shaders.forEach(shader => gl.deleteShader(shader));
      if (program) gl.deleteProgram(program);
      if (buffer) gl.deleteBuffer(buffer);
    }

    function compile(type, source) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('Shader unavailable');
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Shader compilation failed');
      return shader;
    }
    try {
      program = gl.createProgram();
      gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Shader linking failed');
      gl.useProgram(program);
      buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      // Two triangles cover the canvas.
      const vertices = new Float32Array([
        -1, -1, 1, -1, -1, 1,
        -1, 1, 1, -1, 1, 1
      ]);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    } catch {
      release();
      return null;
    }
    return program;
  }
})();
