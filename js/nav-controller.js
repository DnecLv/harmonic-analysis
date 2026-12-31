/* ==========================================================================
   调和分析简史 · Quiet Folio 目录、阅读设置与数学排版
   ========================================================================== */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var desktop = window.matchMedia('(min-width: 1240px)');
    var STORAGE_KEY = 'quiet-folio-harmonic';
    var VALID_LEADING = { tight: true, regular: true, airy: true };
    var VALID_TONES = { paper: true, warm: true, dusk: true };
    var BASE_BODY_PX = 19;
    var SIZE_MIN = 85;
    var SIZE_MAX = 120;
    var SIZE_STEP = 5;

    var htmlEl = document.documentElement;
    var tocDock = document.getElementById('toc-dock');
    var tocBackdrop = document.getElementById('toc-backdrop');
    var tocButton = document.getElementById('mobile-toc-btn');

    var progressBar = document.getElementById('progress');
    var topbarPctEl = document.getElementById('topbar-pct');
    var railPctEl = document.getElementById('rail-pct');
    var topbarEpochEl = document.getElementById('toc-epoch');
    var railEpochEl = document.getElementById('rail-epoch');

    var settingsBtn = document.getElementById('settings-btn');
    var settingsPanel = document.getElementById('settings');
    var sizeMinusBtn = document.getElementById('size-minus');
    var sizePlusBtn = document.getElementById('size-plus');
    var sizeValueEl = document.getElementById('size-value');
    var leadingBtns = Array.prototype.slice.call(
      document.querySelectorAll('.seg button[data-leading]')
    );
    var toneBtns = Array.prototype.slice.call(
      document.querySelectorAll('.seg button[data-tone]')
    );

    var tocLinks = Array.prototype.slice.call(
      document.querySelectorAll('.rail .toc-link[href^="#"]')
    );
    var sections = Array.prototype.slice.call(
      document.querySelectorAll('.essay > section[data-epoch]')
    );

    var trailFilter = document.getElementById('trail-filter');
    var timeline = document.getElementById('timeline');
    var trailEntries = timeline.querySelectorAll('[data-topics]');
    function filterTrail() {
      var theme = trailFilter.value;
      var count = 0;
      trailEntries.forEach(function (entry) {
        entry.hidden = theme !== 'all' && !entry.dataset.topics.split(' ').includes(theme);
        if (!entry.hidden) count++;
      });
      document.getElementById('trail-count').textContent = '共 ' + count + ' 条';
      timeline.scrollTop = 0;
    }
    trailFilter.addEventListener('change', filterTrail);
    window.addEventListener('pageshow', filterTrail);

    // ----------------------------------------------------------------------
    // 1. Reading Progress & ScrollSpy
    // ----------------------------------------------------------------------
    function updateProgress() {
      var scrollTop =
        window.pageYOffset || htmlEl.scrollTop || document.body.scrollTop || 0;
      var maxScroll = Math.max(0, htmlEl.scrollHeight - window.innerHeight);
      var ratio = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
      var pct = Math.round(ratio * 100);

      if (progressBar) {
        progressBar.style.width = pct + '%';
      }
      if (topbarPctEl) {
        topbarPctEl.textContent = String(pct);
      }
      if (railPctEl) {
        railPctEl.textContent = pct + '%';
      }
    }

    var currentActiveId = null;

    function setActiveSection(sectionEl) {
      if (!sectionEl) return;
      var id = sectionEl.id;
      if (id === currentActiveId) return;
      currentActiveId = id;

      tocLinks.forEach(function (link) {
        var isMatch = link.getAttribute('href') === '#' + id;
        link.classList.toggle('is-active', isMatch);
        if (isMatch) {
          link.setAttribute('aria-current', 'true');
        } else {
          link.removeAttribute('aria-current');
        }
      });

      var epoch = sectionEl.getAttribute('data-epoch');
      if (epoch) {
        if (topbarEpochEl) topbarEpochEl.textContent = epoch;
        var number = sections.indexOf(sectionEl);
        if (railEpochEl) railEpochEl.textContent = number ? '第 ' + number + ' 章' : '开篇';
        if (desktop.matches) revealChapter();
      }
    }

    function computeActiveSection() {
      if (sections.length === 0) return;

      var scrollTop =
        window.pageYOffset || htmlEl.scrollTop || document.body.scrollTop || 0;

      if (scrollTop <= 40) {
        setActiveSection(sections[0]);
        return;
      }

      if (scrollTop + window.innerHeight >= htmlEl.scrollHeight - 24) {
        setActiveSection(sections[sections.length - 1]);
        return;
      }

      var anchorY = Math.min(200, window.innerHeight * 0.3);
      var chosen = sections[0];
      for (var i = 0; i < sections.length; i++) {
        var rect = sections[i].getBoundingClientRect();
        if (rect.top <= anchorY) {
          chosen = sections[i];
        } else {
          break;
        }
      }
      setActiveSection(chosen);
    }

    if ('IntersectionObserver' in window && sections.length > 0) {
      var sectionObserver = new IntersectionObserver(
        function () {
          computeActiveSection();
        },
        {
          rootMargin: '-18% 0px -64% 0px',
          threshold: [0, 0.1]
        }
      );
      sections.forEach(function (sec) {
        sectionObserver.observe(sec);
      });
    }

    var rafPending = false;
    function scheduleScrollSync() {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(function () {
        rafPending = false;
        updateProgress();
        computeActiveSection();
      });
    }

    window.addEventListener('scroll', scheduleScrollSync, { passive: true });
    window.addEventListener('resize', scheduleScrollSync);
    window.addEventListener('load', scheduleScrollSync);

    // ----------------------------------------------------------------------
    // 2. One set of indexes: a collapsible desktop rail or a mobile drawer.
    // ----------------------------------------------------------------------
    var tocClose = document.getElementById('toc-close');
    var tocLabel = tocButton.querySelector('.btn-label');
    var pageParts = document.querySelectorAll('.skip, .topbar, .sheet');
    var groups = tocDock.querySelectorAll('.rail-group');
    var returnTo = tocButton;

    function setDirectory(visible) {
      var drawer = visible && !desktop.matches;
      document.body.classList.toggle('rail-hidden', desktop.matches && !visible);
      htmlEl.classList.toggle('toc-open', drawer);
      pageParts.forEach(function (part) { part.inert = drawer; });
      tocDock.classList.toggle('is-open', drawer);
      tocDock.inert = !visible;
      tocBackdrop.classList.toggle('is-open', drawer);
      tocButton.setAttribute('aria-expanded', String(visible));
      tocLabel.textContent = desktop.matches ? (visible ? '收起目录' : '展开目录') : '目录';
      if (drawer) {
        tocDock.setAttribute('role', 'dialog');
        tocDock.setAttribute('aria-modal', 'true');
      } else {
        tocDock.removeAttribute('role');
        tocDock.removeAttribute('aria-modal');
      }
    }

    function resetDirectory() {
      var moveFocus = document.activeElement === tocClose ||
        (!desktop.matches && tocDock.contains(document.activeElement));
      setDirectory(desktop.matches);
      if (moveFocus) tocButton.focus({ preventScroll: true });
    }
    desktop.addEventListener('change', resetDirectory);
    resetDirectory();

    function revealChapter() {
      var chapters = document.getElementById('chapters');
      if (!chapters.open || chapters.scrollHeight <= chapters.clientHeight) return;
      var active = chapters.querySelector('.is-active');
      if (!active) return;
      var entry = active.getBoundingClientRect();
      var bottom = chapters.getBoundingClientRect().bottom;
      var top = chapters.querySelector('summary').getBoundingClientRect().bottom;
      if (entry.top < top) chapters.scrollTop += entry.top - top;
      else if (entry.bottom > bottom) chapters.scrollTop += entry.bottom - bottom;
    }

    function showDirectory(opener, group) {
      closeSettings();
      returnTo = opener || tocButton;
      setDirectory(true);
      if (group) {
        group.open = true;
        group.querySelector('summary').focus({ preventScroll: true });
      } else {
        revealChapter();
        if (!desktop.matches) tocClose.focus({ preventScroll: true });
      }
    }

    function dismissDrawer() {
      setDirectory(false);
      returnTo.focus({ preventScroll: true });
    }

    tocButton.addEventListener('click', function () {
      if (tocButton.getAttribute('aria-expanded') === 'true') setDirectory(false);
      else showDirectory(tocButton);
    });
    tocBackdrop.addEventListener('click', dismissDrawer);
    tocClose.addEventListener('click', dismissDrawer);

    groups.forEach(function (group) {
      group.addEventListener('toggle', function () {
        if (!group.open) return;
        // Also support browsers without exclusive <details name> groups.
        groups.forEach(function (other) {
          if (other !== group) other.open = false;
        });
        if (group.id === 'chapters') revealChapter();
        // Only the shortest viewports scroll the outer rail.
        if (tocDock.scrollHeight > tocDock.clientHeight) {
          tocDock.scrollTop += group.getBoundingClientRect().top -
            tocDock.getBoundingClientRect().top - tocClose.parentElement.offsetHeight;
        }
      });
    });

    tocDock.addEventListener('keydown', function (evt) {
      if (evt.key === 'Escape' && desktop.matches) {
        var group = evt.target.closest('.rail-group[open]');
        if (group) {
          group.open = false;
          group.querySelector('summary').focus({ preventScroll: true });
        }
      }
      if (evt.key !== 'Tab' || desktop.matches) return;
      // A closed <details> can retain its children's layout rectangles.
      var links = Array.from(tocDock.querySelectorAll(
        'summary, .rail-group[open] a[href], .rail-jumps a[href]'
      )).filter(function (el) { return !el.closest('[hidden]') && el.getClientRects().length; });
      var last = links[links.length - 1];
      if (evt.shiftKey && evt.target === tocClose) {
        evt.preventDefault();
        last.focus();
      } else if (!evt.shiftKey && evt.target === last) {
        evt.preventDefault();
        tocClose.focus();
      }
    });

    function openTarget(hash, opener) {
      var target = document.getElementById(hash.slice(1));
      if (!target) return;
      if (target.matches('.rail-group')) {
        showDirectory(opener, target);
        return;
      }
      if (tocDock.classList.contains('is-open')) setDirectory(false);
      if (target.matches('details')) target.open = true;
      return target;
    }

    // Browsing an index must not change the article's fragment or scroll offset.
    // Direct links to an index still open the right group.
    document.addEventListener('click', function (evt) {
      var link = evt.target.closest('a[href^="#"]');
      if (!link || evt.defaultPrevented || evt.ctrlKey || evt.metaKey || evt.shiftKey || evt.altKey) return;
      if (link.classList.contains('index-shortcut')) evt.preventDefault();
      var target = openTarget(link.hash, link);
      // A long jump can pass dozens of diagrams. Keep the browser's native
      // URL and history handling, but skip the animation for this navigation.
      if (target && Math.abs(target.getBoundingClientRect().top) > 2 * window.innerHeight &&
          !htmlEl.style.scrollBehavior) {
        htmlEl.style.scrollBehavior = 'auto';
        requestAnimationFrame(function () { htmlEl.style.removeProperty('scroll-behavior'); });
      }
      if (target && link.hash === window.location.hash) target.scrollIntoView();
    });
    window.addEventListener('hashchange', function () {
      openTarget(window.location.hash);
    });
    var initialHash = window.location.hash;
    var initialTarget = openTarget(initialHash);
    // A reload can restore the previous offset before KaTeX and the diagrams
    // have their final dimensions. Respect intentional scrolling and history.
    var navigation = window.performance && performance.getEntriesByType
      ? performance.getEntriesByType('navigation')[0] : null;
    if (initialTarget && (!navigation || navigation.type !== 'back_forward')) {
      var alignFragment = true;
      function cancelAlignment() { alignFragment = false; }
      var intentEvents = ['wheel', 'pointerdown', 'touchstart', 'keydown'];
      intentEvents.forEach(function (name) {
        window.addEventListener(name, cancelAlignment, { passive: true });
      });
      window.addEventListener('load', function () {
        var ready = document.fonts ? document.fonts.ready : Promise.resolve();
        ready.then(function () {
          requestAnimationFrame(function () {
            intentEvents.forEach(function (name) {
              window.removeEventListener(name, cancelAlignment);
            });
            if (alignFragment && location.hash === initialHash) {
              initialTarget.scrollIntoView({ block: 'start', behavior: 'instant' });
              scheduleScrollSync();
            }
          });
        });
      }, { once: true });
    }

    // ----------------------------------------------------------------------
    // 3. Reading Settings Popover & LocalStorage Persistence
    // ----------------------------------------------------------------------
    var prefs = {
      sizePct: 100,
      leading: 'regular',
      tone: 'paper'
    };

    function loadPrefs() {
      try {
        var raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.sizePct === 'number' && isFinite(parsed.sizePct)) {
            var snapped = Math.round(parsed.sizePct / SIZE_STEP) * SIZE_STEP;
            prefs.sizePct = Math.min(SIZE_MAX, Math.max(SIZE_MIN, snapped));
          }
          if (parsed.leading && VALID_LEADING[parsed.leading]) {
            prefs.leading = parsed.leading;
          }
          if (parsed.tone && VALID_TONES[parsed.tone]) {
            prefs.tone = parsed.tone;
          }
        }
      } catch (err) {
        // Ignore storage restrictions (e.g., private mode / file://)
      }
    }

    function savePrefs() {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
      } catch (err) {
        // Ignore storage restrictions
      }
    }

    function applySizePct(sizePct) {
      prefs.sizePct = Math.min(SIZE_MAX, Math.max(SIZE_MIN, sizePct));
      var px = ((BASE_BODY_PX * prefs.sizePct) / 100).toFixed(2) + 'px';
      htmlEl.style.setProperty('--body-size', px);
      if (sizeValueEl) {
        sizeValueEl.textContent = prefs.sizePct + '%';
      }
      if (sizeMinusBtn) {
        sizeMinusBtn.disabled = prefs.sizePct <= SIZE_MIN;
      }
      if (sizePlusBtn) {
        sizePlusBtn.disabled = prefs.sizePct >= SIZE_MAX;
      }
    }

    function applyLeading(leading) {
      if (!VALID_LEADING[leading]) return;
      prefs.leading = leading;
      htmlEl.setAttribute('data-leading', leading);
      leadingBtns.forEach(function (btn) {
        var active = btn.getAttribute('data-leading') === leading;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    function applyTone(tone, dispatchEvt) {
      if (!VALID_TONES[tone]) return;
      prefs.tone = tone;
      htmlEl.setAttribute('data-paper', tone);
      toneBtns.forEach(function (btn) {
        var active = btn.getAttribute('data-tone') === tone;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      if (dispatchEvt) {
        window.dispatchEvent(
          new CustomEvent('folio-theme-change', { detail: { tone: tone } })
        );
      }
    }

    function openSettings() {
      if (!settingsPanel) return;
      settingsPanel.hidden = false;
      if (settingsBtn) {
        settingsBtn.setAttribute('aria-expanded', 'true');
      }
    }

    function closeSettings() {
      if (!settingsPanel || settingsPanel.hidden) return;
      settingsPanel.hidden = true;
      if (settingsBtn) {
        settingsBtn.setAttribute('aria-expanded', 'false');
      }
    }

    if (settingsBtn && settingsPanel) {
      settingsBtn.addEventListener('click', function (evt) {
        evt.stopPropagation();
        if (settingsPanel.hidden) {
          openSettings();
        } else {
          closeSettings();
        }
      });

      settingsPanel.addEventListener('click', function (evt) {
        evt.stopPropagation();
      });

      document.addEventListener('click', function (evt) {
        if (
          !settingsPanel.hidden &&
          !settingsPanel.contains(evt.target) &&
          evt.target !== settingsBtn &&
          !settingsBtn.contains(evt.target)
        ) {
          closeSettings();
        }
      });
    }

    document.addEventListener('keydown', function (evt) {
      if (evt.key !== 'Escape') return;
      if (settingsPanel && !settingsPanel.hidden) {
        closeSettings();
        if (settingsBtn) settingsBtn.focus();
      }
      if (tocDock && tocDock.classList.contains('is-open')) {
        dismissDrawer();
      }
    });

    if (sizeMinusBtn) {
      sizeMinusBtn.addEventListener('click', function () {
        applySizePct(prefs.sizePct - SIZE_STEP);
        savePrefs();
      });
    }

    if (sizePlusBtn) {
      sizePlusBtn.addEventListener('click', function () {
        applySizePct(prefs.sizePct + SIZE_STEP);
        savePrefs();
      });
    }

    leadingBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var val = btn.getAttribute('data-leading');
        applyLeading(val);
        savePrefs();
      });
    });

    toneBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var val = btn.getAttribute('data-tone');
        applyTone(val, true);
        savePrefs();
      });
    });

    loadPrefs();
    applySizePct(prefs.sizePct);
    applyLeading(prefs.leading);
    applyTone(prefs.tone, true);

    // The demo scripts also update these states when the controls change.
    document.querySelectorAll('.plate-btn-group button').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.classList.contains('is-active')));
    });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.querySelectorAll('.plate-action-btn.is-playing').forEach(function (button) {
        button.click();
      });
    }

    // Render offline KaTeX math expressions across document before computing layout metrics
    if (typeof window.renderMathInElement === 'function') {
      window.renderMathInElement(document.body, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\(', right: '\\)', display: false }
        ],
        throwOnError: false,
        strict: 'ignore',
        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'canvas', 'svg']
      });
    }

    // KaTeX renders both accessible MathML and visual HTML. Export each formula
    // once, without changing the live selection or the screen reader's markup.
    var essay = document.getElementById('essay');
    document.addEventListener('copy', function (event) {
      var selection = window.getSelection();
      if (event.defaultPrevented || !event.clipboardData || !selection ||
          selection.isCollapsed || selection.rangeCount !== 1 ||
          (event.target.closest && event.target.closest('textarea, input, [contenteditable]'))) return;

      var range = selection.getRangeAt(0).cloneRange();
      if (!essay.contains(range.commonAncestorContainer)) return;
      function formula(node) {
        var element = node.nodeType === 1 ? node : node.parentElement;
        return element && element.closest('.katex-display, .katex');
      }
      // A drag starting on a numerator or superscript should copy a whole formula.
      var first = formula(range.startContainer);
      var last = formula(range.endContainer);
      if (first) range.setStartBefore(first);
      if (last) range.setEndAfter(last);

      var copy = document.createElement('div');
      copy.appendChild(range.cloneContents());
      if (!copy.querySelector('.katex-mathml')) return;
      copy.querySelectorAll('[hidden], details:not([open]) > :not(summary)').forEach(function (el) {
        el.remove();
      });
      var equations = [];
      copy.querySelectorAll('.katex').forEach(function (el) {
        var math = el.querySelector('math');
        var source = math && math.querySelector('annotation[encoding="application/x-tex"]');
        if (!source) return;
        equations.push({ math: math, tex: source.textContent.trim(), block: math.getAttribute('display') === 'block' });
        source.remove();
        el.replaceWith(math);
      });
      if (!equations.length) return;

      event.clipboardData.setData('text/html', copy.innerHTML);
      equations.forEach(function (eq) {
        eq.math.replaceWith(eq.block ? '$$' + eq.tex + '$$' : '\\(' + eq.tex + '\\)');
      });
      copy.querySelectorAll('br, p, li, h2, h3, tr, summary, .folio-year, .katex-display').forEach(function (el) {
        el.after('\n');
      });
      var text = copy.textContent.replace(/\n[ \t]*\n(?:[ \t]*\n)*/g, '\n\n').trim();
      // Avoid pasting source indentation as a Markdown code block.
      if (!copy.querySelector('pre')) text = text.replace(/[ \t]*\n[ \t]*/g, '\n');
      event.clipboardData.setData('text/plain', text);
      event.preventDefault();
    });

    document.addEventListener('toggle', scheduleScrollSync, true);
    if ('ResizeObserver' in window) {
      new ResizeObserver(scheduleScrollSync).observe(document.getElementById('essay'));
    }

    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleScrollSync);

    // Initial sync on DOMContentLoaded
    updateProgress();
    computeActiveSection();
  });
})();
