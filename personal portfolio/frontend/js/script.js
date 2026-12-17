(() => {
  'use strict';

  const SCROLL_DURATION = 900;
  const SUBMIT_DELAY = 500;
  const CLOSE_TIMEOUT = 350;

  const sections = document.querySelectorAll('main section[id]');
  const contact = document.querySelector('#contact');
  const footer = document.querySelector('footer');
  const navLinks = document.querySelectorAll('nav a');
  const navigation = document.querySelector('.topbar');
  const root = document.documentElement;
  const story = document.querySelector('.profile-story');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const clamp = value => Math.min(1, Math.max(0, value));
  const ease = value => value * value * (3 - 2 * value);

  let navigationPending = false;

  setupTheme();
  setupCursor();
  setupNavigation();
  setupContactForm();
  setupSkills();
  setupProjectDialog();
  setupPreviews();
  setupPortrait();
  setupAboutText();
  setupReveals();
  setupProjectScroll();
  setupContactScroll();

  function setupCursor() {
    const pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const cursor = document.querySelector('.spark-cursor');
    // A popover keeps the cursor above open dialogs.
    if (typeof cursor.showPopover !== 'function') return;
    cursor.hidden = false;
    const crystal = cursor.querySelector('.spark-pointer');
    const secondary = crystal.querySelector('.spark-secondary');
    let sparkle;
    let hovered = null;
    const controls = 'a, button';
    const interactive = controls + ', .project-card';
    const text = 'p, input, textarea, li, td, th, dt, dd';
    let x = 0;
    let y = 0;
    let frame = 0;
    let visible = false;

    function hide() {
      visible = false;
      root.classList.remove('custom-cursor');
      cursor.classList.remove('is-visible', 'is-hovering');
      cancelAnimationFrame(frame);
      frame = 0;
      hovered = null;
      sparkle?.cancel();
    }

    function render() {
      frame = 0;
      if (visible) crystal.style.transform = `translate3d(${x}px,${y}px,0)`;
    }

    function updateHover(next) {
      if (next === hovered) return;
      hovered = next;
      cursor.classList.toggle('is-hovering', Boolean(next));
      sparkle?.cancel();
      if (!next) return;

      sparkle = secondary.animate([
        { opacity: 0, transform: 'translate(0,2px) scale(.35)' },
        { opacity: 1, transform: 'translate(1px,0) scale(1.15)', offset: .35 },
        { opacity: 0, transform: 'translate(3px,-2px) scale(.55)' }
      ], { duration: 380, easing: 'ease-out' });
    }

    function update(event) {
      if (!pointer.matches || reducedMotion.matches || event.pointerType !== 'mouse') {
        hide();
        return;
      }

      const element = event.target;
      if (element?.closest(text) && !element.closest(controls)) {
        hide();
        return;
      }
      x = event.clientX;
      y = event.clientY;
      if (!visible) {
        crystal.style.transform = `translate3d(${x}px,${y}px,0)`;
        if (!cursor.matches(':popover-open')) cursor.showPopover();
      }
      visible = true;
      cursor.classList.add('is-visible');
      updateHover(element?.closest(interactive) || null);
      cursor.classList.toggle('is-light-surface', !!element?.closest('.contact,body > footer'));
      root.classList.add('custom-cursor');
      if (!frame) frame = requestAnimationFrame(render);
    }

    document.addEventListener('pointermove', update, { passive: true });
    document.addEventListener('pointerover', update, { passive: true });
    document.addEventListener('pointerout', event => {
      if (!event.relatedTarget) hide();
    }, { passive: true });
    document.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'mouse') hide();
    }, { passive: true });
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
    reducedMotion.addEventListener('change', hide);
    const dialogs = document.querySelectorAll('dialog');
    const observer = new MutationObserver(() => {
      hide();
      if (cursor.matches(':popover-open')) cursor.hidePopover();
    });
    dialogs.forEach(dialog => observer.observe(dialog, { attributes: true, attributeFilter: ['open'] }));
  }

  // Holding Enter should activate a button only once.
  function activateButton(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return false;
    event.preventDefault();
    if (!event.repeat) event.currentTarget.click();
    return true;
  }

  function setupTheme() {
    const button = document.querySelector('#theme-toggle');
    if (!button) return;
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    let preference = null;
    try {
      const saved = localStorage.getItem('portfolio-theme');
      if (saved === 'light' || saved === 'dark') preference = saved;
    } catch {
      // Private browsing may block storage. Use the system theme instead.
      preference = null;
    }

    function applyTheme() {
      const theme = preference || (system.matches ? 'dark' : 'light');
      root.dataset.theme = theme;
      const dark = theme === 'dark';
      const label = dark ? 'Dark mode active. Switch to light mode.' : 'Light mode active. Switch to dark mode.';
      button.setAttribute('aria-pressed', String(dark));
      button.setAttribute('aria-label', label);
      button.title = label;
      document.querySelector('meta[name="theme-color"]').content = dark ? '#21131e' : '#FFF7FB';
    }

    applyTheme();
    button.hidden = false;
    button.addEventListener('click', () => {
      preference = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
      try {
        localStorage.setItem('portfolio-theme', preference);
      } catch {
        // Keep the choice for this page even when storage is blocked.
      }
    });
    button.addEventListener('keydown', activateButton);
    system.addEventListener('change', () => {
      if (!preference) applyTheme();
    });
    window.addEventListener('storage', event => {
      if (event.key !== 'portfolio-theme' && event.key !== null) return;
      preference = event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : null;
      applyTheme();
    });
  }

  function updateScrollLayout() {
    const offset = Math.ceil(parseFloat(getComputedStyle(navigation).top) + navigation.offsetHeight + 24);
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

  function updateNavigation() {
    const marker = parseFloat(root.style.getPropertyValue('--nav-scroll-offset')) + 8;
    let active = sections[0]?.id;
    for (const section of sections) {
      let sectionTop = section.getBoundingClientRect().top;
      if (section.id === 'about' && root.classList.contains('profile-transfer-enabled')) {
        sectionTop = story.getBoundingClientRect().top + parseFloat(story.style.getPropertyValue('--profile-distance'));
      }
      if (sectionTop <= marker) active = section.id;
    }
    if (window.scrollY + window.innerHeight >= root.scrollHeight - 4) {
      active = contact.id;
    }

    navLinks.forEach((link) => {
      if (link.hash === `#${active}`) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }

  function scheduleNavigation() {
    if (navigationPending) return;
    navigationPending = true;
    requestAnimationFrame(() => {
      updateNavigation();
      navigationPending = false;
    });
  }

  function refreshNavigation() {
    updateScrollLayout();
    scheduleNavigation();
  }

  function setupNavigation() {
    updateScrollLayout();
    window.addEventListener('scroll', scheduleNavigation, { passive: true });
    window.addEventListener('resize', refreshNavigation);
    window.addEventListener('load', refreshNavigation, { once: true });
    document.fonts?.ready.then(refreshNavigation);

    if ('ResizeObserver' in window) {
      const layoutObserver = new ResizeObserver(() => {
        if (updateScrollLayout()) {
          scheduleNavigation();
        }
      });
      [navigation, contact, footer]
        .forEach(element => layoutObserver.observe(element));
    }
    updateNavigation();
  }

  function setupContactForm() {
    const form = document.querySelector('#contact-form');
    const status = form.querySelector('#contact-form-status');
    const submitButton = form.querySelector('[type="submit"]');

    function showError(field, message) {
      const error = document.getElementById(field.getAttribute('aria-describedby'));
      if (error) error.textContent = message;
    }

    form.addEventListener('invalid', event => {
      const field = event.target;
      field.setAttribute('aria-invalid', 'true');
      showError(field, field.validationMessage);
      status.textContent = 'Please check the highlighted fields.';
    }, true);

    form.addEventListener('input', event => {
      const field = event.target;
      if (typeof field.setCustomValidity !== 'function') return;
      field.setCustomValidity('');
      field.removeAttribute('aria-invalid');
      showError(field, '');
      status.textContent = '';
    });

    form.addEventListener('submit', event => {
      event.preventDefault();
      if (submitButton.disabled) return;
      const name = form.elements.name;
      const message = form.elements.message;
      name.setCustomValidity(name.value.trim() ? '' : 'Please enter your name.');
      message.setCustomValidity(message.value.trim() ? '' : 'Please enter a message.');
      if (!form.reportValidity()) return;

      // This static form keeps the draft and only confirms locally.
      submitButton.disabled = true;
      window.alert('Thank you for contacting me!');
      window.setTimeout(() => {
        submitButton.disabled = false;
      }, SUBMIT_DELAY);
    });
  }

  function watchLayout(schedule) {
    const refresh = () => schedule(true);
    window.addEventListener('resize', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('load', refresh, { once: true });
    document.fonts?.ready.then(refresh);
  }

  function splitWords(paragraphs) {
    const nodes = [];
    paragraphs.forEach(item => {
      const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) nodes.push(walker.currentNode);
    });
    const words = [];
    for (const node of nodes) {
      const fragment = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(text => {
        if (!text) return;
        if (/^\s+$/.test(text)) fragment.append(document.createTextNode(text));
        else {
          const word = document.createElement('span');
          word.className = 'reveal-word';
          word.textContent = text;
          words.push(word);
          fragment.append(word);
        }
      });
      node.replaceWith(fragment);
    }
    return words;
  }

  function setupAboutText() {
    const paragraphs = document.querySelectorAll('#about .about-copy > p');
    if (!paragraphs.length) return;
    const words = splitWords(paragraphs);
    let frame = 0;
    let dirty = true;
    let start = 0;
    let end = 1;

    function measure() {
      if (root.classList.contains('profile-transfer-enabled')) {
        const top = story.getBoundingClientRect().top + window.scrollY;
        const distance = parseFloat(story.style.getPropertyValue('--profile-distance'));
        start = top + distance * .65;
        end = top + distance * .95;
      } else {
        const top = paragraphs[0].getBoundingClientRect().top + window.scrollY;
        start = top - window.innerHeight * .95;
        end = top - window.innerHeight * .55;
      }
      end = Math.max(start + 1, end);
      dirty = false;
    }

    function render() {
      frame = 0;
      if (dirty) measure();
      const progress = reducedMotion.matches ? 1 : clamp((window.scrollY - start) / (end - start));
      // Overlap each word's reveal slightly for a continuous, reversible sweep.
      const cursor = progress * (words.length + 1);
      words.forEach((word, index) => {
        const value = clamp((cursor - index) / 2);
        word.style.setProperty('--word-visibility', (.10 + .90 * value).toFixed(3));
      });
    }

    function schedule(remeasure = false) {
      if (remeasure) dirty = true;
      if (!frame) frame = requestAnimationFrame(render);
    }

    window.addEventListener('scroll', () => schedule(), { passive: true });
    watchLayout(schedule);
    reducedMotion.addEventListener('change', () => schedule(true));
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => schedule(true));
      [...paragraphs, story, navigation].forEach(element => observer.observe(element));
    }

    render();
  }

  function setupSkills() {
    const accordion = document.querySelector('.skills-accordion');
    if (!accordion) return;
    const buttons = accordion.querySelectorAll('.skills-toggle');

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
        if (activateButton(event)) return;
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

  function setupPortrait() {
    const home = document.querySelector('.hero');
    const photo = home.querySelector('.hero-photo');
    const about = document.querySelector('#about');
    const anchor = about.querySelector('.about-portrait');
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
      const storyTop = story.getBoundingClientRect().top + window.scrollY;
      geometry = {
        distance, storyTop, start,
        end: { x: finish.x - stageBox.x + finish.width / 2,
          y: finish.y - stageBox.y + finish.height / 2, width }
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
      const rotation = mix(5, 0, progress);
      const scale = mix(1, end.width / start.width, progress);
      layer.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rotation}deg) scale(${scale}) translate(-50%, -50%)`;
      const homeOpacity = 1 - ease(clamp((linear - .05) / .35));
      const aboutOpacity = ease(clamp((linear - .6) / .35));
      home.style.opacity = homeOpacity;
      about.style.opacity = aboutOpacity;
      home.inert = linear > .45;
      about.inert = linear < .55;
    }

    function schedule(measureAgain = false) {
      if (measureAgain) needsMeasure = true;
      if (enabled && !frame) frame = requestAnimationFrame(render);
    }

    function profileScrollTop(hash) {
      if (needsMeasure) {
        measure();
        needsMeasure = false;
      }
      return geometry.storyTop + (hash === '#about' ? geometry.distance : 0);
    }

    function isProfileAnchor(hash) {
      return enabled && (hash === '#home' || hash === '#about');
    }

    function restoreAnchor() {
      if (isProfileAnchor(location.hash)) {
        window.scrollTo({ top: profileScrollTop(location.hash), behavior: 'instant' });
      }
    }

    let navigationFrame = 0;

    function stopScrolling() {
      cancelAnimationFrame(navigationFrame);
      navigationFrame = 0;
    }

    function anchorPosition(section) {
      const hash = `#${section.id}`;
      const offset = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
      const margin = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
      const start = window.scrollY;
      const anchor = hash === '#skills' ? section.parentElement : section;
      const target = isProfileAnchor(hash) ? profileScrollTop(hash) :
        start + anchor.getBoundingClientRect().top - offset - margin;
      return Math.max(0, Math.min(target, root.scrollHeight - window.innerHeight));
    }

    function scrollToAnchor(section) {
      stopScrolling();
      const start = window.scrollY;
      const end = anchorPosition(section);
      if (reducedMotion.matches || Math.abs(start - end) < 1) {
        window.scrollTo({ top: end, behavior: 'instant' });
        return;
      }

      const started = performance.now();

      function step(now) {
        const progress = clamp((now - started) / SCROLL_DURATION);
        window.scrollTo({ top: mix(start, end, ease(progress)), behavior: 'instant' });
        navigationFrame = progress < 1 ? requestAnimationFrame(step) : 0;
      }
      navigationFrame = requestAnimationFrame(step);
    }

    function updateMode() {
      enabled = !reducedMotion.matches && !mobile.matches;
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

    const anchorLinks = document.querySelectorAll('nav a, a[href="#home"], a[href="#about"]');
    anchorLinks.forEach(link => {
      link.addEventListener('click', event => {
        const modifiedClick = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
        if (event.defaultPrevented || event.button !== 0 || modifiedClick) return;
        const section = document.getElementById(link.hash.slice(1));
        if (!section) return;
        event.preventDefault();
        if (location.hash !== link.hash) history.pushState(null, '', link.hash);
        scrollToAnchor(section);
      });
    });
    window.addEventListener('wheel', stopScrolling, { passive: true });
    window.addEventListener('touchstart', stopScrolling, { passive: true });
    window.addEventListener('keydown', event => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) stopScrolling();
    });
    window.addEventListener('hashchange', () => {
      stopScrolling();
      restoreAnchor();
    });
    window.addEventListener('scroll', () => schedule(), { passive: true });
    watchLayout(schedule);
    window.addEventListener('load', () => {
      if (location.hash === '#about') restoreAnchor();
    }, { once: true });
    reducedMotion.addEventListener('change', () => {
      stopScrolling();
      updateMode();
    });
    mobile.addEventListener('change', updateMode);
    [photo.querySelector('img'), anchor.querySelector('img')].forEach(img => {
      if (!img.complete) img.addEventListener('load', () => schedule(true), { once: true });
    });
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => schedule(true));
      [home, about, navigation].forEach(element => observer.observe(element));
    }

    updateMode();
  }

  function setupReveals() {
    if (reducedMotion.matches || typeof window.IntersectionObserver !== 'function') return;
    const elements = document.querySelectorAll(`
      .hero-copy > .eyebrow, .hero-greeting, .hero-welcome, .hero-copy h1,
      .hero-sub, .hero-actions, .hero-art, #about .section-heading, .about-copy,
      #about-education-title, #about-interests-title, #skills > .section-heading,
      [aria-labelledby="about-education-title"] .about-detail-copy > p,
      [aria-labelledby="about-interests-title"] .about-detail-copy > :is(p, ul)
    `);

    function revealParts(element) {
      if (element.matches('#skills > .section-heading')) {
        return element.querySelectorAll(':scope > .eyebrow, :scope > h2');
      }
      return [element];
    }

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
    if (elements.length) void elements[0].offsetHeight;
    reducedMotion.addEventListener('change', () => {
      if (reducedMotion.matches) {
        observer.disconnect();
        elements.forEach(element => revealParts(element).forEach(part => part.classList.add('is-visible')));
      }
    });
  }

  function setupContactScroll() {
    let geometry;
    let enabled = false;
    let frame = 0;
    let needsMeasure = true;

    function measure() {
      const top = contact.getBoundingClientRect().top + window.scrollY;
      const start = top - window.innerHeight;
      const bottom = Math.max(0, root.scrollHeight - window.innerHeight);
      const offset = parseFloat(getComputedStyle(root).getPropertyValue('--nav-scroll-offset')) || 116;
      const end = Math.max(start + 1, Math.min(top - offset, bottom));
      const movement = window.innerWidth <= 760
        ? Math.min(window.innerHeight * .22, 140)
        : Math.min(window.innerHeight * .32, 230);
      geometry = { start, end, movement };
    }

    function render() {
      frame = 0;
      if (reducedMotion.matches) {
        updateMode();
        return;
      }
      if (!enabled) return;
      if (needsMeasure) {
        needsMeasure = false;
        measure();
      }

      const progress = clamp((window.scrollY - geometry.start) / (geometry.end - geometry.start));
      const eased = ease(progress);
      contact.style.setProperty('--contact-reveal-y', `${-geometry.movement * (1 - eased)}px`);
      contact.style.setProperty('--contact-reveal-opacity', String(.60 + .40 * eased));
    }

    function schedule(measureAgain = false) {
      if (measureAgain) needsMeasure = true;
      if (enabled && !frame) frame = requestAnimationFrame(render);
    }

    function updateMode() {
      enabled = !reducedMotion.matches;
      contact.classList.toggle('contact-scroll-reveal', enabled);
      needsMeasure = true;
      if (!enabled) {
        cancelAnimationFrame(frame);
        frame = 0;
        contact.style.removeProperty('--contact-reveal-y');
        contact.style.removeProperty('--contact-reveal-opacity');
        return;
      }

      render();
    }

    window.addEventListener('scroll', () => schedule(), { passive: true });
    watchLayout(schedule);
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => schedule(true));
      observer.observe(contact);
      observer.observe(document.querySelector('main'));
    }

    reducedMotion.addEventListener('change', updateMode);
    updateMode();
  }

  function setupProjectScroll() {
    const gallery = document.querySelector('.projects');
    const track = gallery?.querySelector('.project-window-track');
    if (!track) return;
    const browser = track.querySelector('.project-browser');
    const viewport = browser.querySelector('.project-browser-viewport');
    const content = browser.querySelector('.project-browser-content');
    const shortScreen = window.matchMedia('(max-height: 420px)');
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
      if (reducedMotion.matches || shortScreen.matches) {
        updateMode();
        return;
      }
      if (!enabled) return;
      if (needsMeasure) {
        needsMeasure = false;
        measure();
      }

      const progress = clamp((window.scrollY - geometry.start) / Math.max(1, geometry.overflow));
      content.style.transform = `translate3d(0, ${-geometry.overflow * progress}px, 0)`;
      const entering = clamp(1 + (window.scrollY - geometry.start) / (window.innerHeight * .85));
      const settled = ease(entering);
      const remaining = 1 - settled;
      browser.style.opacity = String(.55 + .45 * settled);
      browser.style.transform = `
        perspective(1200px)
        translate3d(0, ${96 * remaining}px, 0)
        rotateX(${16 * remaining}deg)
        rotateZ(${-1.2 * remaining}deg)
        scale(${1 - .12 * remaining})`;
    }

    function schedule(measureAgain = false) {
      if (measureAgain) needsMeasure = true;
      if (enabled && !frame) frame = requestAnimationFrame(render);
    }

    function updateMode() {
      enabled = !reducedMotion.matches && !shortScreen.matches;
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
      if (needsMeasure) {
        measure();
        needsMeasure = false;
      }

      const bounds = event.target.getBoundingClientRect();
      const visible = viewport.getBoundingClientRect();
      if (bounds.top >= visible.top && bounds.bottom <= visible.bottom) return;
      let y = 0;
      let element = event.target;
      while (element && element !== content) {
        y += element.offsetTop;
        element = element.offsetParent;
      }
      const offset = Math.max(0, Math.min(geometry.overflow, y - geometry.viewportHeight * .4));
      window.scrollTo({ top: geometry.start + offset, behavior: 'instant' });
      render();
    });
    content.querySelectorAll('img').forEach(image => {
      if (!image.complete) image.addEventListener('load', () => schedule(true), { once: true });
    });
    window.addEventListener('scroll', () => schedule(), { passive: true });
    watchLayout(schedule);
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => schedule(true));
      observer.observe(content);
      observer.observe(document.querySelector('main'));
    }

    reducedMotion.addEventListener('change', updateMode);
    shortScreen.addEventListener('change', updateMode);
    updateMode();
  }

  function setupPreviews() {
    const dialog = document.querySelector('#certificate-dialog');
    if (!dialog || typeof dialog.showModal !== 'function') return;
    const buttons = document.querySelectorAll('.certificate-preview, .project-image-preview');
    const preview = dialog.querySelector('.certificate-dialog-image');
    const closeButton = dialog.querySelector('.certificate-close');
    let restorePage;
    buttons.forEach(button => {
      button.disabled = false;
      button.addEventListener('click', () => {
        if (dialog.open) return;
        const image = button.querySelector('img');
        const title = button.closest('.project-card, .certificate-card').querySelector('h3, h4').textContent;
        preview.src = image.currentSrc || image.src;
        preview.alt = image.alt;
        dialog.querySelector('#certificate-dialog-title').textContent = title;
        restorePage = showDialog(dialog, button);
      });
      button.addEventListener('keydown', activateButton);
    });

    function closePreview() {
      if (dialog.open) dialog.close();
      restorePage?.();
      restorePage = null;
    }
    setupDialogClose(dialog, closeButton, closePreview);
    dialog.addEventListener('close', () => {
      if (!dialog.open) closePreview();
    });
  }

  function showDialog(dialog, opener) {
    const scroll = window.scrollY;
    root.classList.add('dialog-open');
    dialog.showModal();
    dialog.querySelector('.project-close').focus({ preventScroll: true });

    return function restorePage() {
      root.classList.remove('dialog-open');
      window.scrollTo({ top: scroll, behavior: 'instant' });
      opener.focus({ preventScroll: true });
    };
  }

  function setupDialogClose(dialog, button, close) {
    button.addEventListener('click', close);
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      close();
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) close();
    });
  }

  function setupProjectDialog() {
    const gallery = document.querySelector('.projects');
    const dialog = gallery.querySelector('#project-dialog');
    if (typeof dialog.showModal !== 'function') return;
    const panel = dialog.querySelector('.project-dialog-panel');
    const visual = dialog.querySelector('.project-dialog-visual');
    const closeButton = dialog.querySelector('.project-close');
    let restorePage;
    let closeTimer;

    function finishClose() {
      window.clearTimeout(closeTimer);
      panel.removeEventListener('animationend', onAnimationEnd);
      dialog.classList.remove('is-closing');
      dialog.close();
      restorePage();
    }

    function onAnimationEnd(event) {
      if (event.target === panel && event.animationName === 'project-close') finishClose();
    }

    function closeProject() {
      if (!dialog.open || dialog.classList.contains('is-closing')) return;
      if (reducedMotion.matches) {
        finishClose();
        return;
      }
      dialog.classList.add('is-closing');
      if (getComputedStyle(panel).animationName === 'none') {
        finishClose();
        return;
      }

      panel.addEventListener('animationend', onAnimationEnd);
      closeTimer = window.setTimeout(finishClose, CLOSE_TIMEOUT);
    }

    function showProjectImage(card) {
      const preview = card.querySelector('.project-visual').cloneNode(true);
      const imageButton = preview.querySelector('.project-image-preview');
      const imageFrame = document.createElement('div');
      imageFrame.className = imageButton.className;
      imageFrame.classList.remove('project-image-preview');
      imageFrame.append(...imageButton.childNodes);
      imageButton.replaceWith(imageFrame);
      visual.replaceChildren(preview);
    }

    function openProject(card, button) {
      if (dialog.open) return;
      const title = card.querySelector('h3').textContent;
      const number = card.querySelector('.project-topline > span').textContent;
      const description = card.querySelector('.project-meta > p').textContent;
      showProjectImage(card);
      dialog.querySelector('#project-dialog-number').textContent = number;
      dialog.querySelector('#project-dialog-title').textContent = title;
      dialog.querySelector('#project-dialog-description').textContent = description;
      const tags = dialog.querySelector('.project-dialog-tags');
      const features = card.querySelector('.project-feature-tags').cloneNode(true);
      tags.replaceChildren(...features.children);

      const link = dialog.querySelector('.project-github');
      link.href = card.dataset.repository;
      link.setAttribute('aria-label', `View ${title} on GitHub (opens in a new tab)`);
      restorePage = showDialog(dialog, button);
    }

    const template = document.querySelector('#project-button');
    gallery.querySelectorAll('.project-card').forEach(card => {
      const button = template.content.firstElementChild.cloneNode(true);
      button.setAttribute('aria-label', `Explore ${card.querySelector('h3').textContent}`);
      button.addEventListener('click', () => openProject(card, button));
      card.querySelector('.project-meta').append(button);
    });
    gallery.classList.add('gallery-enhanced');
    setupDialogClose(dialog, closeButton, closeProject);
    reducedMotion.addEventListener('change', () => {
      if (reducedMotion.matches && dialog.classList.contains('is-closing')) finishClose();
    });
  }
})();
