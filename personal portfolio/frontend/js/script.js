(() => {
  'use strict';

  const sections = Array.from(document.querySelectorAll('main section[id]'));
  const navLinks = Array.from(document.querySelectorAll('nav a'));
  const navigation = document.querySelector('.topbar');
  const root = document.documentElement;
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

  setupThemeToggle();
  document.querySelectorAll('.hero-flow').forEach(setupHeroFlow);
  setupCrystalSparkCursor();
  function setupHeroFlow(canvas) {
    const surface = canvas.parentElement;
    // Original procedural shader; no external scene, library, or licensed shader is used.
    let gl;
    try { gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' }); } catch { return; }
    if (!gl) return;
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
        // Successive smooth deformations let broad folds merge and separate.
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
        // A continuous rounded surface, deformed before its lighting is calculated.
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
        // Broad material shading; no painted contour, ring, or separate glow.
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
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    } catch {
      release();
      return;
    }
    const uniforms = Object.fromEntries(['resolution','clock','baseColor','shadowColor','lightColor']
      .map(name => [name, gl.getUniformLocation(program, name)]));
    let frame = 0, lastTime = 0, elapsed = 0;
    let visible = true, lost = false;
    function colors() {
      const style = getComputedStyle(surface);
      ['baseColor','shadowColor','lightColor'].forEach((name, i) => {
        const hex = style.getPropertyValue(['--flow-base','--flow-shadow','--flow-light'][i]).trim();
        gl.uniform3f(uniforms[name], parseInt(hex.slice(1,3),16)/255, parseInt(hex.slice(3,5),16)/255, parseInt(hex.slice(5,7),16)/255);
      });
    }
    function draw() {
      if (lost) return;
      gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
      gl.uniform1f(uniforms.clock, motionPreference.matches ? 4 : elapsed);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      canvas.hidden = false;
    }
    function resize() {
      // Bound fragment work, including on high-density/mobile screens.
      const width = surface.clientWidth, height = surface.clientHeight;
      const scale = Math.min(1, 1000 / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      draw();
    }
    function tick(time) {
      frame = 0;
      if (lost || !visible || document.hidden || motionPreference.matches) { lastTime = 0; return; }
      if (!lastTime || time - lastTime >= 32) {
        const delta = lastTime ? Math.min(time - lastTime, 80) : 33;
        lastTime = time;
        elapsed += delta / 1000;
        draw();
      }
      frame = requestAnimationFrame(tick);
    }
    function schedule() {
      if (!lost && visible && !document.hidden && !motionPreference.matches && !frame) frame = requestAnimationFrame(tick);
    }
    new ResizeObserver(resize).observe(surface);
    new MutationObserver(() => { if (!lost) { colors(); draw(); } })
      .observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    if ('IntersectionObserver' in window) new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      if (visible) schedule();
    }).observe(surface);
    document.addEventListener('visibilitychange', schedule);
    motionPreference.addEventListener('change', () => {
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
    colors();
    resize();
    schedule();
  }

  function setupCrystalSparkCursor() {
    const pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const cursor = document.createElement('div');
    // A manual popover keeps the non-interactive cursor above native dialogs.
    if (typeof cursor.showPopover !== 'function') return;
    cursor.className = 'crystal-spark-cursor';
    cursor.setAttribute('popover', 'manual');
    cursor.setAttribute('aria-hidden', 'true');
    const crystal = document.createElement('span');
    crystal.className = 'crystal-spark-pointer';
    crystal.innerHTML = `<svg class="crystal-spark-main" viewBox="0 0 24 24" aria-hidden="true">
      <defs><linearGradient id="crystal-cursor-fill" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff7fb"/><stop offset=".38" stop-color="var(--crystal-blush)" stop-opacity=".8"/><stop offset="1" stop-color="var(--crystal-rose)"/></linearGradient></defs>
      <path class="crystal-outline" d="M12 .7C13.3 9.1 14.9 10.7 23.3 12C14.9 13.3 13.3 14.9 12 23.3C10.7 14.9 9.1 13.3 .7 12C9.1 10.7 10.7 9.1 12 .7Z"/>
      <path d="M12 .7 12 12 .7 12C9.1 10.7 10.7 9.1 12 .7Z" fill="#fff7fb" opacity=".5"/>
      <path d="m12 12 11.3 0M12 12v11.3" stroke="var(--crystal-rose)" stroke-width=".35" opacity=".55"/>
      <circle cx="12" cy="12" r=".9" fill="#fff7fb"/>
    </svg><span class="crystal-spark-secondary"></span>`;
    cursor.append(crystal);
    const secondary = crystal.querySelector('.crystal-spark-secondary');
    let sparkle;
    let hovered = null;
    document.body.append(cursor);
    const interactive = 'a,button,[role="button"],summary,.project-card';
    const text = 'p,input,textarea,[contenteditable]:not([contenteditable="false"]),pre,code,blockquote,li,td,th,dt,dd';
    let x = 0, y = 0;
    let frame = 0, visible = false;
    function hide() {
      visible = false;
      root.classList.remove('crystal-spark-cursor-active');
      cursor.classList.remove('is-visible', 'is-hovering');
      cancelAnimationFrame(frame);
      frame = 0;
      hovered = null;
      sparkle?.cancel();
    }
    function enabled() { return pointer.matches && !motionPreference.matches; }
    function render() {
      frame = 0;
      if (visible) crystal.style.transform = `translate3d(${x}px,${y}px,0)`;
    }
    function update(event) {
      if (!enabled() || event.pointerType !== 'mouse') { hide(); return; }
      const element = event.target instanceof Element ? event.target : null;
      // Preserve native selection and editing, including text inside project cards.
      const selection = element?.closest(text);
      const control = element?.closest('a,button,[role="button"],summary');
      if (selection && !control) { hide(); return; }
      x = event.clientX;
      y = event.clientY;
      if (!visible) {
        crystal.style.transform = `translate3d(${x}px,${y}px,0)`;
        if (!cursor.matches(':popover-open')) cursor.showPopover();
      }
      visible = true;
      cursor.classList.add('is-visible');
      const next = element?.closest(interactive) || null;
      cursor.classList.toggle('is-hovering', !!next);
      if (next !== hovered) {
        sparkle?.cancel();
        if (next) {
          sparkle = secondary.animate([
            { opacity: 0, transform: 'translate(0,2px) scale(.35)' },
            { opacity: 1, transform: 'translate(1px,0) scale(1.15)', offset: .35 },
            { opacity: 0, transform: 'translate(3px,-2px) scale(.55)' }
          ], { duration: 380, easing: 'ease-out' });
        }
        hovered = next;
      }
      cursor.classList.toggle('is-light-surface', !!element?.closest('.contact.contact-redesigned,body > footer'));
      root.classList.add('crystal-spark-cursor-active');
      if (!frame) frame = requestAnimationFrame(render);
    }
    document.addEventListener('pointermove', update, { passive: true });
    document.addEventListener('pointerover', update, { passive: true });
    document.addEventListener('pointerout', event => { if (!event.relatedTarget) hide(); }, { passive: true });
    document.addEventListener('pointerdown', event => { if (event.pointerType !== 'mouse') hide(); }, { passive: true });
    // Recheck the surface under a stationary pointer during native scrolling.
    let scrollFrame = 0;
    window.addEventListener('scroll', () => {
      if (!visible || scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        if (visible) update({ pointerType: 'mouse', clientX: x, clientY: y, target: document.elementFromPoint(x, y) });
      });
    }, { passive: true });
    window.addEventListener('blur', hide);
    window.addEventListener('pagehide', hide);
    pointer.addEventListener('change', hide);
    motionPreference.addEventListener('change', hide);
    // Reorder the cursor in the top layer when an existing modal opens.
    const dialogs = document.querySelectorAll('dialog');
    const observer = new MutationObserver(() => {
      hide();
      if (cursor.matches(':popover-open')) cursor.hidePopover();
    });
    dialogs.forEach(dialog => observer.observe(dialog, { attributes: true, attributeFilter: ['open'] }));
  }

  function setupThemeToggle() {
    const button = document.querySelector('#theme-toggle');
    if (!button) return;
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    let preference = null;
    try {
      const saved = localStorage.getItem('portfolio-theme');
      if (saved === 'light' || saved === 'dark') preference = saved;
    } catch {}
    function applyTheme(theme) {
      root.dataset.theme = theme;
      const dark = theme === 'dark';
      const label = dark ? 'Dark mode active. Switch to light mode.' : 'Light mode active. Switch to dark mode.';
      button.setAttribute('aria-pressed', String(dark));
      button.setAttribute('aria-label', label);
      button.title = label;
      document.querySelector('meta[name="theme-color"]').content = dark ? '#21131e' : '#FFF7FB';
    }
    applyTheme(preference || (system.matches ? 'dark' : 'light'));
    button.hidden = false;
    button.addEventListener('click', () => {
      preference = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(preference);
      try { localStorage.setItem('portfolio-theme', preference); } catch {}
    });
    button.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (!event.repeat) button.click();
    });
    system.addEventListener('change', () => {
      if (!preference) applyTheme(system.matches ? 'dark' : 'light');
    });
    window.addEventListener('storage', event => {
      if (event.key !== 'portfolio-theme' && event.key !== null) return;
      preference = event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : null;
      applyTheme(preference || (system.matches ? 'dark' : 'light'));
    });
  }


  function updateScrollLayout() {
    // Measure the navigation independently of visual transforms.
    const offset = Math.ceil(parseFloat(getComputedStyle(navigation).top) + navigation.offsetHeight + 24);
    const contact = document.querySelector('.contact');
    const footer = document.querySelector('footer');
    // A short final section still needs enough document space to reach its anchor.
    const tail = Math.max(0, window.innerHeight - contact.offsetHeight - footer.offsetHeight);
    const changed = root.style.getPropertyValue('--nav-scroll-offset') !== `${offset}px`
      || root.style.getPropertyValue('--navigation-tail-space') !== `${tail}px`;
    if (changed) {
      root.style.setProperty('--nav-scroll-offset', `${offset}px`);
      root.style.setProperty('--navigation-tail-space', `${tail}px`);
    }
    return changed;
  }
  updateScrollLayout();

  // Native anchors also work without JavaScript.
  function updateNavigation() {
    // Highlight the section at the navigation edge, not one farther down the viewport.
    const marker = parseFloat(root.style.getPropertyValue('--nav-scroll-offset')) + 8;
    let active = sections[0]?.id;
    for (const section of sections) {
      let sectionTop = section.getBoundingClientRect().top;
      if (section.id === 'about' && root.classList.contains('profile-transfer-enabled')) {
        const story = document.querySelector('.profile-story');
        sectionTop = story.getBoundingClientRect().top + parseFloat(story.style.getPropertyValue('--profile-distance'));
      }
      if (sectionTop <= marker) active = section.id;
    }
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) {
      active = sections.at(-1)?.id;
    }
    navLinks.forEach((link) => {
      if (link.hash === `#${active}`) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  let navigationPending = false;
  function scheduleNavigation() {
    if (navigationPending) return;
    navigationPending = true;
    requestAnimationFrame(() => {
      updateNavigation();
      navigationPending = false;
    });
  }
  window.addEventListener('scroll', scheduleNavigation, { passive: true });
  window.addEventListener('resize', () => {
    updateScrollLayout();
    scheduleNavigation();
  });
  if ('ResizeObserver' in window) {
    const layoutObserver = new ResizeObserver(() => {
      if (updateScrollLayout()) {
        scheduleNavigation();
      }
    });
    [navigation, document.querySelector('.contact'), document.querySelector('footer')]
      .forEach(element => layoutObserver.observe(element));
  }
  updateNavigation();

  const contactForm = document.querySelector('#contact-form');
  const contactStatus = contactForm.querySelector('#contact-form-status');
  const contactSubmit = contactForm.querySelector('[type="submit"]');
  let contactSubmitting = false;
  // Set true if the instructor specifically requires JavaScript's native alert().
  // The custom dialog alone does not satisfy a literal native-alert requirement.
  const USE_NATIVE_CONTACT_ALERT = true;
  const confirmation = document.querySelector('#contact-confirmation');
  let confirmationFocus;
  confirmation.addEventListener('close', () => {
    contactSubmitting = false;
    contactSubmit.disabled = false;
    const target = confirmationFocus?.isConnected ? confirmationFocus : contactSubmit;
    target.focus({ preventScroll: true });
  });
  confirmation.querySelectorAll('button').forEach(button => {
    button.addEventListener('click', () => confirmation.close());
  });
  confirmation.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      confirmation.close();
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = Array.from(confirmation.querySelectorAll('button'));
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  contactForm.addEventListener('invalid', event => {
    const field = event.target;
    field.setAttribute('aria-invalid', 'true');
    const error = document.getElementById(field.getAttribute('aria-describedby'));
    if (error) error.textContent = field.validationMessage;
    contactStatus.textContent = 'Please check the highlighted fields.';
  }, true);
  contactForm.addEventListener('input', event => {
    const field = event.target;
    if (typeof field.setCustomValidity !== 'function') return;
    field.setCustomValidity('');
    field.removeAttribute('aria-invalid');
    const error = document.getElementById(field.getAttribute('aria-describedby'));
    if (error) error.textContent = '';
    contactStatus.textContent = '';
  });
  contactForm.addEventListener('submit', event => {
    event.preventDefault();
    if (contactSubmitting) return;
    const name = contactForm.elements.name;
    const message = contactForm.elements.message;
    name.setCustomValidity(name.value.trim() ? '' : 'Please enter your name.');
    message.setCustomValidity(message.value.trim() ? '' : 'Please enter a message.');
    if (!contactForm.reportValidity()) return;
    contactSubmitting = true;
    confirmationFocus = document.activeElement;
    contactSubmit.disabled = true;
    // No service exists in this static project: never claim delivery or discard the draft.
    if (USE_NATIVE_CONTACT_ALERT || typeof confirmation.showModal !== 'function') {
      window.alert('Thank you for contacting me!');
    } else if (!confirmation.open) {
      confirmation.showModal();
    }
    // Guard rapid repeated submissions without implying a network request is taking place.
    window.setTimeout(() => {
      if (!confirmation.open) {
        contactSubmitting = false;
        contactSubmit.disabled = false;
      }
    }, 500);
  });

  setupSkillsAccordion();
  setupProjectGallery();
  setupImagePreviews();
  setupProfileTransfer();
  setupPersonalBackgroundReveal();
  setupScrollReveals();
  setupProjectShowcase();
  setupContactReveal();

  function setupPersonalBackgroundReveal() {
    const paragraphs = Array.from(document.querySelectorAll('#about .about-copy > p'));
    if (!paragraphs.length) return;
    const paragraph = paragraphs[0];
    // Keep the existing text order, whitespace, and strong emphasis selectable.
    const nodes = [];
    paragraphs.forEach(item => {
      const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) nodes.push(walker.currentNode);
    });
    const words = [];
    nodes.forEach(node => {
      const fragment = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(text => {
        if (!text) return;
        if (/^\s+$/.test(text)) fragment.append(document.createTextNode(text));
        else {
          const word = document.createElement('span');
          word.className = 'personal-reveal-word';
          word.textContent = text;
          words.push(word);
          fragment.append(word);
        }
      });
      node.replaceWith(fragment);
    });
    paragraphs.forEach(item => item.classList.add('personal-background-reveal'));
    const story = document.querySelector('.profile-story');
    let frame = 0;
    let dirty = true;
    let start = 0;
    let end = 1;
    const clamp = value => Math.max(0, Math.min(1, value));
    function measure() {
      if (root.classList.contains('profile-transfer-enabled')) {
        // The introduction is stationary during the existing portrait transfer.
        const top = story.getBoundingClientRect().top + window.scrollY;
        const distance = parseFloat(story.style.getPropertyValue('--profile-distance'));
        start = top + distance * .65;
        end = top + distance * .95;
      } else {
        const top = paragraph.getBoundingClientRect().top + window.scrollY;
        start = top - window.innerHeight * .95;
        end = top - window.innerHeight * .55;
      }
      end = Math.max(start + 1, end);
      dirty = false;
    }
    function render() {
      frame = 0;
      if (dirty) measure();
      const progress = motionPreference.matches ? 1 : clamp((window.scrollY - start) / (end - start));
      // Overlap each word's reveal slightly for a continuous, reversible sweep.
      const cursor = progress * (words.length + 1);
      words.forEach((word, index) => {
        const value = clamp((cursor - index) / 2);
        word.style.setProperty('--word-visibility', (.10 + .90 * value).toFixed(3));
      });
    }
    function schedule(remeasure = false) {
      dirty ||= remeasure;
      if (!frame) frame = requestAnimationFrame(render);
    }
    window.addEventListener('scroll', () => schedule(), { passive: true });
    window.addEventListener('resize', () => schedule(true));
    window.addEventListener('pageshow', () => schedule(true));
    window.addEventListener('load', () => schedule(true), { once: true });
    motionPreference.addEventListener('change', () => schedule(true));
    if (document.fonts) document.fonts.ready.then(() => schedule(true));
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => schedule(true));
      [...paragraphs, story, navigation].forEach(element => observer.observe(element));
    }
    render();
  }

  function setupSkillsAccordion() {
    const accordion = document.querySelector('.skills-accordion');
    if (!accordion) return;
    const buttons = Array.from(accordion.querySelectorAll('.skills-toggle'));
    function setOpen(button, open) {
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      button.setAttribute('aria-expanded', String(open));
      button.closest('.skills-row').classList.toggle('is-open', open);
      panel.setAttribute('aria-hidden', String(!open));
      panel.inert = !open;
    }
    buttons.forEach((button, index) => {
      button.disabled = false;
      setOpen(button, false);
      button.addEventListener('click', () => {
        const open = button.getAttribute('aria-expanded') !== 'true';
        buttons.forEach(item => setOpen(item, item === button && open));
      });
      button.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (!event.repeat) button.click();
          return;
        }
        let next;
        if (event.key === 'ArrowDown') next = (index + 1) % buttons.length;
        if (event.key === 'ArrowUp') next = (index + buttons.length - 1) % buttons.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = buttons.length - 1;
        if (next === undefined) return;
        event.preventDefault();
        buttons[next].focus({ preventScroll: true });
      });
    });
    accordion.classList.add('is-enhanced');
    // Commit the collapsed initial layout before enabling interaction transitions.
    void accordion.offsetHeight;
    accordion.classList.add('is-ready');
  }

  function setupProfileTransfer() {
    const home = document.querySelector('.hero');
    const photo = home.querySelector('.hero-photo');
    const about = document.querySelector('#about');
    const anchor = about.querySelector('.about-portrait');
    const story = document.querySelector('.profile-story');
    const stage = story.querySelector('.profile-stage');
    const mobile = window.matchMedia('(max-width: 760px)');
    const layer = photo.cloneNode(true);
    layer.classList.add('profile-transfer');
    layer.setAttribute('aria-hidden', 'true');
    layer.querySelector('img').removeAttribute('fetchpriority');
    stage.append(layer);
    let geometry;
    let frame = 0;
    let needsMeasure = true;
    let enabled = false;

    const clamp = value => Math.min(1, Math.max(0, value));
    const ease = value => value * value * (3 - 2 * value);
    const mix = (start, end, progress) => start + (end - start) * progress;
    function localBox(element) {
      let x = 0;
      let y = 0;
      for (let node = element; node && node !== stage; node = node.offsetParent) {
        x += node.offsetLeft;
        y += node.offsetTop;
      }
      return { x, y, width: element.offsetWidth, height: element.offsetHeight };
    }
    function measure() {
      const distance = Math.round(Math.max(window.innerHeight, Math.min(window.innerWidth * .75, 1100)));
      story.style.setProperty('--profile-distance', `${distance}px`);
      const stageHeight = Math.max(window.innerHeight,
        home.querySelector('.hero-copy').offsetHeight + 160,
        about.querySelector('.about-copy').offsetHeight + 144);
      story.style.setProperty('--profile-stage-height', `${stageHeight}px`);
      const start = localBox(photo);
      const finish = anchor.getBoundingClientRect();
      const stageBox = stage.getBoundingClientRect();
      const width = Math.min(finish.width, start.width * 1.15);
      const height = width * start.height / start.width;
      const storyTop = story.getBoundingClientRect().top + window.scrollY;
      geometry = {
        distance, storyTop, start,
        end: { x: finish.x - stageBox.x + finish.width / 2,
          y: finish.y - stageBox.y + finish.height / 2, width, height }
      };
      layer.style.width = `${start.width}px`;
      layer.style.height = `${start.height}px`;
    }
    function render() {
      frame = 0;
      if (!enabled) return;
      if (needsMeasure) {
        needsMeasure = false;
        measure();
      }
      const { start, end, storyTop, distance } = geometry;
      const linear = clamp((window.scrollY - storyTop) / distance);
      const progress = ease(linear);
      const x = mix(start.x + start.width / 2, end.x, progress);
      const y = mix(start.y + start.height / 2, end.y, progress);
      // A direct slide with a small, monotonic size change, like the reference.
      // Native sticky positioning holds the portrait at a stable viewport height.
      layer.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${mix(5, 0, progress)}deg) scale(${mix(1, end.width / start.width, progress)}) translate(-50%, -50%)`;
      const homeOpacity = 1 - ease(clamp((linear - .05) / .35));
      const aboutOpacity = ease(clamp((linear - .6) / .35));
      home.style.opacity = homeOpacity;
      about.style.opacity = aboutOpacity;
      home.inert = linear > .45;
      about.inert = linear < .55;
    }
    function schedule(measureAgain = false) {
      needsMeasure ||= measureAgain;
      if (enabled && !frame) frame = requestAnimationFrame(render);
    }
    function profileScrollTop(hash) {
      if (needsMeasure) { measure(); needsMeasure = false; }
      return geometry.storyTop + (hash === '#about' ? geometry.distance : 0);
    }
    function isProfileAnchor(hash) {
      return enabled && (hash === '#home' || hash === '#about');
    }
    function restoreProfileAnchor() {
      if (isProfileAnchor(location.hash)) {
        window.scrollTo({ top: profileScrollTop(location.hash), behavior: 'instant' });
      }
    }

    let navigationFrame = 0;
    function cancelNavigationScroll() {
      cancelAnimationFrame(navigationFrame);
      navigationFrame = 0;
    }
    function scrollToAnchor(section) {
      cancelNavigationScroll();
      const hash = `#${section.id}`;
      const offset = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
      const margin = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
      const start = window.scrollY;
      const anchor = hash === '#skills' ? section.parentElement : section;
      const target = isProfileAnchor(hash) ? profileScrollTop(hash) :
        start + anchor.getBoundingClientRect().top - offset - margin;
      const end = Math.max(0, Math.min(target, root.scrollHeight - window.innerHeight));
      if (motionPreference.matches || Math.abs(start - end) < 1) {
        window.scrollTo({ top: end, behavior: 'instant' });
        return;
      }
      const started = performance.now();
      function step(now) {
        const progress = clamp((now - started) / 900);
        window.scrollTo({ top: mix(start, end, ease(progress)), behavior: 'instant' });
        navigationFrame = progress < 1 ? requestAnimationFrame(step) : 0;
      }
      navigationFrame = requestAnimationFrame(step);
    }
    function updateMode() {
      enabled = !motionPreference.matches && !mobile.matches;
      root.classList.toggle('profile-transfer-enabled', enabled);
      layer.hidden = !enabled;
      if (!enabled) {
        cancelAnimationFrame(frame);
        frame = 0;
        home.style.removeProperty('opacity');
        about.style.removeProperty('opacity');
        home.inert = false;
        about.inert = false;
        return;
      }
      needsMeasure = true;
      render();
    }
    const anchorLinks = new Set([...navLinks, ...document.querySelectorAll('a[href="#home"], a[href="#about"]')]);
    anchorLinks.forEach(link => {
      link.addEventListener('click', event => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const section = document.getElementById(link.hash.slice(1));
        if (!section) return;
        event.preventDefault();
        if (location.hash !== link.hash) history.pushState(null, '', link.hash);
        scrollToAnchor(section);
      });
    });
    window.addEventListener('wheel', cancelNavigationScroll, { passive: true });
    window.addEventListener('touchstart', cancelNavigationScroll, { passive: true });
    window.addEventListener('keydown', event => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) cancelNavigationScroll();
    });
    window.addEventListener('hashchange', () => {
      cancelNavigationScroll();
      restoreProfileAnchor();
    });
    window.addEventListener('scroll', () => schedule(), { passive: true });
    window.addEventListener('resize', () => schedule(true));
    window.addEventListener('pageshow', () => schedule(true));
    window.addEventListener('load', () => {
      schedule(true);
      if (location.hash === '#about') restoreProfileAnchor();
    }, { once: true });
    motionPreference.addEventListener('change', () => {
      cancelNavigationScroll();
      updateMode();
    });
    mobile.addEventListener('change', updateMode);
    if (document.fonts) document.fonts.ready.then(() => schedule(true));
    [photo.querySelector('img'), anchor.querySelector('img')].forEach(img => {
      if (!img.complete) img.addEventListener('load', () => schedule(true), { once: true });
    });
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => schedule(true));
      [home, about, navigation].forEach(element => observer.observe(element));
    }
    updateMode();
  }

  function setupScrollReveals() {
    if (motionPreference.matches || typeof window.IntersectionObserver !== 'function') return;
    const elements = Array.from(document.querySelectorAll(
      '.hero-copy > .eyebrow, .hero-greeting, .hero-welcome, .hero-copy h1, .hero-sub, .hero-actions, .hero-art, '
      + '.section-heading, .about-info, .about-copy, .skill-card, '
      + '.about-detail-content > :is(#about-education-title, #about-interests-title), '
      + ':is([aria-labelledby="about-education-title"], [aria-labelledby="about-interests-title"]) .about-detail-copy > :is(p, ul), '
      + '.skills-table-wrap, .contact-form, .contact h2, .contact-intro, .contact-panel > .button, .email-link'
    )).filter(element => !element.closest('.projects, .contact, #skills') ||
      element.matches('#skills > .section-heading'));
    const revealParts = element => element.matches('#skills > .section-heading') ?
      element.querySelectorAll(':scope > .eyebrow, :scope > h2') : [element];
    // Only JavaScript-enhanced elements are hidden; observe each entrance once.
    function reveal(entries, currentObserver) {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        revealParts(entry.target).forEach(part => part.classList.add('is-visible'));
        currentObserver.unobserve(entry.target);
      });
    }
    const observer = new IntersectionObserver(reveal, { threshold: 0 });
    elements.forEach((element) => {
      revealParts(element).forEach(part => part.classList.add('scroll-reveal'));
      observer.observe(element);
    });
    // Commit the starting state before the observer reveals initial viewport content.
    if (elements.length) getComputedStyle(elements[0]).opacity;
    motionPreference.addEventListener('change', () => {
      if (motionPreference.matches) {
        observer.disconnect();
        elements.forEach(element => revealParts(element).forEach(part => part.classList.add('is-visible')));
      }
    });
  }

  function setupContactReveal() {
    const contact = document.querySelector('#contact');
    if (!contact) return;
    const clamp = value => Math.min(1, Math.max(0, value));
    let geometry;
    let enabled = false;
    let frame = 0;
    let needsMeasure = true;
    function measure() {
      const top = contact.getBoundingClientRect().top + window.scrollY;
      const start = top - window.innerHeight;
      const bottom = Math.max(0, root.scrollHeight - window.innerHeight);
      const offset = parseFloat(getComputedStyle(root).getPropertyValue('--nav-scroll-offset')) || 116;
      geometry = { start, end: Math.max(start + 1, Math.min(top - offset, bottom)),
        movement: Math.min(window.innerHeight * (window.innerWidth <= 760 ? .22 : .32), window.innerWidth <= 760 ? 140 : 230) };
    }
    function render() {
      frame = 0;
      if (motionPreference.matches) { updateMode(); return; }
      if (!enabled) return;
      if (needsMeasure) { needsMeasure = false; measure(); }
      const progress = clamp((window.scrollY - geometry.start) / (geometry.end - geometry.start));
      const eased = progress * progress * (3 - 2 * progress);
      contact.style.setProperty('--contact-color-progress', '1');
      contact.style.setProperty('--contact-reveal-y', `${-geometry.movement * (1 - eased)}px`);
      contact.style.setProperty('--contact-reveal-opacity', String(.60 + .40 * eased));
    }
    function schedule(measureAgain = false) {
      needsMeasure ||= measureAgain;
      if (enabled && !frame) frame = requestAnimationFrame(render);
    }
    function updateMode() {
      enabled = !motionPreference.matches;
      contact.classList.toggle('contact-scroll-reveal', enabled);
      needsMeasure = true;
      if (!enabled) {
        cancelAnimationFrame(frame);
        frame = 0;
        contact.style.removeProperty('--contact-reveal-y');
        contact.style.removeProperty('--contact-reveal-opacity');
        contact.style.removeProperty('--contact-color-progress');
        return;
      }
      render();
    }
    window.addEventListener('scroll', () => {
      if (enabled === motionPreference.matches) updateMode();
      else schedule();
    }, { passive: true });
    window.addEventListener('resize', () => schedule(true));
    window.addEventListener('pageshow', () => schedule(true));
    window.addEventListener('load', () => schedule(true), { once: true });
    if (document.fonts) document.fonts.ready.then(() => schedule(true));
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => schedule(true));
      observer.observe(contact);
      observer.observe(document.querySelector('main'));
    }
    motionPreference.addEventListener('change', updateMode);
    updateMode();
  }

  function setupProjectShowcase() {
    const gallery = document.querySelector('.projects');
    const track = gallery?.querySelector('.project-window-track');
    if (!track) return;
    const browser = track.querySelector('.project-browser-shared');
    const viewport = browser.querySelector('.project-browser-viewport');
    const content = browser.querySelector('.project-browser-content');
    const shortScreen = window.matchMedia('(max-height: 420px)');
    const clamp = value => Math.min(1, Math.max(0, value));
    let geometry;
    let enabled = false;
    let frame = 0;
    let needsMeasure = true;

    function measure() {
      const offset = parseFloat(getComputedStyle(root).getPropertyValue('--nav-scroll-offset')) || 116;
      const height = Math.max(240, window.innerHeight - offset - 24);
      track.style.setProperty('--project-window-height', `${height}px`);
      const overflow = Math.max(0, content.scrollHeight - viewport.clientHeight);
      track.style.height = `${height + overflow}px`;
      geometry = { start: track.getBoundingClientRect().top + window.scrollY - offset,
        overflow, viewportHeight: viewport.clientHeight };
    }
    function render() {
      frame = 0;
      if (motionPreference.matches || shortScreen.matches) { updateMode(); return; }
      if (!enabled) return;
      if (needsMeasure) { needsMeasure = false; measure(); }
      const progress = clamp((window.scrollY - geometry.start) / Math.max(1, geometry.overflow));
      content.style.transform = `translate3d(0, ${-geometry.overflow * progress}px, 0)`;
      const entering = clamp(1 + (window.scrollY - geometry.start) / (window.innerHeight * .85));
      const settled = entering * entering * (3 - 2 * entering);
      const remaining = 1 - settled;
      browser.style.opacity = String(.55 + .45 * settled);
      browser.style.transform = `perspective(1200px) translate3d(0, ${96 * remaining}px, 0) rotateX(${16 * remaining}deg) rotateZ(${-1.2 * remaining}deg) scale(${1 - .12 * remaining})`;
    }
    function schedule(measureAgain = false) {
      needsMeasure ||= measureAgain;
      if (enabled && !frame) frame = requestAnimationFrame(render);
    }
    function updateMode() {
      enabled = !motionPreference.matches && !shortScreen.matches;
      gallery.classList.toggle('project-window-scroll', enabled);
      needsMeasure = true;
      if (!enabled) {
        cancelAnimationFrame(frame);
        frame = 0;
        track.style.removeProperty('height');
        track.style.removeProperty('--project-window-height');
        content.style.removeProperty('transform');
        browser.style.removeProperty('opacity');
        browser.style.removeProperty('transform');
        return;
      }
      render();
    }
    // Tabbing to content outside the frame advances the native page to reveal it.
    content.addEventListener('focusin', event => {
      if (!enabled) return;
      if (needsMeasure) { measure(); needsMeasure = false; }
      const bounds = event.target.getBoundingClientRect();
      const visible = viewport.getBoundingClientRect();
      if (bounds.top >= visible.top && bounds.bottom <= visible.bottom) return;
      let y = 0;
      for (let element = event.target; element && element !== content; element = element.offsetParent) y += element.offsetTop;
      const offset = Math.max(0, Math.min(geometry.overflow, y - geometry.viewportHeight * .4));
      window.scrollTo({ top: geometry.start + offset, behavior: 'instant' });
      render();
    });
    content.querySelectorAll('img').forEach(image => {
      if (!image.complete) image.addEventListener('load', () => schedule(true), { once: true });
    });
    window.addEventListener('scroll', () => {
      if (enabled === (motionPreference.matches || shortScreen.matches)) updateMode();
      else schedule();
    }, { passive: true });
    window.addEventListener('resize', () => schedule(true));
    window.addEventListener('pageshow', () => schedule(true));
    window.addEventListener('load', () => schedule(true), { once: true });
    if (document.fonts) document.fonts.ready.then(() => schedule(true));
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => schedule(true));
      observer.observe(content);
      observer.observe(document.querySelector('main'));
    }
    motionPreference.addEventListener('change', updateMode);
    shortScreen.addEventListener('change', updateMode);
    updateMode();
  }

  function setupImagePreviews() {
    const dialog = document.querySelector('#certificate-dialog');
    if (!dialog || typeof dialog.showModal !== 'function') return;
    const buttons = document.querySelectorAll('.certificate-preview, .project-image-preview');
    const preview = dialog.querySelector('.certificate-dialog-image');
    const closeButton = dialog.querySelector('.certificate-close');
    let opener;
    let saved;
    buttons.forEach(button => {
      button.disabled = false;
      button.addEventListener('click', () => {
        if (dialog.open) return;
        opener = button;
        const image = button.querySelector('img');
        const title = button.closest('.project-card, .certificate-card').querySelector('h3, h4').textContent;
        preview.src = button.dataset.fullSrc || image.currentSrc || image.src;
        preview.alt = image.alt;
        dialog.querySelector('#certificate-dialog-title').textContent = title;
        saved = { overflow: root.style.overflow, bodyOverflow: document.body.style.overflow,
          gutter: root.style.scrollbarGutter, scroll: window.scrollY };
        root.style.scrollbarGutter = 'stable';
        root.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';
        dialog.showModal();
        closeButton.focus({ preventScroll: true });
      });
      button.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        if (!event.repeat) button.click();
      });
    });
    function restorePage() {
      if (!saved) return;
      root.style.overflow = saved.overflow;
      document.body.style.overflow = saved.bodyOverflow;
      root.style.scrollbarGutter = saved.gutter;
      window.scrollTo({ top: saved.scroll, behavior: 'instant' });
      opener?.focus({ preventScroll: true });
      saved = undefined;
    }
    function closeImagePreview() {
      if (!dialog.open) return;
      dialog.close();
      // Restore synchronously, even if the browser defers the native close event.
      restorePage();
    }
    closeButton.addEventListener('click', closeImagePreview);
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      closeImagePreview();
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) closeImagePreview();
    });
    dialog.addEventListener('close', restorePage);
  }

  function setupProjectGallery() {
    const gallery = document.querySelector('.projects');
    const dialog = gallery.querySelector('#project-dialog');
    // Without dialog support or JavaScript, all original card information stays visible.
    if (typeof dialog.showModal !== 'function') return;
    const panel = dialog.querySelector('.project-dialog-panel');
    const visual = dialog.querySelector('.project-dialog-visual');
    const closeButton = dialog.querySelector('.project-close');
    const githubRepositories = {
      'Classence': 'https://github.com/otadoycyrene5/Student-Monitoring-System',
      'Student CRUD System': 'https://github.com/otadoycyrene5/Student-Records-Management-System',
      'Student Records Management System': 'https://github.com/otadoycyrene5/Student-Records-Management-System',
      'E-Watch': 'https://github.com/otadoycyrene5/Online-Exam-Monitoring',
    };
    let opener;
    let closeTimer;
    let closing = false;
    let savedOverflow;
    let savedBodyOverflow;
    let savedGutter;
    let scrollPosition;

    function finishClose() {
      window.clearTimeout(closeTimer);
      panel.removeEventListener('animationend', finishCloseAnimation);
      dialog.classList.remove('is-closing');
      dialog.close();
      root.style.overflow = savedOverflow;
      document.body.style.overflow = savedBodyOverflow;
      root.style.scrollbarGutter = savedGutter;
      window.scrollTo({ top: scrollPosition, behavior: 'instant' });
      opener?.focus({ preventScroll: true });
      closing = false;
    }

    function finishCloseAnimation(event) {
      if (event.target === panel && event.animationName === 'project-close') finishClose();
    }

    function closeProject() {
      if (!dialog.open || closing) return;
      closing = true;
      if (motionPreference.matches) {
        finishClose();
        return;
      }
      dialog.classList.add('is-closing');
      if (getComputedStyle(panel).animationName === 'none') {
        finishClose();
        return;
      }
      panel.addEventListener('animationend', finishCloseAnimation);
      closeTimer = window.setTimeout(finishClose, 350);
    }

    function openProject(card, button) {
      if (dialog.open) return;
      opener = button;
      const source = card.querySelector('.project-visual');
      const preview = source.cloneNode(true);
      const imageButton = preview.querySelector('.project-image-preview');
      const imageFrame = document.createElement('div');
      imageFrame.className = imageButton.className;
      imageFrame.classList.remove('project-image-preview');
      imageFrame.append(...imageButton.childNodes);
      imageButton.replaceWith(imageFrame);
      visual.replaceChildren(preview);
      dialog.querySelector('#project-dialog-number').textContent = card.querySelector('.project-topline > span').textContent;
      dialog.querySelector('#project-dialog-title').textContent = card.querySelector('h3').textContent;
      dialog.querySelector('#project-dialog-description').textContent = card.querySelector('.project-meta > p').textContent;
      const tags = dialog.querySelector('.project-dialog-tags');
      tags.replaceChildren(...Array.from(card.querySelectorAll('.project-feature-tags > li'), tag => tag.cloneNode(true)));
      tags.hidden = !tags.children.length;


      // Optional fields appear only when the source card supplies real information.
      const technologies = dialog.querySelector('.project-technologies');
      technologies.querySelector('p').textContent = card.dataset.technologies || '';
      technologies.hidden = !card.dataset.technologies;
      const links = dialog.querySelector('.project-links');
      links.replaceChildren();
      card.querySelectorAll('a[data-project-link]').forEach((link) => links.append(link.cloneNode(true)));
      const repository = githubRepositories[card.querySelector('h3').textContent.trim()];
      if (repository) {
        const url = new URL(repository);
        if (url.protocol === 'https:' && url.hostname === 'github.com' && /^\/[^/]+\/[^/]+\/?$/.test(url.pathname)) {
          const githubLink = document.createElement('a');
          githubLink.className = 'project-github';
          githubLink.href = repository;
          githubLink.target = '_blank';
          githubLink.rel = 'noopener noreferrer';
          githubLink.setAttribute('aria-label', `View ${card.querySelector('h3').textContent} on GitHub (opens in a new tab)`);
          githubLink.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-github"/></svg><span>View on GitHub</span><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>';
          links.append(githubLink);
        }
      }
      links.hidden = !links.children.length;

      savedOverflow = root.style.overflow;
      savedBodyOverflow = document.body.style.overflow;
      savedGutter = root.style.scrollbarGutter;
      scrollPosition = window.scrollY;
      root.style.scrollbarGutter = 'stable';
      root.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      dialog.showModal();
      closeButton.focus({ preventScroll: true });

    }

    gallery.querySelectorAll('.project-card').forEach((card) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'project-open';
      button.setAttribute('aria-label', `Explore ${card.querySelector('h3').textContent}`);
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-controls', dialog.id);
      button.innerHTML = '<span class="project-open-label">Explore project <span aria-hidden="true">↗</span></span>';
      button.addEventListener('click', () => openProject(card, button));
      card.querySelector('.project-meta').append(button);
    });
    gallery.classList.add('gallery-enhanced');
    closeButton.addEventListener('click', closeProject);
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); closeProject(); });
    dialog.addEventListener('click', (event) => { if (event.target === dialog) closeProject(); });
    motionPreference.addEventListener('change', () => {
      if (!dialog.open || !motionPreference.matches) return;
      if (closing) finishClose();
    });
  }

  if (document.fonts) document.fonts.ready.then(() => { updateScrollLayout(); scheduleNavigation(); });
  window.addEventListener('load', () => { updateScrollLayout(); scheduleNavigation(); }, { once: true });
})();
