/* ============ Jiří Kratochvíl – podstránky (web, marketing, fotografie) ============
   Lehká obdoba script.js: žádné pinování, hero scéna ani částice — jen to, co
   podstránka opravdu potřebuje (navbar, mobilní menu, tlačítko nahoru, kurzor,
   odkrývání obsahu při scrollu). script.js zůstává jen pro index.html. */
(function () {
  "use strict";

  /* Detekce slabého HW (≤ 4 logická jádra) je od 2026-12-14 VYPNUTÁ: všichni dostávají plnou verzi
     (Lenis, vlákna u tlačítek, logo z teček, blur v tweenech, 140 částic, sklo navbaru). Zpět zapneš
     změnou na true — řídí to třída html.weak-hw, weakHardware (script.js) i vlákna/Lenis/blur (page.js). */
  var WEAK_HW_DETECT = false;
  var fewCores = WEAK_HW_DETECT && !!(navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

  /* [debug] v patičce: vývojářský režim (debug.min.js) se stáhne až po kliknutí,
     nebo hned po načtení, když je v URL ?debug / v sessionStorage zůstal zapnutý.
     Zrcadleno v script.js a page.js. Spouští se před GSAP, ať nezávisí na animacích. */
  (function () {
    var btn = document.getElementById("debugToggle"), busy = false;
    if (!btn) return;
    function load() {
      if (busy) return;
      busy = true;
      window.__wdOn = true;
      btn.setAttribute("aria-pressed", "true");
      btn.textContent = "[debug \u2026]";
      var s = document.createElement("script");
      s.src = "/debug.min.js";
      s.async = true;
      s.onerror = function () {
        busy = false;
        window.__wdOn = false;
        btn.setAttribute("aria-pressed", "false");
        btn.textContent = "[debug]";
      };
      document.body.appendChild(s);
    }
    btn.addEventListener("click", load, { once: true });
    var auto = /[?&]debug\b/.test(location.search);
    try { auto = auto || sessionStorage.getItem("webdebug") === "1"; } catch (e) { /* bez ukládání */ }
    if (auto) window.addEventListener("load", function () { setTimeout(load, 300); });
  })();

  /* Pozvánka k debugu v textu stránky (web.html, sekce Technologie): druhý vchod k témuž režimu.
     Jen kliká na [debug] v patičce a opisuje jeho stav; loader a debug.js o všem rozhodují samy. */
  (function () {
    var btn = document.querySelector("[data-debug-invite]"), main = document.getElementById("debugToggle");
    if (!btn || !main) return;
    var note = btn.parentNode.parentNode.querySelector(".debug-invite__note");
    var touch = window.matchMedia("(hover: none)").matches;
    function sync() {
      var on = main.getAttribute("aria-pressed") === "true";
      var loading = main.textContent.indexOf("\u2026") !== -1;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.textContent = loading ? "[debug \u2026]" : on ? "[vypni debug]" : "[zapni debug]";
      if (note) note.textContent = !on || loading ? "" : touch ? "// klepni na cokoli na stránce" : "// najeď myší na cokoli, Esc vypne";
    }
    btn.addEventListener("click", function () { main.click(); });
    new MutationObserver(sync).observe(main, { attributes: true, attributeFilter: ["aria-pressed"], childList: true });
    sync();
  })();

  /* Galerie (foceni.html): pořadí fotek v HTML je sloupec po sloupci pro 3 sloupce (desktop, .col-start).
     Pod 768 px jsou sloupce dva a mají jiné rozložení (.col-start-m) → fotky se přeskládají podle data-m
     (1…n). Bez JS zůstává desktopové pořadí. Běží před GSAP kontrolou, ať to nezávisí na animacích. */
  (function () {
    var g = document.querySelector(".photo-gallery");
    if (!g) return;
    var figs = Array.prototype.slice.call(g.querySelectorAll("figure"));
    if (!figs.length || !figs.every(function (f) { return f.hasAttribute("data-m"); })) return;
    var mobileOrder = figs.slice().sort(function (a, b) { return a.getAttribute("data-m") - b.getAttribute("data-m"); });
    var mq = window.matchMedia("(max-width: 767.98px)");
    var place = function () {
      (mq.matches ? mobileOrder : figs).forEach(function (f) { g.appendChild(f); });
    };
    if (mq.matches) place();
    var onChange = function () {
      place();
      if (typeof ScrollTrigger !== "undefined") ScrollTrigger.refresh();
    };
    if (mq.addEventListener) mq.addEventListener("change", onChange); else if (mq.addListener) mq.addListener(onChange);
  })();

  /* Bez GSAP (výpadek načtení) nesmí zůstat obsah schovaný přes .js .reveal. */
  if (typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") {
    document.documentElement.classList.remove("js");
    return;
  }

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var isMobile = window.matchMedia("(max-width: 991px)").matches;

  gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);
  ScrollTrigger.config({ ignoreMobileResize: true });

  /* podtržení klíčových slov (.hl) se rozjíždí jen s povoleným pohybem, jinak je hned vidět */
  if (!reduceMotion) document.documentElement.classList.add("hl-anim");

  /* ---------------- Plynulý scroll (Lenis) – jen desktop s myší ----------------
     Vyhlazuje kolečko myši, scroll zůstává nativní (sticky, ScrollTrigger i kotvy fungují dál).
     Skript Lenis se stahuje dynamicky až po `load`. Vypnuto na dotyku/mobilu (iOS Safari tam nativní scroll nechceme měnit), při reduced-motion
     a na slabém hardware. Stejný blok je zrcadlený v script.js (homepage, kvůli skoku obsahu na konci pinu). */
  var lenis = null;
  var lenisEase = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }; /* power2.inOut */
  var startLenis = function () {
    lenis = new Lenis({ autoRaf: false, lerp: 0.1, smoothWheel: true, syncTouch: false, anchors: false });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    /* zámky scrollu (modal, mobilní menu) jsou třídy na <html> – Lenis se při nich zastaví */
    new MutationObserver(function () {
      var c = document.documentElement.classList;
      if (c.contains("modal-open") || c.contains("nav-open")) lenis.stop(); else lenis.start();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  };
  /* Skript se stahuje až po načtení stránky a jen když se použije (mobil, reduced-motion a slabý HW ho nestahují –
     bez toho stál ~150 ms LCP na mobilním Lighthouse, aniž by tam běžel). */
  if (!reduceMotion && !isMobile &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      !fewCores) {
    var ls = document.createElement("script");
    ls.src = "/assets/vendor/lenis/lenis-1.3.20.min.js";
    ls.onload = function () { startLenis(); };
    var loadLenis = function () { document.head.appendChild(ls); };
    if (document.readyState === "complete") loadLenis(); else window.addEventListener("load", loadLenis);
  }
  /* skok na pozici: přes Lenis (když běží), jinak GSAP ScrollTo */
  var scrollToPos = function (target, dur, offsetY, done) {
    if (lenis) {
      lenis.scrollTo(target, { offset: -(offsetY || 0), duration: dur, easing: lenisEase, onComplete: done });
    } else {
      gsap.to(window, { duration: dur, scrollTo: offsetY ? { y: target, offsetY: offsetY } : { y: target }, ease: "power2.inOut", onComplete: done });
    }
  };

  /* ---------------- Navbar blur on scroll ---------------- */
  var navbar = document.getElementById("mainNav");
  if (navbar) {
    ScrollTrigger.create({
      start: 40,
      end: 99999,
      onUpdate: function (self) {
        navbar.classList.toggle("scrolled", self.scroll() > 40);
      }
    });
  }

  /* ---------------- Mobilní menu: celoobrazovková vrstva ----------------
     Na <992 px je #navMenu fixní vrstva přes celou obrazovku (CSS). Při prvním otevření se text odkazů
     rozdělí na písmena (+ číslo 01–05), která se při otevření slétnou jako h1 v hero. Reduced motion:
     bez animace, jen zobrazení. Zámek scrollu přes html.nav-open, lišta dostane .nav-open (jinak by její
     backdrop-filter rozbil position:fixed vrstvy), zbytek stránky je inert, Tab drží focus ve vrstvě,
     ESC zavírá a focus se vrací na tlačítko. */
  var navMenuEl = document.getElementById("navMenu");
  var navToggler = document.querySelector(".navbar-toggler");
  var navOpen = false, navBuilt = false, navChars = [], navNums = [], navLinkEls = [], navFootEls = [], navFootLinks = [];
  var navMq = window.matchMedia("(max-width: 991.98px)");
  function buildNavText() {
    if (navBuilt || !navMenuEl) return;
    navBuilt = true;
    navLinkEls = Array.prototype.slice.call(navMenuEl.querySelectorAll(".nav-link"));
    navLinkEls.forEach(function (a, i) {
      var label = a.textContent.replace(/\s+/g, " ").trim();
      a.setAttribute("aria-label", label);
      a.textContent = "";
      var num = document.createElement("span");
      num.className = "nl-num"; num.setAttribute("aria-hidden", "true");
      num.textContent = ("0" + (i + 1)).slice(-2);
      var txt = document.createElement("span");
      txt.className = "nl-txt"; txt.setAttribute("aria-hidden", "true");
      var words = label.split(" ");
      words.forEach(function (word, wi) {
        var w = document.createElement("span");
        w.className = "nl-word";
        word.split("").forEach(function (ch) {
          var c = document.createElement("span");
          c.className = "nl-char"; c.textContent = ch;
          w.appendChild(c); navChars.push(c);
        });
        txt.appendChild(w);
        if (wi < words.length - 1) txt.appendChild(document.createTextNode(" "));
      });
      a.appendChild(num); a.appendChild(txt);
      navNums.push(num);
    });
    /* patička vrstvy: telefon + e-mail jako přímé akce a ikony Instagramu a LinkedInu (na desktopu skrytá CSS) */
    var foot = document.createElement("div");
    foot.className = "nav-foot";
    foot.innerHTML =
      '<span class="nav-foot-item nav-foot-rule" aria-hidden="true"></span>' +
      '<div class="nav-foot-lines">' +
        '<a class="nav-foot-item nav-foot-line" href="tel:+420728544881"><small>Telefon</small><span>+420 728 544 881</span></a>' +
        '<a class="nav-foot-item nav-foot-line" href="mailto:info@jirikratochvil.eu"><small>E-mail</small><span>info@jirikratochvil.eu</span></a>' +
      '</div>' +
      '<div class="nav-foot-item nav-foot-socials">' +
        '<a class="social-ico" href="https://www.linkedin.com/in/ji%C5%99%C3%AD-kratochv%C3%ADl-a61a87208" target="_blank" rel="noopener" aria-label="LinkedIn"><svg class="bi" aria-hidden="true"><use href="#bi-linkedin"/></svg></a>' +
        '<a class="social-ico" href="https://www.instagram.com/ochmi" target="_blank" rel="noopener" aria-label="Instagram"><svg class="bi" aria-hidden="true"><use href="#bi-instagram"/></svg></a>' +
        '<a class="social-ico" href="https://www.facebook.com/kratochvil1993" target="_blank" rel="noopener" aria-label="Facebook"><svg class="bi" aria-hidden="true"><use href="#bi-facebook"/></svg></a>' +
      '</div>';
    navMenuEl.appendChild(foot);
    navFootEls = Array.prototype.slice.call(foot.querySelectorAll(".nav-foot-item"));
    navFootLinks = Array.prototype.slice.call(foot.querySelectorAll("a"));
  }
  /* střed a poloměr kruhu, který se rozlévá z tlačítka menu přes celou obrazovku */
  function navCircle() {
    var r = navToggler ? navToggler.getBoundingClientRect() : null;
    var w = document.documentElement.clientWidth, h = window.innerHeight;
    var cx = r ? r.left + r.width / 2 : w - 40, cy = r ? r.top + r.height / 2 : 40;
    return { cx: cx, cy: cy, R: Math.ceil(Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy))) + 40 };
  }
  function navCircleCss(g, rad) { return "circle(" + rad + "px at " + g.cx + "px " + g.cy + "px)"; }
  function navInert(on) {
    document.querySelectorAll("main, footer, body > section").forEach(function (el) {
      if (on) el.setAttribute("inert", ""); else el.removeAttribute("inert");
    });
  }
  /* uvolní stav "menu otevřené" mimo samotnou vrstvu: odemkne scroll, sundá inert, vrátí lištu */
  function navRelease() {
    if (navbar) navbar.classList.remove("nav-open", "nav-closing");
    document.documentElement.classList.remove("nav-open");
    navInert(false);
  }
  function setNav(open, instant, releaseNow) {
    if (!navMenuEl || open === navOpen) return;
    navOpen = open;
    if (navToggler) {
      navToggler.setAttribute("aria-expanded", open ? "true" : "false");
      navToggler.setAttribute("aria-label", open ? "Zavřít menu" : "Otevřít menu");
      navToggler.classList.toggle("collapsed", !open);
    }
    gsap.killTweensOf([navMenuEl].concat(navChars, navNums, navFootEls));
    var animate = !reduceMotion && !instant;
    /* Při animovaném zavírání zůstává nav-open na liště i na html (zámek scrollu, inert, lišta) až do konce
       kruhu. Odemknutí scrollu a změny lišty uprostřed animace spouštěly v Safari přepočet stránky pod ní
       a zavírání se kolem tří čtvrtin zaseklo. */
    if (open || !animate || releaseNow) {
      if (navbar) {
        navbar.classList.toggle("nav-open", open);
        navbar.classList.remove("nav-closing");   /* případné dozívání předchozího zavření */
      }
      document.documentElement.classList.toggle("nav-open", open);
      navInert(open);
    } else if (navbar) {
      navbar.classList.add("nav-closing");
    }
    if (open) {
      buildNavText();
      navMenuEl.classList.add("show", "nav-layer");
      if (animate) {
        var g = navCircle();
        gsap.fromTo(navMenuEl, { clipPath: navCircleCss(g, 0) }, {
          clipPath: navCircleCss(g, g.R), duration: 0.7, ease: "power3.inOut", overwrite: true,
          onComplete: function () { gsap.set(navMenuEl, { clearProps: "clipPath" }); }
        });
        gsap.fromTo(navChars, {
          x: function () { return gsap.utils.random(-70, 70); },
          y: function () { return gsap.utils.random(-60, 60); },
          rotation: function () { return gsap.utils.random(-45, 45); },
          scale: 0.5, opacity: 0
        }, { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, duration: 0.5, ease: "power3.out",
             stagger: { amount: 0.25, from: "random" }, delay: 0.14, overwrite: true });
        gsap.fromTo(navNums, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35, stagger: 0.05, delay: 0.25, ease: "power2.out", overwrite: true });
        gsap.fromTo(navFootEls, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.07, delay: 0.4, ease: "power2.out", overwrite: true });
      } else {
        gsap.set([navMenuEl].concat(navChars, navNums, navFootEls), { clearProps: "all" });
      }
      if (navLinkEls[0]) navLinkEls[0].focus({ preventScroll: true });
    } else {
      var inMenu = navMenuEl.contains(document.activeElement);
      if (animate) {
        /* odscrollovaná lišta má blur (= containing block pro fixed vrstvu); do konce odeznění ho držíme vypnutý,
           jinak by se mizející menu v půlce fade-outu smrsklo na výšku lišty */
        /* zavírání záměrně jen rozplynutím (opacity jede na GPU); kruh (clip-path) se v Safari při zavírání sekal */
        gsap.fromTo(navMenuEl, { opacity: 1 }, {
          opacity: 0, duration: 0.25, ease: "power1.out", overwrite: true,
          onComplete: function () {
            navMenuEl.classList.remove("show", "nav-layer"); gsap.set(navMenuEl, { clearProps: "opacity,clipPath" });
            navRelease();
          }
        });
      } else {
        navMenuEl.classList.remove("show", "nav-layer");
        gsap.set([navMenuEl].concat(navChars, navNums, navFootEls), { clearProps: "all" });
      }
      if (inMenu && navToggler) navToggler.focus({ preventScroll: true });
    }
  }
  if (navToggler) navToggler.addEventListener("click", function () { setNav(!navOpen); });
  document.addEventListener("keydown", function (e) {
    if (!navOpen) return;
    if (e.key === "Escape") { setNav(false); return; }
    if (e.key !== "Tab") return;
    var brand = document.querySelector(".navbar-custom .brand");
    var ring = [brand, navToggler].concat(navLinkEls, navFootLinks).filter(Boolean);
    var i = ring.indexOf(document.activeElement);
    if (e.shiftKey && (i <= 0)) { e.preventDefault(); ring[ring.length - 1].focus(); }
    else if (!e.shiftKey && (i === ring.length - 1)) { e.preventDefault(); ring[0].focus(); }
  });
  /* po zvětšení okna na desktop (otočení tabletu) vrstvu hned zavřít, jinak by zůstal zámek scrollu */
  var navMqChange = function (e) { if (!e.matches && navOpen) setNav(false, true); };
  if (navMq.addEventListener) navMq.addEventListener("change", navMqChange); else navMq.addListener(navMqChange);

  /* Kroužek postupu kolem tlačítka menu (mobil): --scroll-progress se píše jen na tlačítko, ne na :root
     (custom property na :root by přepočítávala styly celého dokumentu při každém scrollu). */
  if (navToggler) {
    var ringTick = false;
    var ringUpdate = function () {
      ringTick = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      navToggler.style.setProperty("--scroll-progress", max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)).toFixed(4) : "0");
    };
    window.addEventListener("scroll", function () { if (!ringTick) { ringTick = true; requestAnimationFrame(ringUpdate); } }, { passive: true });
    window.addEventListener("resize", ringUpdate);
    ringUpdate();
  }

  /* ---------------- Desktopové menu: kluzká bublina + rolování textu ----------------
     Na ≥992 px je menu skleněná kapsle (CSS). Bublina .nav-pill jezdí za položkou pod kurzorem/fokusem a
     v klidu odpočívá za aktivní položkou (viditelná jen u odscrollované lišty). Text každé položky je
     zabalený do .nl-roll, hover ho vyroluje nahoru a zespodu přijede kopie z data-t. Pod 992 px jsou obě
     věci vypnuté CSS; mobilní menu si text při prvním otevření stejně přestaví samo. Blok je zrcadlený
     v script.js a page.js. */
  (function () {
    var wrap = document.querySelector("#navMenu > .d-flex");
    var links = wrap ? Array.prototype.slice.call(wrap.querySelectorAll(".nav-link")) : [];
    if (!links.length) return;
    links.forEach(function (a) {
      var label = a.textContent.replace(/\s+/g, " ").trim();
      a.setAttribute("aria-label", label);
      var roll = document.createElement("span");
      roll.className = "nl-roll"; roll.setAttribute("aria-hidden", "true");
      var inner = document.createElement("span");
      inner.className = "nl-roll-in"; inner.setAttribute("data-t", label); inner.textContent = label;
      roll.appendChild(inner);
      a.textContent = ""; a.appendChild(roll);
    });
    var pill = document.createElement("span");
    pill.className = "nav-pill"; pill.setAttribute("aria-hidden", "true");
    wrap.insertBefore(pill, wrap.firstChild);
    var placed = false;
    function place(a) {
      if (!placed) {   /* první umístění bez jízdy z nuly */
        pill.classList.add("no-anim");
        pill.style.width = a.offsetWidth + "px";
        pill.style.transform = "translateX(" + a.offsetLeft + "px)";
        void pill.offsetWidth;
        pill.classList.remove("no-anim");
        placed = true;
      } else {
        pill.style.width = a.offsetWidth + "px";
        pill.style.transform = "translateX(" + a.offsetLeft + "px)";
      }
    }
    function rest() {
      var act = wrap.querySelector(".nav-link.active");
      pill.classList.remove("on");
      if (act) { place(act); pill.classList.add("rest"); } else pill.classList.remove("rest");
    }
    function hover(a) { place(a); pill.classList.add("on"); }
    links.forEach(function (a) {
      a.addEventListener("mouseenter", function () { hover(a); });
      a.addEventListener("focus", function () { hover(a); });
    });
    wrap.addEventListener("mouseleave", rest);
    wrap.addEventListener("focusout", function (e) { if (!wrap.contains(e.relatedTarget)) rest(); });
    rest();
    window.addEventListener("resize", function () { placed = false; rest(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { placed = false; rest(); });
  })();

  /* ---------------- Go to top button (s prstencem postupu) ---------------- */
  var toTopBtn = document.getElementById("toTop");
  if (toTopBtn) {
    ScrollTrigger.create({
      start: 200,
      end: 99999,
      onUpdate: function (self) {
        toTopBtn.classList.toggle("visible", self.scroll() > 200);
      }
    });
    var ringBar = toTopBtn.querySelector(".ring-bar");
    if (ringBar) {
      var ringLen = 2 * Math.PI * ringBar.r.baseVal.value;
      ringBar.style.strokeDasharray = ringLen;
      var setRing = function (self) {
        ringBar.style.strokeDashoffset = ringLen * (1 - self.progress);
      };
      setRing({ progress: 0 });
      ScrollTrigger.create({ start: 0, end: "max", onUpdate: setRing, onRefresh: setRing });
    }
    /* nad patičkou se tlačítko zastaví: přesune se do obalu .tt-dock těsně před patičkou, který CSS drží přichycený dole
       (position:sticky), takže ho posouvá sám prohlížeč. Dopočet polohy v JS chodil na mobilu o snímek pozdě a tlačítko
       nad patičkou poskakovalo. */
    var ttFoot = document.querySelector("footer");
    if (ttFoot) {
      var ttDock = document.createElement("div");
      ttDock.className = "tt-dock";
      ttFoot.parentNode.insertBefore(ttDock, ttFoot);
      ttDock.appendChild(toTopBtn);
    }
    document.querySelectorAll(".footer-top").forEach(function (b) {
      b.addEventListener("click", function () { toTopBtn.click(); });
    });
    toTopBtn.addEventListener("click", function () {
      scrollToPos(0, reduceMotion ? 0.01 : 0.8);
    });
  }

  /* ---------------- Odkazy na kotvy v rámci stránky ---------------- */
  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener("click", function (e) {
      var id = link.getAttribute("href");
      if (!id || id === "#") return;
      var target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      if (navOpen) setNav(false, false, true);
      scrollToPos(target, reduceMotion ? 0.01 : 0.6, 80, function () { history.pushState(null, "", id); });
    });
  });

  /* ---------------- Vlákna u tlačítka ([data-tendrils]: FAQ závěr, 404, portfolio, Odeslat, zapni debug, životopis na O mně; zrcadlo ve script.js) ----------------
     Když se myš přiblíží, z tlačítka se k ní natáhnou tenká vlákna a po odjetí pružně cvaknou zpět.
     Plátno je jen v okolí tlačítka, leží pod ním a mimo animaci je schované (rAF neběží).
     Jen myš; vypnuto při omezeném pohybu a na slabém HW. */
  (function () {
    var weak = fewCores;
    if (reduceMotion || weak || !window.matchMedia("(hover:hover) and (pointer:fine)").matches) return;
    var COUNT = 6, REACH = 100, WIDTH = 1.5, WAVE = 11;
    var PAD = Math.ceil(REACH * 1.35 + 40);

    Array.prototype.forEach.call(document.querySelectorAll("[data-tendrils]"), function (btn) {
      var wrap = document.createElement("span");
      var cv = document.createElement("canvas");
      var ctx = cv.getContext("2d");
      if (!ctx) return;
      wrap.className = "tendrils";
      /* "outline" = textové tlačítko bez výplně: vlákna končí na obrysu, ten se ukáže jen po dobu natažení */
      var outline = btn.getAttribute("data-tendrils") === "outline";
      cv.setAttribute("aria-hidden", "true");
      wrap.style.margin = window.getComputedStyle(btn).margin;   /* odsazení přebírá obal */
      btn.parentNode.insertBefore(wrap, btn);
      wrap.appendChild(cv);
      wrap.appendChild(btn);
      btn.style.margin = "0";

      var mouse = null, engaged = false, raf = 0, last = 0, root = 0, W = 0, H = 0;
      var box = btn.closest(".contact-modal__panel");   /* tlačítko v modalu */
      var pad = { l: PAD, t: PAD, r: PAD, b: PAD };
      var strands = [];
      for (var i = 0; i < COUNT; i++) {
        strands.push({
          k: 110 + Math.random() * 90,   /* tuhost pružiny */
          c: 12 + Math.random() * 5,     /* tlumení */
          ph: Math.random() * 6.28,
          f: 4 + Math.random() * 3,
          w: 0.65 + Math.random() * 0.35,
          e: 0, x: 0, y: 0, vx: 0, vy: 0, live: false
        });
      }

      function resize() {
        W = btn.offsetWidth; H = btn.offsetHeight;
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (box) {   /* plátno nesmí přesáhnout panel modalu, jinak by v něm přibyl posuvník */
          var b = btn.getBoundingClientRect(), o = box.getBoundingClientRect();
          var room = function (n) { return Math.max(0, Math.min(PAD, Math.floor(n) - 2)); };
          pad = { l: room(b.left - o.left), t: room(b.top - o.top), r: room(o.right - b.right), b: room(o.bottom - b.bottom) };
        }
        cv.style.left = -pad.l + "px";
        cv.style.top = -pad.t + "px";
        cv.style.width = W + pad.l + pad.r + "px";
        cv.style.height = H + pad.t + pad.b + "px";
        cv.width = Math.round((W + pad.l + pad.r) * dpr);
        cv.height = Math.round((H + pad.t + pad.b) * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, pad.l * dpr, pad.t * dpr);
      }
      function local() {
        var r = btn.getBoundingClientRect();
        return { x: mouse.x - r.left, y: mouse.y - r.top };
      }
      /* Obrys tlačítka = kapsle (úsečka s poloměrem r). */
      function distanceTo(p) {
        var r = btn.offsetHeight / 2, cx = Math.max(r, Math.min(btn.offsetWidth - r, p.x));
        return Math.hypot(p.x - cx, p.y - r) - r;
      }
      /* Délka po obvodu -> bod a vnější normála; 0 = levý konec horní hrany, po směru hodin. */
      function at(s) {
        var r = H / 2, line = W - H, arc = Math.PI * r, P = 2 * (line + arc), a;
        s = ((s % P) + P) % P;
        if (s < line) return { x: r + s, y: 0, nx: 0, ny: -1 };
        s -= line;
        if (s < arc) { a = -Math.PI / 2 + s / r; return { x: W - r + Math.cos(a) * r, y: r + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) }; }
        s -= arc;
        if (s < line) return { x: W - r - s, y: H, nx: 0, ny: 1 };
        s -= line;
        a = Math.PI / 2 + s / r;
        return { x: r + Math.cos(a) * r, y: r + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
      }
      /* Délka po obvodu bodu nejbližšího kurzoru. */
      function nearest(p) {
        var r = H / 2, line = W - H, arc = Math.PI * r, a;
        if (p.x > W - r) { a = Math.atan2(p.y - r, p.x - (W - r)); return line + (a + Math.PI / 2) * r; }
        if (p.x < r) { a = Math.atan2(p.y - r, p.x - r); if (a < 0) a += 2 * Math.PI; return 2 * line + arc + (a - Math.PI / 2) * r; }
        return p.y < r ? p.x - r : line + arc + (W - r - p.x);
      }

      function draw(s, a, t, i) {
        var dx = s.x - a.x, dy = s.y - a.y, len = Math.hypot(dx, dy);
        if (len < 2) return;
        var px = -dy / len, py = dx / len, side = i % 2 ? 1 : -1;
        var w1 = Math.sin(t * s.f + s.ph) * WAVE * s.e + side * len * 0.12;
        var w2 = Math.cos(t * s.f * 0.8 + s.ph) * WAVE * s.e - side * len * 0.06;
        var x1 = a.x + a.nx * len * 0.45 + px * w1, y1 = a.y + a.ny * len * 0.45 + py * w1;
        var x2 = a.x + dx * 0.7 + px * w2, y2 = a.y + dy * 0.7 + py * w2;
        /* Kořen vede až do osy tlačítka: mezi kolečkem a popiskem je pod obrysem prázdný klín,
           vlákno začínající na obrysu by v něm viselo ve vzduchu. */
        var depth = outline ? 0.5 : H / 2 * Math.min(1, len / 16), base = (WIDTH * s.w + 0.6) / 2;
        var rx = a.x - a.nx * depth, ry = a.y - a.ny * depth;
        var L = [[rx - a.ny * base, ry + a.nx * base]], R = [[rx + a.ny * base, ry - a.nx * base]], N = 24, n;
        for (n = 0; n <= N; n++) {
          var u = n / N, m = 1 - u;
          var x = m * m * m * a.x + 3 * m * m * u * x1 + 3 * m * u * u * x2 + u * u * u * s.x;
          var y = m * m * m * a.y + 3 * m * m * u * y1 + 3 * m * u * u * y2 + u * u * u * s.y;
          var tx = 3 * m * m * (x1 - a.x) + 6 * m * u * (x2 - x1) + 3 * u * u * (s.x - x2);
          var ty = 3 * m * m * (y1 - a.y) + 6 * m * u * (y2 - y1) + 3 * u * u * (s.y - y2);
          var tl = Math.hypot(tx, ty) || 1;
          var half = (WIDTH * s.w * Math.pow(m, 1.5) + 0.6) / 2;
          L.push([x - ty / tl * half, y + tx / tl * half]);
          R.push([x + ty / tl * half, y - tx / tl * half]);
        }
        var g = ctx.createLinearGradient(a.x, a.y, s.x, s.y);
        g.addColorStop(0, "rgba(0,238,255,.95)");
        g.addColorStop(1, "rgba(0,238,255,.55)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(L[0][0], L[0][1]);
        for (n = 1; n < L.length; n++) ctx.lineTo(L[n][0], L[n][1]);
        for (n = R.length - 1; n >= 0; n--) ctx.lineTo(R[n][0], R[n][1]);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.4 * s.w, 0, 2 * Math.PI);
        ctx.fill();
      }

      /* tlačítko je v klidu: neposouvá ho animace (plátno drží obal, ten se nehýbe) a je plně vidět */
      function atRest() {
        var b = btn.getBoundingClientRect(), w = wrap.getBoundingClientRect();
        return Math.abs(b.left - w.left) < 1.5 && Math.abs(b.top - w.top) < 1.5 && window.getComputedStyle(btn).opacity > 0.99;
      }

      function stop() {
        raf = 0; engaged = false; cv.style.display = "none"; wrap.classList.remove("is-reaching");
        strands.forEach(function (s) { s.live = false; });
      }

      function frame(now) {
        if (!btn.offsetWidth || !atRest()) { stop(); return; }   /* formulář odeslán, modal zavřený nebo tlačítko odjíždí */
        var dt = Math.max(0, Math.min((now - last) / 1000, 0.032)), t = now / 1000;
        last = now;
        var p = mouse && local();
        var d = p ? distanceTo(p) : Infinity;
        var was = engaged;
        engaged = d > 2 && d < REACH * (was ? 1.3 : 1);   /* chytí se na hraně dosahu, pustí až o kus dál */

        var P = 2 * (W - H) + Math.PI * H;
        if (p && d > 2) {
          var want = nearest(p);
          if (!was && !strands.some(function (s) { return s.live; })) root = want;
          root += (((want - root) % P + P * 1.5) % P - P / 2) * Math.min(1, dt * 12);
        }

        ctx.clearRect(-pad.l, -pad.t, W + pad.l + pad.r, H + pad.t + pad.b);
        var alive = false;
        strands.forEach(function (s, i) {
          var offset = (i - (COUNT - 1) / 2) * Math.min(18, 80 / COUNT);
          var a = at(root + offset + Math.sin(t * 1.3 + s.ph) * 3);
          var gx = a.x, gy = a.y, goal = 0;
          if (engaged) {   /* špička míří na okraj kroužku kurzoru */
            goal = Math.max(0, Math.min(1, (REACH * 1.3 - d) / (REACH * 0.75))) * (0.8 + 0.2 * s.w);
            var ang = Math.atan2(a.y - p.y, a.x - p.x) + offset * 0.035;
            gx = a.x + (p.x + Math.cos(ang) * 11 - a.x) * goal;
            gy = a.y + (p.y + Math.sin(ang) * 11 - a.y) * goal;
          }
          if (!s.live) {
            if (!engaged) return;
            s.live = true; s.x = a.x; s.y = a.y; s.vx = s.vy = s.e = 0;
          }
          var k = engaged ? s.k : s.k * 1.8;
          s.vx += ((gx - s.x) * k - s.vx * s.c) * dt;
          s.vy += ((gy - s.y) * k - s.vy * s.c) * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.e += (goal - s.e) * Math.min(1, dt * 8);
          if (!engaged && Math.hypot(s.x - a.x, s.y - a.y) < 3) { s.live = false; return; }
          alive = true;
          draw(s, a, t, i);
        });

        wrap.classList.toggle("is-reaching", alive || engaged);
        if (alive || engaged) raf = window.requestAnimationFrame(frame);
        else { raf = 0; cv.style.display = "none"; }
      }

      function wake() {
        if (raf || !mouse || btn.disabled || !btn.offsetWidth) return;
        var d = distanceTo(local());
        if (d <= 2 || d >= REACH) return;
        if (!atRest()) return;   /* tlačítko se ještě neodkrylo nebo se hýbe */
        resize();
        cv.style.display = "block";
        last = window.performance.now();
        raf = window.requestAnimationFrame(frame);
      }

      window.addEventListener("pointermove", function (e) {
        var blocked = e.pointerType !== "mouse" || (!box && document.documentElement.classList.contains("modal-open"));
        /* nad jiným ovládacím prvkem (odkaz, pole, souhlas) se vlákna pustí, ať nepřekážejí */
        var other = e.target.closest && e.target.closest("a,button,input,textarea,select,label");
        if (other && other !== btn) blocked = true;
        /* v modalu jen s myší uvnitř panelu */
        if (box && !box.contains(e.target)) blocked = true;
        mouse = blocked ? null : { x: e.clientX, y: e.clientY };
        wake();
      }, { passive: true });
      window.addEventListener("scroll", wake, { passive: true });
      btn.addEventListener("click", function () { mouse = null; });
      document.documentElement.addEventListener("pointerleave", function () { mouse = null; });
      window.addEventListener("blur", function () { mouse = null; });
    });
  })();

  /* ---------------- Custom cursor ---------------- */
  var cursor = document.getElementById("cursor");
  if (cursor && !isMobile) {
    /* Poloha kroužku (zrcadlo v page.js / script.js): dokud myš není známá, je schovaný a při prvním pohybu na ni skočí
       (jinak přijížděl z levého horního rohu). Na další stránku si polohu předá přes sessionStorage, takže po kliknutí
       na odkaz je hned pod myší; po odjetí myši z okna se schová. Schovává se inline stylem, ne CSS třídou: starý skript
       z cache spolu s novým CSS by jinak nechal stránku bez kurzoru (body má cursor:none). */
    var curX = 0, curY = 0, curOn = false;
    var placeCursor = function (x, y) {
      curX = x; curY = y; curOn = true;
      gsap.killTweensOf(cursor, "x,y");
      gsap.set(cursor, { x: x, y: y });
      cursor.style.visibility = "";
    };
    var hideCursor = function () { curOn = false; cursor.style.visibility = "hidden"; };
    var restoreCursor = function () {
      try {
        var p = (sessionStorage.getItem("curpos") || "").split(",");
        sessionStorage.removeItem("curpos");
        if (p.length === 3 && Date.now() - p[2] < 15000) placeCursor(+p[0], +p[1]);
      } catch (e) { /* bez ukládání */ }
    };
    hideCursor();
    window.addEventListener("mousemove", function (e) {
      if (!curOn) { placeCursor(e.clientX, e.clientY); return; }
      curX = e.clientX; curY = e.clientY;
      gsap.to(cursor, { x: e.clientX, y: e.clientY, duration: 0.15, ease: "power2.out" });
    });
    document.documentElement.addEventListener("mouseleave", hideCursor);
    window.addEventListener("pagehide", function () {
      if (!curOn) return;
      try { sessionStorage.setItem("curpos", curX + "," + curY + "," + Date.now()); } catch (e) { /* bez ukládání */ }
    });
    window.addEventListener("pageshow", function (e) { if (e.persisted) { hideCursor(); restoreCursor(); } });
    restoreCursor();
    /* Kontextový kurzor (zrcadlo v page.js / script.js — drž oba bloky stejné): druh prvku pod myší → .hover + data-k
       (CSS u #cursor). Klíč je buď druh (copy, photo, link, ext, text, hover), nebo "label|text" = pilulka s popiskem
       (data-label, šířka z --cw). photo = fotka v galerii, copy = copy tlačítko, link/ext = odkaz (↗ ven), text = pole
       formuláře (svislá čárka), label = to, co se po kliknutí/tažení stane (zaostři, táhni, vyřadit, otevřít, napsat…);
       hover = ostatní klikací; nav, logo, ostatní pilulky (mají vlastní šipku), ikony dostanou jen kroužek. */
    var curKind = "", curTimer = null;
    var curSkip = ".nav-link, .brand, .pill-btn, .social-ico";
    var cursorKind = function (t) {
      if (!t || !t.closest) return "";
      if (t.closest(".copy-btn")) return "copy";
      if (t.closest(".photo-gallery figure")) return "photo";
      if (t.closest(".vf-shutter")) return "hover";
      if (t.closest("#postup .viewfinder")) return "label|cvakni";
      if (t.closest(".viewfinder")) return "label|zaostři";
      if (t.closest("#hcut, .sub-hero-graphic[data-graphic='cards']")) return "label|‹ táhni ›";
      var q = t.closest(".code-win.is-ready .q-line");
      if (q) return "label|" + (q.classList.contains("q-no") ? "vrátit" : "vyřadit");
      var f = t.closest("input, textarea");
      if (f) return /^(checkbox|radio|submit|button|hidden|file)$/i.test(f.type) ? "hover" : "text";
      var sm = t.closest("summary");
      if (sm) { var d = sm.parentNode; return "label|" + (d && d.open && !d.classList.contains("is-closing") ? "zavřít" : "otevřít"); }
      if (t.closest("#toTop")) return "label|nahoru";
      if (t.closest("[data-open-contact]")) return "label|napsat";
      var a = t.closest("a");
      if (a) {
        var h = a.getAttribute("href") || "";
        if (h.indexOf("mailto:") === 0) return "label|napsat";
        if (h.indexOf("tel:") === 0) return "label|zavolat";
        return a.matches(curSkip) ? "hover" : (a.target === "_blank" ? "ext" : "link");
      }
      return t.closest("button, select, label, .feature-card:not(.card-wide), .pin-graphic-cards") ? "hover" : "";
    };
    var setKind = function (k) {
      if (k === curKind) return;
      curKind = k;
      cursor.classList.toggle("hover", !!k);
      if (k.indexOf("label|") === 0) {
        var txt = k.slice(6);
        cursor.setAttribute("data-k", "label");
        cursor.setAttribute("data-label", txt);
        cursor.style.setProperty("--cw", Math.round((txt.length + 2) * 7 + 24) + "px");
      } else if (k && k !== "hover") {
        cursor.setAttribute("data-k", k);
      } else {
        cursor.removeAttribute("data-k");
      }
    };
    document.addEventListener("mouseover", function (e) { setKind(cursorKind(e.target)); });
    document.documentElement.addEventListener("mouseleave", function () { setKind(""); });
    document.addEventListener("click", function (e) {
      var tg = e.target;
      if (tg.closest && tg.closest(".copy-btn")) {   /* po kliknutí na copy tlačítko krátce „zkopírováno“ */
        cursor.setAttribute("data-k", "copied");
        clearTimeout(curTimer);
        curTimer = setTimeout(function () { if (curKind === "copy") cursor.setAttribute("data-k", "copy"); }, 1400);
        return;
      }
      /* popisek se po kliknutí může změnit (vyřadit ↔ vrátit, otevřít ↔ zavřít): přepočítat z prvku pod kurzorem */
      setTimeout(function () { setKind(cursorKind(document.elementFromPoint(curX, curY))); }, 60);
    }, true);
  }

  /* ---------------- Pozadí: samo se pomalu posouvající bloby ----------------
     Čistě časově řízené (nic z toho nezávisí na scrollu) a jen transform/opacity. Každý blob
     má x a y na vlastní délce (různá čísla → dráha se dlouho neopakuje, nepůsobí mechanicky).
     Rozsahy jsou ve vw/vh, takže se přizpůsobí velikosti okna. Ladí se objektem `drift`.
     (Natáčení rozmazané gradientové vrstvy se záměrně nepoužívá — drahé pro GPU a skoro nevidět.) */
  if (!reduceMotion) {
    var drift = {
      a: { x: "13vw", xDur: 23, y: "9vh", yDur: 31 },
      b: { x: "-11vw", xDur: 27, y: "-12vh", yDur: 19 },
      glow: { opacity: 0.85, dur: 11 }        /* celé pozadí se velmi pomalu "nadechuje" */
    };
    var bgTweens = [];
    var float = function (sel, c) {
      bgTweens.push(gsap.to(sel, { x: c.x, duration: c.xDur, ease: "sine.inOut", yoyo: true, repeat: -1 }));
      bgTweens.push(gsap.to(sel, { y: c.y, duration: c.yDur, ease: "sine.inOut", yoyo: true, repeat: -1 }));
    };
    if (!isMobile) { /* na mobilu se bloby nehýbou (skvrna putující přes malý displej působí jako flek) */
      float("#bg-blob-a", drift.a);
      float("#bg-blob-b", drift.b);
    }
    bgTweens.push(gsap.to("#bg-gradient", { opacity: drift.glow.opacity, duration: drift.glow.dur, ease: "sine.inOut", yoyo: true, repeat: -1 }));
    /* Šetření GPU/baterie: bloby i gradient jsou obří vrstvy s blur(70–90px), takže každá změna
       = přepočet rozmazání celé vrstvy v každém snímku, i když na stránce nikdo nic nedělá.
       Po ~5 s bez vstupu (myš, scroll, klávesa, dotyk, resize) se jejich čas plynule zpomalí na nulu
       a `html.is-idle` zastaví blikání; při dalším vstupu se vše hned rozjede.
       Zrcadleno v script.js (tam navíc usíná smyčka teček) — držet stejné. */
    var idleSleep = false, bgAct = performance.now();
    var bgTs = function (to, d) { gsap.to(bgTweens, { timeScale: to, duration: d, ease: "power1.out", overwrite: "auto" }); };
    var bgPoke = function () {
      bgAct = performance.now();
      if (!idleSleep) return;
      idleSleep = false;
      document.documentElement.classList.remove("is-idle");
      bgTs(1, 0.8);
    };
    ["mousemove", "wheel", "keydown", "touchstart", "scroll", "pointerdown", "resize"].forEach(function (ev) {
      window.addEventListener(ev, bgPoke, { passive: true });
    });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) bgPoke(); }); /* návrat na panel = zase tu jsem */
    setInterval(function () {
      if (!idleSleep && performance.now() - bgAct > 5000 && !document.documentElement.classList.contains("nav-open")) {
        idleSleep = true;
        document.documentElement.classList.add("is-idle");
        bgTs(0, 2.5);
      }
    }, 1000);
  }


  /* ---------------- Kontakt: kopírování, třes neplatných polí, odeslání bez přesměrování ----------------
     Totéž co v script.js (index.html). Formulář pořád patří Netlify Forms (stejný název "contact"
     jako na úvodní stránce, takže zprávy chodí do jedné fronty): odesílá se přes fetch (POST na "/"
     s polem form-name), místo přesměrování se ukáže potvrzení ve stránce. Když fetch selže,
     spadne to na nativní odeslání. */
  var copyBtns = document.querySelectorAll(".copy-btn");
  if (copyBtns.length) {
    var toastEl = document.createElement("div");
    toastEl.id = "copyToast";
    toastEl.setAttribute("role", "status");
    toastEl.setAttribute("aria-live", "polite");
    document.body.appendChild(toastEl);
    var toastTimer = null;
    var showToast = function (msg) {
      toastEl.textContent = msg;
      toastEl.classList.add("is-visible");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toastEl.classList.remove("is-visible"); }, 1900);
    };
    var copyText = function (text) {
      if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
      return new Promise(function (resolve, reject) {
        var ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy") ? resolve() : reject(); } catch (err) { reject(err); }
        document.body.removeChild(ta);
      });
    };
    copyBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var icon = btn.querySelector("use");
        /* <dialog> je v "top layer" a překrývá všechno mimo sebe, takže toast se při kopírování
           z modalu musí přesunout dovnitř něj */
        var host = btn.closest("dialog") || document.body;
        if (toastEl.parentNode !== host) host.appendChild(toastEl);
        copyText(btn.dataset.copy).then(function () {
          showToast("[ve schránce] " + btn.dataset.copy);
          btn.classList.add("is-copied");
          if (icon) icon.setAttribute("href", "#bi-check2");
          setTimeout(function () { btn.classList.remove("is-copied"); if (icon) icon.setAttribute("href", "#bi-clipboard"); }, 1600);
        }).catch(function () { showToast("[chyba] tohle nevyšlo, zkus to ručně"); });
      });
    });
  }

  /* Všechny formuláře "contact": ten na kontakt.html i ten v modalu ostatních podstránek.
     Úspěšné panelové potvrzení je sourozenec formuláře (.form-success). */
  function initContactForm(form) {
    var success = form.parentNode.querySelector(".form-success");
    if (!success) return;
    var btn = form.querySelector("button[type=submit]");
    var label = btn && (btn.querySelector(".pill-btn__label") || btn);
    var labelText = label ? label.textContent : "";
    if (!reduceMotion) {
      form.addEventListener("invalid", function (e) {
        var box = e.target.closest(".form-floating, .form-check") || e.target;
        gsap.fromTo(box, { x: 0 }, { keyframes: [{ x: -8 }, { x: 8 }, { x: -5 }, { x: 5 }, { x: 0 }], duration: 0.4, ease: "power1.inOut", overwrite: "auto" });
      }, true);
    }
    var showFormSuccess = function () {
      var done = function () {
        form.style.display = "none";
        success.hidden = false;
        if (!reduceMotion) {
          var circle = success.querySelector(".fs-circle"), tick = success.querySelector(".fs-tick");
          gsap.set([circle, tick], { strokeDasharray: 1, strokeDashoffset: 1 });
          gsap.timeline()
            .to(circle, { strokeDashoffset: 0, duration: 0.6, ease: "power2.out" })
            .to(tick, { strokeDashoffset: 0, duration: 0.4, ease: "power2.out" }, "-=0.1")
            .from(success.querySelectorAll("h3, p"), { y: 14, opacity: 0, duration: 0.5, stagger: 0.1, ease: "power2.out" }, "-=0.3");
        }
        ScrollTrigger.refresh();
        success.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
      };
      if (reduceMotion) done(); else gsap.to(form, { opacity: 0, y: -10, duration: 0.35, onComplete: done });
    };
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (btn) { btn.disabled = true; label.textContent = "[posílám…]"; }
      fetch(form.getAttribute("action") || "/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(new FormData(form)).toString()
      }).then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        showFormSuccess();
      }).catch(function () {
        form.submit(); /* nativní odeslání (stará cesta) */
      });
    });
    /* po zavření modalu se formulář vrátí do výchozího stavu (po úspěšném odeslání znovu otevřený) */
    form.resetState = function () {
      if (success.hidden && !(btn && btn.disabled)) return;
      form.reset();
      gsap.set(form, { clearProps: "opacity,y" });
      form.style.display = "";
      success.hidden = true;
      if (btn) { btn.disabled = false; label.textContent = labelText; }
    };
  }
  document.querySelectorAll('form[name="contact"]').forEach(initContactForm);

  /* ---------------- Modal s kontaktem (podstránky): telefon + formulář ----------------
     Tlačítka [data-open-contact] ("Napsat mi") mají href na kontakt.html jako zálohu — bez JS
     nebo bez podpory <dialog> se prostě přejde na stránku. Native <dialog>: focus trap, ESC
     i návrat focusu řeší prohlížeč; tady jen animace, zavření klikem na pozadí a zámek scrollu. */
  var modal = document.getElementById("contactModal");
  if (modal && typeof modal.showModal === "function") {
    var panel = modal.querySelector(".contact-modal__panel");
    var modalForm = modal.querySelector("form");
    var closing = false;
    modal.setAttribute("data-lenis-prevent", "");   /* kolečko v dialogu nesmí řešit Lenis (scrolluje se uvnitř panelu) */
    var openModal = function (e) {
      e.preventDefault();
      if (modal.open) return;
      var shutter = e.currentTarget && e.currentTarget.classList && e.currentTarget.classList.contains("cta-shutter") ? e.currentTarget : null;
      if (shutter && !reduceMotion) {   /* spoušť na foceni: clona (6 lamel) se zavře, na zavřeném snímku se otevře modal a clona se rozevře */
        if (shutter._snap) return;
        shutter._snap = true;
        shutter.classList.add("is-snap");
        var vw = window.innerWidth, vh = window.innerHeight;
        var R = Math.hypot(vw, vh) / 2 + 6, S = R * 2 + 12;        /* R = vzdálenost hrany lamely od středu, když je clona celá otevřená */
        var iris = document.createElement("div");
        iris.className = "cta-iris";
        var ring = document.createElement("div");
        ring.className = "cta-iris__ring";
        iris.appendChild(ring);
        var blades = [];
        for (var i = 0; i < 6; i++) {
          var bl = document.createElement("div");
          bl.className = "cta-iris__blade";
          bl.style.width = S + "px"; bl.style.height = S + "px"; bl.style.marginTop = (-S / 2) + "px";
          ring.appendChild(bl); blades.push(bl);
        }
        var st = { d: R, rot: 0 };
        var paint = function () {
          ring.style.transform = "rotate(" + st.rot + "deg)";
          for (var j = 0; j < 6; j++) blades[j].style.transform = "rotate(" + (j * 60) + "deg) translateX(" + st.d + "px)";
        };
        paint();
        document.body.appendChild(iris);
        gsap.timeline({ onUpdate: paint, onComplete: function () { iris.remove(); shutter.classList.remove("is-snap"); shutter._snap = false; } })
          .to(st, { d: 0, rot: 28, duration: 0.3, ease: "power2.in" })
          .add(function () { showContact(); })
          .to(st, { d: R, rot: 64, duration: 0.55, ease: "power2.out" }, "+=0.06");
        return;
      }
      var deploy = e.currentTarget && e.currentTarget.classList && e.currentTarget.classList.contains("cta-deploy") ? e.currentTarget : null;
      if (deploy && !reduceMotion) {   /* web: šipka "odletí", v terminálu naběhne build ✓ / testy ✓ / nasazuji… a pak se otevře modal */
        if (deploy._run) return;
        deploy._run = true;
        var ico = deploy.querySelector(".cta-deploy__ico");
        var lns = deploy.querySelectorAll(".cta-deploy__ln");
        gsap.timeline({ onComplete: function () { gsap.set([ico, lns], { clearProps: "all" }); deploy._run = false; } })
          .set(lns[0], { opacity: 1 })
          .to(ico, { y: -34, opacity: 0, duration: 0.3, ease: "power2.in" })
          .fromTo(lns[1], { opacity: 0, x: -6 }, { opacity: 1, x: 0, duration: 0.2, ease: "power1.out" }, 0.12)
          .fromTo(lns[2], { opacity: 0, x: -6 }, { opacity: 1, x: 0, duration: 0.2, ease: "power1.out" }, 0.36)
          .fromTo(lns[3], { opacity: 0, x: -6 }, { opacity: 1, x: 0, duration: 0.2, ease: "power1.out" }, 0.6)
          .fromTo(ico, { y: 34, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: "power2.out" }, 0.75)
          .add(function () { showContact(); }, 0.95)
          .to({}, { duration: 0.6 });   /* stav se vrátí až za otevřeným modalem */
        return;
      }
      var search = e.currentTarget && e.currentTarget.classList && e.currentTarget.classList.contains("cta-search") ? e.currentTarget : null;
      if (search && !reduceMotion) {   /* marketing: dotaz se doplní, našeptávač se změní na výsledek s mým jménem, pak se otevře modal */
        if (search._run) return;
        search._run = true;
        var sTxt = search.querySelector(".cta-search__txt");
        var sSug = search.querySelector(".cta-search__sug");
        var sRes = search.querySelector(".cta-search__res");
        var sPick = search.querySelector(".cta-search__s");
        var sGo = search.querySelector(".cta-search__go");
        gsap.timeline({ onComplete: function () { sTxt.textContent = "google ads"; sPick.classList.remove("is-pick"); gsap.set([sSug, sRes, sGo], { clearProps: "all" }); search._run = false; } })
          .fromTo(sGo, { scale: 1 }, { scale: 0.94, duration: 0.08, yoyo: true, repeat: 1, ease: "power1.inOut" }, 0)
          .add(function () { sPick.classList.add("is-pick"); }, 0.05)
          .add(function () { sTxt.textContent = "google ads plzeň"; }, 0.2)
          .to(sSug, { opacity: 0, duration: 0.12, ease: "power1.in" }, 0.2)
          .fromTo(sRes, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.22, ease: "power2.out" }, 0.28)
          .add(function () { showContact(); }, 0.8)
          .to({}, { duration: 0.6 });   /* stav se vrátí až za otevřeným modalem */
        return;
      }
      var chat = e.currentTarget && e.currentTarget.classList && e.currentTarget.classList.contains("cta-chat") ? e.currentTarget : null;
      if (chat && !reduceMotion) {   /* o-mne: zpráva se "odešle", objeví se "píše…" a odpověď, pak se otevře modal */
        if (chat._run) return;
        chat._run = true;
        var cTxt = chat.querySelector(".cta-chat__txt");
        var cMe = chat.querySelector(".cta-chat__msg--me");
        var cDots = chat.querySelector(".cta-chat__typing");
        var cRep = chat.querySelector(".cta-chat__reply");
        var cGo = chat.querySelector(".cta-chat__go");
        gsap.timeline({ onComplete: function () { gsap.set([cTxt, cMe, cDots, cRep, cGo], { clearProps: "all" }); chat._run = false; } })
          .fromTo(cGo, { scale: 1 }, { scale: 0.94, duration: 0.08, yoyo: true, repeat: 1, ease: "power1.inOut" }, 0)
          .to(cTxt, { opacity: 0, duration: 0.12 }, 0.05)
          .fromTo(cMe, { opacity: 0, y: 10, scale: 0.92 }, { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: "power2.out" }, 0.08)
          .fromTo(cDots, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.18, ease: "power1.out" }, 0.32)
          .to(cDots, { opacity: 0, duration: 0.1 }, 0.64)
          .fromTo(cRep, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.2, ease: "power2.out" }, 0.64)
          .add(function () { showContact(); }, 1.0)
          .to({}, { duration: 0.6 });   /* stav se vrátí až za otevřeným modalem */
        return;
      }
      showContact();
    };
    var showContact = function () {
      if (modal.open) return;
      document.documentElement.classList.add("modal-open");
      modal.showModal();
      if (!reduceMotion) {
        gsap.fromTo(panel, { opacity: 0, y: 28, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: "power3.out" });
        gsap.from(panel.querySelectorAll(".modal-phone, .modal-or, form .row > *"), { opacity: 0, y: 14, duration: 0.5, stagger: 0.04, delay: 0.12, ease: "power2.out", clearProps: "opacity,transform" });
      }
    };
    var closeModal = function () {
      if (!modal.open || closing) return;
      if (reduceMotion) { modal.close(); return; }
      closing = true;
      gsap.to(panel, { opacity: 0, y: 14, scale: 0.98, duration: 0.25, ease: "power2.in", onComplete: function () { closing = false; modal.close(); gsap.set(panel, { clearProps: "opacity,transform" }); } });
    };
    document.querySelectorAll("[data-open-contact]").forEach(function (a) { a.addEventListener("click", openModal); });
    modal.querySelector(".contact-modal__close").addEventListener("click", closeModal);
    modal.addEventListener("click", function (e) { if (e.target === modal) closeModal(); }); /* klik na pozadí */
    modal.addEventListener("cancel", function (e) { e.preventDefault(); closeModal(); });    /* ESC = zavření s animací */
    modal.addEventListener("close", function () {
      document.documentElement.classList.remove("modal-open");
      if (modalForm && modalForm.resetState) modalForm.resetState();
    });
  }

  /* ================= Hero a efekty (jen bez reduced-motion) =================
     Reduced-motion uživatelé dostanou obsah rovnou: CSS (.js .hero-in, .reveal-wipe, …)
     skrývá věci jen mimo @media (prefers-reduced-motion: reduce). */
  var weakHw = fewCores;
  document.documentElement.classList.toggle("weak-hw", weakHw);   /* stejná třída jako na homepage (script.js): CSS ztišení blur navbaru a mobilního menu */
  var blurOk = !weakHw;
  var blurIn = function (px) { return blurOk ? { filter: "blur(" + px + "px)" } : {}; };

  /* Rozdělení nadpisu na písmena (port ze script.js): před splitem se změří
     kerning mezi sousedními písmeny a po něm se rozdíl doplní margin-left, aby
     nadpis zůstal pixel po pixelu stejný. */
  function splitChars(h1) {
    var chars = [];
    h1.setAttribute("aria-label", h1.textContent.replace(/\s+/g, " ").trim());
    var rng = document.createRange(), beforeX = [];
    (function measure(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var txt = child.textContent;
          for (var i = 0; i < txt.length; i++) {
            if (/\s/.test(txt.charAt(i))) continue;
            rng.setStart(child, i); rng.setEnd(child, i + 1);
            beforeX.push(rng.getBoundingClientRect().left);
          }
        } else if (child.nodeType === 1 && child.tagName !== "BR") {
          measure(child);
        }
      });
    })(h1);
    var firstInWord = [];
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
            var word = document.createElement("span");
            word.className = "split-word";
            word.setAttribute("aria-hidden", "true");
            part.split("").forEach(function (ch, k) {
              var c = document.createElement("span");
              c.className = "split-char";
              c.textContent = ch;
              word.appendChild(c);
              chars.push(c);
              firstInWord.push(k === 0);
            });
            frag.appendChild(word);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1 && child.tagName !== "BR") {
          walk(child);
        }
      });
    })(h1);
    if (beforeX.length === chars.length) {
      var box = h1.getBoundingClientRect();
      var scale = h1.offsetWidth ? box.width / h1.offsetWidth : 1;
      var afterX = chars.map(function (c) { return c.getBoundingClientRect().left; });
      chars.forEach(function (c, i) {
        if (firstInWord[i]) return;
        var gapBefore = beforeX[i] - beforeX[i - 1];
        /* pár, který byl původně na dvou řádcích (zalomení za pomlčkou v "e-shopy"),
           se přeskočí — jeho vzdálenost není kerning */
        if (gapBefore <= 0 || gapBefore > 200) return;
        var fix = (gapBefore - (afterX[i] - afterX[i - 1])) / scale;
        if (Math.abs(fix) > 0.02 && Math.abs(fix) < 8) c.style.marginLeft = fix + "px";
      });
    }
    return chars;
  }

  var hero = document.querySelector(".sub-hero");

  /* Jemný "rozpad" nadpisu při odscrollování z hera (obdoba scény na úvodní stránce, ale nic
     neodletí z obrazovky): písmena se lehce rozjedou, rozmažou a zeslábnou, při scrollu zpět se
     složí. Na desktopu scrub, vratné. Na mobilu se scroll hlásí hrubě a pozdě, scrub by škubal, takže tam
     rozpad nejde přes `scrub`, ale přes ručně vyhlazený postup (viz startScatterMobile), bez blur kvůli GPU.
     Amplitudy jsou schválně malé — ladí se číslem v `amp` / `ampM`. */
  var amp = { x: 34, y: 24, rot: 12, fade: 0.12, blur: 4, dist: 300 }; /* dist = kolik px scrollu trvá, než je rozpad hotový */
  var ampM = { x: 22, y: 16, rot: 8, fade: 0.2, dist: 170, smooth: 0.45 }; /* dist = px scrollu do hotového rozpadu, smooth = vyhlazení (s) */

  /* Motiv loga (web.html): tři šikmé čáry visí v hero z pravého horního rohu a při odscrollování se po ose řezu
     (šikmo doprava nahoru, zpátky do rohu, každá jinou rychlostí) stáhnou a zeslábnou; dráha (amp.dist), křivka (power2.out) i vyhlazení (scrub 0.5)
     jsou stejné jako u rozpadu nadpisu a odjezdu grafiky, ať jdou ruku v ruce; scrub, vratné. Jen desktop bez omezení pohybu, jinde zůstávají statické. */
  var cutLines = hero ? hero.querySelectorAll(".cut-lines i") : [];
  if (cutLines.length && !reduceMotion && !isMobile) {
    var cutDist = [240, 340, 170], cutRad = 13 * Math.PI / 180;
    cutLines.forEach(function (el, i) {
      gsap.set(el, { rotation: 13, transformOrigin: "50% 0" });
      gsap.to(el, {
        x: Math.sin(cutRad) * cutDist[i], y: -Math.cos(cutRad) * cutDist[i], opacity: 0, ease: "power2.out", immediateRender: false,
        scrollTrigger: { trigger: hero, start: "top top", end: "+=" + amp.dist, scrub: 0.5 }
      });
    });
  }
  /* Motiv loga: dělítko mezi sekcemi se při vstupu sekce vykreslí zleva (CSS transition na .cut-in).
     Bez JS / s omezeným pohybem je hned celé. */
  if (!reduceMotion) {
    document.querySelectorAll(".logo-lines .sub-section + .sub-section").forEach(function (s) {
      var show = function () { s.classList.add("cut-in"); };
      if (s.getBoundingClientRect().top < window.innerHeight * 0.88) { show(); return; }
      ScrollTrigger.create({ trigger: s, start: "top 88%", once: true, onEnter: show });
    });
  }
  /* Mobil: rozpad je plynulá funkce scrollu (0 → dist px) bez vlastního stavu — nemá co uváznout a nic
     nepřepíná skokem. Hrubě hlášený scroll nechodí do animace přímo: cílový postup se jen dotahuje
     vyhlazeným tweenem (ruční smoothing, ne `scrub`), takže se škubání prstu / zpožděné eventy slijí. */
  function startScatterMobile(chars) {
    var offs = chars.map(function () {
      return { x: gsap.utils.random(-ampM.x, ampM.x), y: gsap.utils.random(-ampM.y, ampM.y * 0.5), r: gsap.utils.random(-ampM.rot, ampM.rot) };
    });
    var tw = gsap.to(chars, {
      x: function (i) { return offs[i].x; },
      y: function (i) { return offs[i].y; },
      rotation: function (i) { return offs[i].r; },
      opacity: ampM.fade, ease: "power2.out", duration: 1, paused: true
    });
    var prog = { v: 0 };
    var target = function () { return gsap.utils.clamp(0, 1, (window.pageYOffset || 0) / ampM.dist); }; /* záporný scroll (gumový pruh na iOS) = 0 */
    var follow = function (instant) {
      var t = target();
      if (instant) { gsap.killTweensOf(prog); prog.v = t; tw.progress(t); return; }
      gsap.to(prog, { v: t, duration: ampM.smooth, ease: "power2.out", overwrite: true, onUpdate: function () { tw.progress(prog.v); } });
    };
    ScrollTrigger.create({ start: 0, end: "max", onUpdate: function () { follow(false); }, onRefresh: function () { follow(true); } });
    follow(true); /* načteno už odscrollované (obnovení pozice) */
  }
  function startScatter(chars) {
    if (!hero) return;
    if (isMobile) { startScatterMobile(chars); return; }
    var offs = chars.map(function () {
      return { x: gsap.utils.random(-amp.x, amp.x), y: gsap.utils.random(-amp.y, amp.y * 0.5), r: gsap.utils.random(-amp.rot, amp.rot) };
    });
    var vars = {
      x: function (i) { return offs[i].x; },
      y: function (i) { return offs[i].y; },
      rotation: function (i) { return offs[i].r; },
      opacity: amp.fade, ease: "power2.out", immediateRender: false, /* power2.out = největší pohyb hned na začátku scrollu */
      scrollTrigger: { trigger: hero, start: "top top", end: "+=" + amp.dist, scrub: 0.5 }
    };
    if (blurOk) vars.filter = "blur(" + amp.blur + "px)";
    gsap.to(chars, vars);
  }

  if (hero && !reduceMotion) {
    /* --- nadpis: písmena se slétnou z náhodných míst --- */
    var h1 = hero.querySelector("h1");
    if (h1) {
      var shown = false;
      var showH1 = function () { if (!shown) { shown = true; gsap.set(h1, { opacity: 1 }); } };
      var runTitle = function () {
        if (shown) return;
        var chars = splitChars(h1);
        showH1();
        var spread = isMobile ? 0.55 : 1;
        gsap.from(chars, Object.assign({
          x: function () { return gsap.utils.random(-60, 60) * spread; },
          y: function () { return gsap.utils.random(-50, 50) * spread; },
          rotation: function () { return gsap.utils.random(-28, 28); },
          opacity: 0, scale: 0.6,
          /* mobil rychleji: nadpis je první, na co se čeká (a kandidát na LCP) */
          duration: isMobile ? 0.7 : 0.85, ease: "power3.out", delay: isMobile ? 0 : 0.05,
          stagger: { each: isMobile ? 0.016 : 0.02, from: "random" },
          clearProps: "filter",
          onComplete: function () { startScatter(chars); }
        }, blurIn(8)));
      };
      /* split až po načtení fontu (jinak by se měřil kerning záložního písma) */
      var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      fontsReady.then(runTitle);
      setTimeout(function () { if (!shown) { showH1(); } }, 1200); /* pojistka, ať nadpis nezůstane skrytý */
    }

    /* --- ostatní prvky hera naskakují po nadpisu --- */
    gsap.utils.toArray(".sub-hero .hero-in").forEach(function (el, i) {
      gsap.fromTo(el, { y: 26 }, {
        opacity: 1, y: 0, duration: 0.75, ease: "power3.out",
        delay: i === 0 ? 0.05 : 0.35 + (i - 1) * 0.12
      });
    });

    /* --- obří obrysový nápis za nadpisem: vplyne a pomalu driftuje při scrollu --- */
    var ghost = hero.querySelector(".sub-ghost");
    if (ghost) {
      /* "baterka": jasnější kopie obrysu (::after) se odkrývá maskou okolo kurzoru; CSS proměnné
         se píšou jen na ghost, takže se nepřepočítává styl celého dokumentu */
      if (!isMobile && window.matchMedia("(hover: hover)").matches) {
        ghost.setAttribute("data-text", ghost.textContent.trim());
        hero.addEventListener("mousemove", function (e) {
          var r = ghost.getBoundingClientRect();
          ghost.style.setProperty("--gx", (e.clientX - r.left) + "px");
          ghost.style.setProperty("--gy", (e.clientY - r.top) + "px");
        });
        hero.addEventListener("mouseleave", function () {
          ghost.style.setProperty("--gx", "-999px");
          ghost.style.setProperty("--gy", "-999px");
        });
      }
      gsap.fromTo(ghost, { opacity: 0 }, { opacity: 1, duration: 1.6, delay: 0.3, ease: "power2.out" });
      gsap.fromTo(ghost, { x: "5vw" }, {
        x: "-6vw", ease: "none",
        scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: 0.8 }
      });
    }

    /* --- grafika vpravo: vlétne ze strany a pak se ve smyčce sama přepíná --- */
    var gfx = hero.querySelector(".sub-hero-graphic");
    if (gfx) {
      var kind = gfx.getAttribute("data-graphic");
      var loops = [];

      /* pulz: dva měkké prstence se rozšíří za grafikou JEN JEDNOU, když vlétne po načtení stránky
         (ve smyčkách překlápění se už nepulzuje — rušilo by to)
         (obal drží velikost grafiky, grafika má overflow:hidden, takže prstence jsou vedle ní) */
      var wrap = document.createElement("div");
      wrap.className = "sub-hero-gfxwrap";
      gfx.parentNode.insertBefore(wrap, gfx);
      var rings = [];
      for (var ri = 0; ri < 2; ri++) {
        var ring = document.createElement("div");
        ring.className = "sub-pulse";
        ring.setAttribute("aria-hidden", "true");
        wrap.appendChild(ring);
        rings.push(ring);
      }
      wrap.appendChild(gfx);
      var pulse = function () {
        rings.forEach(function (r, i) {
          gsap.fromTo(r, { scale: 1, opacity: 0.5 }, { scale: 1.16 + i * 0.07, opacity: 0, duration: 1.7, delay: i * 0.22, ease: "power2.out", overwrite: true });
        });
      };

      var intro = isMobile
        ? gsap.fromTo(gfx, { opacity: 0, y: 30, scale: 0.92 }, { opacity: 1, y: 0, scale: 1, duration: 1, delay: 0.4, ease: "power3.out", onComplete: pulse })
        : gsap.fromTo(gfx, { opacity: 0, scale: 0.7, rotationY: 55, rotationX: 10, x: 120, transformPerspective: 1000 },
            { opacity: 1, scale: 1, rotationY: 0, rotationX: 0, x: 0, duration: 1.3, delay: 0.35, ease: "power3.out", onComplete: function () { enableTilt(); pulse(); } });

      /* jemný náklon grafiky za myší (jen desktop) */
      function enableTilt() {
        /* při odscrollování grafika lehce odjede a zeslábne (scrub, vratné) */
        /* stejná dráha a křivka jako rozpad nadpisu (amp.dist, power2.out), ať jdou ruku v ruce;
           scale = jak výrazně se zmenší (1 = vůbec) */
        gsap.to(gfx, { y: -60, scale: 0.8, opacity: 0.35, ease: "power2.out", immediateRender: false,
          scrollTrigger: { trigger: hero, start: "top top", end: "+=" + amp.dist, scrub: 0.5 } });
        var qy = gsap.quickTo(gfx, "rotationY", { duration: 0.8, ease: "power3.out" });
        var qx = gsap.quickTo(gfx, "rotationX", { duration: 0.8, ease: "power3.out" });
        hero.addEventListener("mousemove", function (e) {
          qy((e.clientX / window.innerWidth - 0.5) * 10);
          qx(-(e.clientY / window.innerHeight - 0.5) * 8);
        });
        hero.addEventListener("mouseleave", function () { qy(0); qx(0); });
      }

      /* web: kód se překlopí do drátěného náhledu stránky a zpět */
      var morph = gfx.querySelector(".code-wire-morph");
      if (kind === "code" && morph) {
        var code = morph.querySelector(".code-layer"), wire = morph.querySelector(".wireframe-layer");
        var parts = wire.querySelectorAll(".wf-hero, .wf-text, .wf-cards span, .wf-btn");
        gsap.set(wire, { opacity: 0 });
        gsap.set(parts, { opacity: 0, y: 10 });
        gsap.from(code.querySelectorAll(".code-line"), { opacity: 0, x: -14, duration: 0.5, stagger: 0.09, delay: 0.9, ease: "power2.out" });
        var tlC = gsap.timeline({ repeat: -1, delay: 3.2 });
        /* Obrazce drátěného náhledu se na začátku KAŽDÉHO cyklu schovají (set na čase 0), a teprve pak
           začne vyjíždět vrstva náhledu. Dřív se jim startovní stav nastavil až 0,35 s po začátku
           (fromTo s immediateRender:false), takže byly nejdřív vidět, jedním snímkem zmizely a znovu
           se objevily — to bylo to "sekání". */
        tlC.set(parts, { opacity: 0, y: 10 })
           .to(code, Object.assign({ opacity: 0, y: -14, duration: 0.9, ease: "power2.inOut" }, blurIn(2)), 0)
           .fromTo(wire, Object.assign({ opacity: 0, y: 14 }, blurIn(2)), Object.assign({ opacity: 1, y: 0, duration: 0.9, ease: "power2.inOut", immediateRender: false }, blurOk ? { filter: "blur(0px)" } : {}), "<")
           .to(parts, { opacity: function (i, el) { return el.classList.contains("wf-btn") ? 0.85 : 1; }, y: 0, duration: 0.5, stagger: 0.07, ease: "power2.out" }, "<0.35")
           .to({}, { duration: 2.6 })
           .to(wire, Object.assign({ opacity: 0, y: -14, duration: 0.9, ease: "power2.inOut" }, blurIn(2)))
           .fromTo(code, Object.assign({ opacity: 0, y: 14 }, blurIn(2)), Object.assign({ opacity: 1, y: 0, duration: 0.9, ease: "power2.inOut", immediateRender: false }, blurOk ? { filter: "blur(0px)" } : {}), "<")
           .to({}, { duration: 2.6 });
        loops.push(tlC);
      }

      /* marketing: reklama ve výsledcích vyhledávání se překlopí do dashboardu s grafem */
      var serpMorph = gfx.querySelector(".serp-dash-morph");
      if (kind === "serp" && serpMorph) {
        var serp = serpMorph.querySelector(".serp-layer"), dash = serpMorph.querySelector(".dash-layer");
        var bars = gsap.utils.toArray(serpMorph.querySelectorAll(".dash-bar"));
        var stats = gsap.utils.toArray(serpMorph.querySelectorAll(".dash-stat-value"));
        bars.forEach(function (b) { b.style.height = b.dataset.h + "%"; b.style.transformOrigin = "50% 100%"; });
        var cnt = { v: 0 };
        var setStats = function (v) {
          stats.forEach(function (st) { st.textContent = (v * parseFloat(st.dataset.target)).toFixed(1) + st.dataset.suffix; });
        };
        gsap.set(bars, { scaleY: 0 });
        gsap.set(dash, { opacity: 0 });
        setStats(0);
        var tlS = gsap.timeline({ repeat: -1, delay: 2.4 });
        tlS.to(serp, Object.assign({ opacity: 0, y: -14, duration: 0.9, ease: "power2.inOut" }, blurIn(2)))
           .fromTo(dash, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.9, ease: "power2.inOut", immediateRender: false }, "<")
           .to(bars, { scaleY: 1, duration: 0.9, ease: "power3.out", stagger: 0.07 }, "<0.3")
           .to(cnt, { v: 1, duration: 1.3, ease: "power2.out", onUpdate: function () { setStats(cnt.v); } }, "<")
           .to({}, { duration: 2.6 })
           .to(dash, { opacity: 0, y: -14, duration: 0.9, ease: "power2.inOut" })
           .fromTo(serp, { opacity: 0, y: 14 }, Object.assign({ opacity: 1, y: 0, duration: 0.9, ease: "power2.inOut", immediateRender: false }, blurOk ? { filter: "blur(0px)" } : {}), "<")
           .set(bars, { scaleY: 0 })
           .set(cnt, { v: 0 })
           .call(function () { setStats(0); })
           .to({}, { duration: 2.2 });
        loops.push(tlS);
      }

      /* fotografie: balíček fotek se po chvíli listuje (přední odletí, ostatní postoupí) */
      var cards = gsap.utils.toArray(gfx.querySelectorAll(".photo-card"));
      if (kind === "cards" && cards.length > 1) {
        var n = cards.length, front = 0;
        var stackedPose = function (i) { var d = i % 2 === 0 ? 1 : -1; return { opacity: 1, x: 0, y: 12 + i * 12, rotate: d * (5 + i * 3), scale: 0.94 - i * 0.06 }; };
        var frontPose = function () { return { opacity: 1, x: 0, y: 0, rotate: 0, scale: 0.94 }; };
        var exitPose = function () { return { opacity: 0, x: 0, y: -80, rotate: -12, scale: 0.86 }; };
        var offsetOf = function (i, idx) { return (i - idx + n) % n; };
        var poseFor = function (o) { return o === 0 ? frontPose() : stackedPose(o - 1); };
        cards.forEach(function (card, i) {
          var o = offsetOf(i, 0);
          gsap.set(card, Object.assign({ zIndex: n - o }, poseFor(o)));
        });
        var curTl = null;
        /* Tečky pod balíčkem (stejné jako na úvodní stránce): ukazují, kolikátá fotka je vpředu, a naznačují,
           že jde o balíček, který se dá listovat. Styl `.deck-dots` je v style.css. */
        var dotsWrap = document.createElement("div");
        dotsWrap.className = "deck-dots";
        dotsWrap.setAttribute("aria-hidden", "true");
        var dots = cards.map(function () { var d = document.createElement("i"); dotsWrap.appendChild(d); return d; });
        gfx.appendChild(dotsWrap);
        var updateDots = function () { dots.forEach(function (d, i) { d.classList.toggle("is-on", i === front); }); };
        updateDots();
        /* dir = ±1: odlet do strany (swipe na mobilu), bez dir odlet nahoru (autoplay) */
        var advance = function (dir) {
          var old = front;
          front = (front + 1) % n;
          updateDots();
          var tl = curTl = gsap.timeline();
          gsap.set(cards[old], { zIndex: n + 1 });
          cards.forEach(function (card, i) {
            if (i === old) return;
            var o = offsetOf(i, front);
            gsap.set(card, { zIndex: n - o });
            var pose = poseFor(o);
            pose.duration = 0.8; pose.ease = "power2.inOut";
            tl.to(card, pose, 0);
          });
          var ex = dir ? { opacity: 0, x: dir * 380, y: -24, rotate: dir * 22, scale: 0.9 } : exitPose();
          ex.duration = dir ? 0.42 : 0.55; ex.ease = "power2.in";
          tl.to(cards[old], ex, 0);
          var back = stackedPose(n - 2); back.opacity = 0; back.zIndex = 1;
          tl.set(cards[old], back);
          tl.to(cards[old], { opacity: 1, duration: 0.5, ease: "power1.out" });
          gsap.delayedCall(0.75, afLock); /* nová fotka dosedne, pak "zaostří" */
        };
        /* políčko autofokusu: najede z odchylky, chvíli "hledá", zamkne se (azurově) a zmizí */
        var af = gfx.querySelector(".af-box"), afTl = null;
        var afLock = function () {
          if (!af) return;
          if (afTl) afTl.kill();
          af.classList.remove("is-locked");
          afTl = gsap.timeline();
          afTl.set(af, { opacity: 0, scale: 1.7, x: gsap.utils.random(-36, 36), y: gsap.utils.random(-28, 28) })
              .to(af, { opacity: 0.6, duration: 0.15 })
              .to(af, { x: gsap.utils.random(-14, 14), y: gsap.utils.random(-12, 12), scale: 1.25, duration: 0.3, ease: "power1.inOut" })
              .to(af, { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.22, ease: "power3.out" })
              .call(function () { af.classList.add("is-locked"); })
              .to({}, { duration: 0.3 })
              .to(af, { opacity: 0, duration: 0.3 });
        };
        gsap.delayedCall(1.9, afLock);
        /* zdánlivě prázdný tween jen odměřuje čas mezi kroky (a dá se pozastavit mimo okno) */
        var tlP = gsap.timeline({ repeat: -1, delay: 2.2 });
        tlP.to({}, { duration: 2, onComplete: function () { advance(); } }); /* interval listování fotek v hero (s) */
        loops.push(tlP);

        /* Ruční listování (prst i myš): přední fotka jde za prstem/kurzorem, ostatní se
           úměrně posunou dopředu; po puštění buď odletí (dost daleko/rychle), nebo se pružně vrátí.
           Vodorovné tažení řeší pointer events, svislé nechává prohlížeči (touch-action: pan-y), takže se
           stránka dál scrolluje. Autoplay se při dotyku zastaví (`_held`, ScrollTrigger ho pak nerozběhne)
           a po puštění naběhne znovu s běžným intervalem (2 s). Myší jde fotka táhnout, nebo se na ni dá kliknout (další fotka). */
        {
          var blendPose = function (a, b, t) {
            var out = {};
            Object.keys(a).forEach(function (key) { out[key] = a[key] + (b[key] - a[key]) * t; });
            return out;
          };
          var tracking = false, dragging = false, sx = 0, sy = 0, st = 0, dx = 0, pid = null, resumeT = null;
          var settleOthers = function (dur) {
            cards.forEach(function (card, i) {
              if (i === front) return;
              var pose = poseFor(offsetOf(i, front));
              pose.duration = dur; pose.ease = "power2.out"; pose.overwrite = "auto";
              gsap.to(card, pose);
            });
          };
          var snapBack = function () {
            var pose = frontPose();
            pose.duration = 0.55; pose.ease = "back.out(1.8)"; pose.overwrite = "auto";
            gsap.to(cards[front], pose);
            settleOthers(0.4);
          };
          var scheduleResume = function (ms) {
            clearTimeout(resumeT);
            resumeT = setTimeout(function () {
              tlP._held = false;
              var r = hero.getBoundingClientRect();
              if (r.bottom > 0 && r.top < window.innerHeight) tlP.restart(false); /* bez úvodní prodlevy; mimo okno ho rozběhne ScrollTrigger */
            }, ms);
          };
          gfx.style.touchAction = "pan-y";
          var nextByClick = function () {
            if (curTl) { curTl.progress(1); curTl = null; }
            gsap.killTweensOf(cards[front]);
            advance(); scheduleResume(0);
          };
          gfx.addEventListener("pointerdown", function (e) {
            if (e.pointerType === "mouse" && e.button !== 0) return;
            tracking = true; dragging = false; dx = 0;
            sx = e.clientX; sy = e.clientY; st = e.timeStamp; pid = e.pointerId;
            tlP._held = true; tlP.pause(); clearTimeout(resumeT);
          });
          gfx.addEventListener("pointermove", function (e) {
            if (!tracking || e.pointerId !== pid) return;
            var mx = e.clientX - sx, my = e.clientY - sy;
            if (!dragging) {
              if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my) * 1.2) {
                dragging = true;
                try { gfx.setPointerCapture(pid); } catch (err) {}
                /* rozběhnutý krok se doběhne až teď, kdy je jisté, že jde o vodorovný tah (ne o scroll) */
                if (curTl) { curTl.progress(1); curTl = null; }
                gsap.killTweensOf(cards[front]);
                if (afTl) { afTl.kill(); gsap.set(af, { opacity: 0 }); }
              } else return;
            }
            dx = mx;
            var pr = Math.min(Math.abs(dx) / 140, 1) * 0.6;
            gsap.set(cards[front], { x: dx, y: -Math.abs(dx) * 0.05, rotate: gsap.utils.clamp(-22, 22, dx * 0.07) });
            cards.forEach(function (card, i) {
              if (i === front) return;
              var o = offsetOf(i, front);
              gsap.set(card, blendPose(poseFor(o), poseFor(o - 1), pr));
            });
          });
          gfx.addEventListener("pointerup", function (e) {
            if (!tracking || e.pointerId !== pid) return;
            tracking = false;
            if (!dragging) {
              if (e.pointerType === "mouse") nextByClick(); else scheduleResume(0);
              return;
            }
            dragging = false;
            var v = Math.abs(dx) / Math.max(e.timeStamp - st, 1);
            if (Math.abs(dx) > 70 || (v > 0.5 && Math.abs(dx) > 30)) { advance(dx > 0 ? 1 : -1); scheduleResume(0); }
            else { snapBack(); scheduleResume(0); }
          });
          gfx.addEventListener("pointercancel", function (e) {
            if (!tracking || e.pointerId !== pid) return;
            tracking = false;
            if (dragging) { dragging = false; snapBack(); }
            scheduleResume(0);
          });
        }
      }

      /* smyčky běží jen dokud je hero v okně */
      if (loops.length) {
        ScrollTrigger.create({
          trigger: hero, start: "top bottom", end: "bottom top",
          onToggle: function (self) { loops.forEach(function (t) { if (self.isActive) { if (!t._held) t.resume(); } else t.pause(); }); }
        });
      }
    }
  }

  /* ---------------- Nadpisy sekcí: odkrytí zleva (wipe) jako na úvodní stránce ----------------
     Výchozí stav (clip-path) je v CSS (.js .reveal-wipe); po doběhnutí se clip-path zruší,
     ať neořezává přesahy písmen. */
  /* Tempo: wipe.dur = délka odkrytí v s, wipe.ease = křivka (power3.out startovalo moc prudce a
     působilo nervózně; inOut se rozjíždí i dojíždí pozvolna), x = o kolik px nadpis při odkrytí
     "dojede" zleva. */
  var wipe = { dur: 1.2, ease: "power1.inOut", x: -26 };
  if (!reduceMotion) {
    gsap.utils.toArray(".reveal-wipe").forEach(function (h) {
      gsap.fromTo(h, { clipPath: "inset(0 100% 0 0)", x: wipe.x }, {
        clipPath: "inset(0 0% 0 0)", x: 0, duration: wipe.dur, ease: wipe.ease,
        scrollTrigger: { trigger: h, start: "top 88%", once: true },
        onComplete: function () { gsap.set(h, { clearProps: "clipPath,x" }); h.classList.add("is-wiped"); }
      });
    });
  }

  /* ---------------- FAQ: plynulé rozbalení a sbalení nativních <details> ----------------
     Obsah (vše za <summary>) se zabalí do .faq-body a animuje se jeho výška + průhlednost.
     Při sbalování zůstává [open], dokud animace nedoběhne (jinak by obsah zmizel hned); třída
     .is-closing otočí plus zpět už na začátku. Bez JS / s reduced-motion zůstává nativní chování. */
  if (!reduceMotion) {
    document.querySelectorAll(".faq details").forEach(function (d) {
      var summary = d.querySelector("summary");
      if (!summary) return;
      var body = document.createElement("div");
      body.className = "faq-body";
      while (summary.nextSibling) body.appendChild(summary.nextSibling);
      d.appendChild(body);
      summary.addEventListener("click", function (e) {
        e.preventDefault();
        gsap.killTweensOf(body);
        if (!d.open) {
          d.classList.remove("is-closing");
          d.open = true;
          gsap.fromTo(body, { height: 0, opacity: 0 }, { height: "auto", opacity: 1, duration: 0.5, ease: "power2.out", clearProps: "height,opacity" });
        } else {
          d.classList.add("is-closing");
          gsap.to(body, {
            height: 0, opacity: 0, duration: 0.38, ease: "power2.inOut",
            onComplete: function () { d.open = false; d.classList.remove("is-closing"); gsap.set(body, { clearProps: "height,opacity" }); }
          });
        }
      });
    });
  }

  /* ---------------- Kroky postupu: číslo naskočí a spojnice se dokreslí ---------------- */
  if (!reduceMotion) {
    gsap.utils.toArray(".step").forEach(function (st) {
      gsap.to(st, {
        "--pop": 1, "--line": 1, duration: 0.9, ease: "back.out(1.6)",
        scrollTrigger: { trigger: st, start: "top 86%", once: true }
      });
    });
  }

  /* ---------------- Schéma "já / agenti" v AI kartě (web.html): spojnice se dokreslí a kroky naskočí, jednou ---------------- */
  if (!reduceMotion) {
    gsap.utils.toArray(".ai-flow").forEach(function (fl) {
      var steps = fl.querySelectorAll(".ai-flow__step");
      var tl = gsap.timeline({ scrollTrigger: { trigger: fl, start: "top 85%", once: true } });
      tl.to(fl, { "--flow": 1, duration: 1.2, ease: "power2.inOut" }, 0)
        .fromTo(steps, { opacity: 0, x: 26 }, { opacity: 1, x: 0, duration: 0.6, ease: "power3.out", stagger: 0.28, clearProps: "transform" }, 0.1); /* transform pryč: nezůstane vrstva navíc (Safari jinak nepřekreslil spodní hranu karty) */
    });
  }

  /* ---------------- Chat agent ↔ já (web.html, agent.log): po úvodním dialogu si zkusíte revizi sami ----------------
     Agent navrhne změnu (zpráva + řádek diffu) a pod oknem jsou dvě tlačítka: "schválit" (commit ✓, další návrh)
     a "přepsat" (agent přepisuje a navrhne znovu). Řádky se píšou stejně jako v úvodu (width + steps), starší
     odjíždějí nahoru (.chat-log má pevnou výšku, aby okno neskákalo). Dekorativní jako ostatní okna
     (aria-hidden, tlačítka tabindex -1); s reduced-motion se nevytváří a zůstane jen hotový dialog. */
  function buildChat(win) {
    var body = win.querySelector(".code-win__body");
    var log = document.createElement("div"); log.className = "chat-log";
    Array.prototype.slice.call(body.querySelectorAll(".code-line")).forEach(function (l) { log.appendChild(l); });
    body.appendChild(log);
    var bar = document.createElement("div"); bar.className = "chat-actions";
    bar.innerHTML = '<button type="button" class="chat-btn chat-btn--ok" tabindex="-1">schválit</button><button type="button" class="chat-btn" tabindex="-1">přepsat</button>';
    body.appendChild(bar);
    win.classList.add("is-live"); /* hned při načtení rezervuje výšku, ať okno při psaní neposkakuje */
    var okBtn = bar.children[0], redoBtn = bar.children[1];
    var agent = function (t) { return '<span class="chat-who chat-agent">agent</span> <span class="tok-punc">›</span> ' + t; };
    var me = function (t) { return '<span class="chat-who chat-me">já</span>    <span class="tok-punc">›</span> ' + t; };
    var props = [
      { msg: "lazy loading fotek, commit?", diff: '+ &lt;img loading="lazy"&gt;', hash: "4d1e9a" },
      { msg: "rychlejší fonty, commit?", diff: "+ font-display: swap;", hash: "b82c07" },
      { msg: "větší tlačítko, commit?", diff: "+ min-height: 44px;", hash: "e5a310" }
    ];
    var idx = 0, busy = true;
    function say(html, cb) {
      var d = document.createElement("div"); d.className = "code-line"; d.innerHTML = html; log.appendChild(d);
      var n = d.textContent.trim().length;
      gsap.from(d, { width: 0, duration: Math.max(0.1, n * 0.005), ease: "steps(" + n + ")", clearProps: "width", onComplete: cb });
      gsap.to(log, { scrollTop: log.scrollHeight, duration: 0.3, overwrite: "auto" });
    }
    function play(items, done) { /* [[html, pauza před řádkem], ...] po řadě, pak done */
      var i = 0;
      (function next() {
        if (i >= items.length) { if (done) done(); return; }
        var it = items[i++];
        gsap.delayedCall((it[1] || 0.15) * 0.6, function () { say(it[0], next); });
      })();
    }
    function propose(revised) {
      bar.classList.add("is-on"); /* tlačítka hned s návrhem, ať je nikdo neprojede; klik platí až po dopsání (busy) */
      var p = props[idx % props.length];
      var items = revised ? [[agent("přepsáno, commit?"), 0.1]]
                          : [[agent(p.msg), 0.1], ['  <span class="tok-ok">' + p.diff + "</span>", 0.05]];
      play(items, function () { busy = false; });
    }
    function answer(items, next) {
      if (busy) return;
      busy = true; bar.classList.remove("is-on");
      if (navigator.vibrate) navigator.vibrate(8);
      play(items, next);
    }
    okBtn.addEventListener("click", function () {
      var p = props[idx % props.length];
      answer([[me('<span class="tok-ok">✓ schváleno</span>'), 0.05], [agent("commit " + p.hash + " ✓"), 0.25]],
        function () { idx++; gsap.delayedCall(0.5, propose, [false]); });
    });
    redoBtn.addEventListener("click", function () {
      answer([[me("ne, přepiš."), 0.05], [agent("rozumím, přepisuju…"), 0.3]],
        function () { gsap.delayedCall(0.45, propose, [true]); });
    });
    return { start: function () { var c = log.querySelector(".code-caret"); if (c) c.remove(); propose(false); } };
  }

  /* ---------------- o-mne.html: tahací řez kód | světlo, uptime, boční značky; vzkaz v konzoli ----------------
     Každý blok je samostatný IIFE a hlídá si, že jeho prvek na stránce je (kromě vzkazu v konzoli). */
  function clampN(v, a, b) { return Math.min(b, Math.max(a, v)); }

  /* Hero okno jiri.js má přes tělo fotku (.hcut) za šikmým řezem 13° (jako v logu), který jde tahat myší i
     prstem (jen vodorovně, svislý scroll zůstává nativní); klepnutí na okno řez posune. Po ~2,4 s řez přijede
     zprava (po ~1,2 s, jakmile je fotka načtená), s reduced-motion je hned na místě. --dx (vodorovný posun řezu = výška·tan13°/2 v % šířky) a --lid
     (výška lišty) se měří z DOM. Dekorativní: aria-hidden, tlačítko tabindex -1. */
  (function () {
    var box = document.getElementById("hcut");
    if (!box) return;
    var bar = box.closest(".code-win").querySelector(".code-win__bar");
    var p = 120, used = false, auto = null, tw = null, drag = false, st = null, offset = 0, MIN = 26, MAX = 94, START = 68;

    function size() {
      box.style.setProperty("--lid", bar.offsetHeight + "px");
      var r = box.getBoundingClientRect();
      if (r.width) box.style.setProperty("--dx", (r.height / r.width * Math.tan(13 * Math.PI / 180) * 50).toFixed(2) + "%");
    }
    function set(v, free) { p = free ? v : clampN(v, MIN, MAX); box.style.setProperty("--p", p + "%"); }
    function pct(e) { var r = box.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 100; }
    function use() {
      if (!used) { used = true; box.classList.add("is-used"); }
      if (auto) { auto.kill(); auto = null; }
      if (tw) { tw.kill(); tw = null; }
    }
    function glide(to) {
      use();
      if (reduceMotion) { set(to); return; }
      var o = { v: p };
      tw = gsap.to(o, { v: clampN(to, MIN, MAX), duration: 0.45, ease: "power3.out", onUpdate: function () { set(o.v); } });
    }

    box.addEventListener("pointerdown", function (e) {
      if (e.button > 0 || p > 100) return;
      use();
      var touch = e.pointerType === "touch";
      st = { x: e.clientX, y: e.clientY, touch: touch, id: e.pointerId, moved: false };
      if (!touch) { drag = true; offset = 0; box.classList.add("is-drag"); try { box.setPointerCapture(e.pointerId); } catch (_) {} set(pct(e)); }
    });
    box.addEventListener("pointermove", function (e) {
      if (!st || e.pointerId !== st.id) return;
      if (!drag && st.touch) {
        var dx = e.clientX - st.x, dy = e.clientY - st.y;
        if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
          drag = true; offset = p - pct(e); box.classList.add("is-drag");
          try { box.setPointerCapture(e.pointerId); } catch (_) {}
        }
      }
      if (drag) { st.moved = true; set(pct(e) + offset); }
    });
    function end(e, cancelled) {
      if (!st || e.pointerId !== st.id) return;
      var tap = !cancelled && st.touch && !st.moved, x = pct(e);
      drag = false; st = null; box.classList.remove("is-drag");
      if (tap) glide(x);
    }
    box.addEventListener("pointerup", function (e) { end(e, false); });
    box.addEventListener("pointercancel", function (e) { end(e, true); });

    size();
    window.addEventListener("resize", size);
    if ("ResizeObserver" in window) new ResizeObserver(size).observe(box);

    function sweep() {
      if (used) return;
      size();
      if (reduceMotion) { set(START); return; }
      var o = { v: p };
      auto = gsap.to(o, { v: START, duration: 1.1, ease: "power3.inOut", onUpdate: function () { set(o.v, true); },
        onComplete: function () { auto = null; box.classList.add("is-hint"); setTimeout(function () { box.classList.remove("is-hint"); }, 5000); } });
    }
    /* fotka přijede hned, jak hero doletí (~1,2 s); kdyby se ještě nenačetla, řez počká, ať nevyjede prázdný */
    var img = box.querySelector("img");
    function whenLoaded(fn) {
      if (!img || img.complete) { fn(); return; }
      img.addEventListener("load", fn, { once: true });
      img.addEventListener("error", fn, { once: true });
    }
    if (reduceMotion) sweep(); else gsap.delayedCall(1.2, function () { whenLoaded(sweep); });
  })();

  /* Stav dostupnosti ("● ONLINE"): Po–Pá 8–17 pražského času = online (tečka pulzuje), jinak offline
     s poznámkou, kdy se ozvu. Elementy [data-status] (.status__dot/.status__txt/.status__note). Bez JS
     zůstanou skryté (.status je visibility:hidden, dokud nedostane .is-set), takže web nikdy netvrdí
     online natvrdo. Blok je ZRCADLENÝ v script.js a page.js. */
  (function () {
    var els = [].slice.call(document.querySelectorAll("[data-status]"));
    if (!els.length) return;
    var fmt;
    try { fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Prague", weekday: "short", hour: "numeric", hourCycle: "h23" }); } catch (e) { return; }
    function apply() {
      var wd = "", h = 0;
      fmt.formatToParts(new Date()).forEach(function (p) { if (p.type === "weekday") wd = p.value; else if (p.type === "hour") h = +p.value; });
      var weekend = wd === "Sat" || wd === "Sun";
      var on = !weekend && h >= 8 && h < 17;
      var note = on ? "ozvu se co nejdřív" : (weekend || (wd === "Fri" && h >= 17) ? "ozvu se v pondělí" : "ozvu se ráno");
      els.forEach(function (el) {
        el.setAttribute("data-state", on ? "on" : "off");
        var t = el.querySelector(".status__txt"), n = el.querySelector(".status__note");
        if (t) t.textContent = on ? "online" : "offline";
        if (n) n.textContent = note;
        el.classList.add("is-set");
      });
    }
    apply();
    setInterval(apply, 60000);
  })();

  /* Uptime: kolik let už to dělám (data-since = začátek). S reduced-motion bez sekund a bez tikání. */
  (function () {
    var vals = [].slice.call(document.querySelectorAll("#uptime .uptime__v"));
    if (!vals.length) return;
    function dim(y, m) { return new Date(y, m + 1, 0).getDate(); }
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function n(v) { return '<span class="n">' + v + "</span>"; }
    function render() {
      var now = new Date();
      vals.forEach(function (el) {
        if (el.hasAttribute("data-coffee")) {   /* káva: šálků od data-coffee × data-per-day za den (vtip, proto „odhad“); mění se jen po šálku, tedy zhruba každých 8 h */
          var c = el.getAttribute("data-coffee").split("-");
          var days = (now - new Date(+c[0], +c[1] - 1, +c[2])) / 86400000;
          var cups = Math.floor(days * (+el.getAttribute("data-per-day") || 3)).toLocaleString("cs-CZ");
          if (el.getAttribute("data-cups") !== cups) {
            el.setAttribute("data-cups", cups);
            el.innerHTML = n(cups) + " šálků <i>(odhad)</i>";
          }
          return;
        }
        var s = el.getAttribute("data-since").split("-");
        var y = now.getFullYear() - (+s[0]), mo = now.getMonth() - (+s[1] - 1), d = now.getDate() - (+s[2]);
        if (d < 0) { mo--; d += dim(now.getFullYear(), now.getMonth() - 1); }
        if (mo < 0) { y--; mo += 12; }
        var html = n(y) + " let <i>·</i> " + n(mo) + " měs <i>·</i> " + n(d) + " d";
        if (!reduceMotion) html += ' <span class="clk"><i>·</i> <span class="t">' + pad(now.getHours()) + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds()) + "</span></span>";
        el.innerHTML = html;
      });
    }
    render();
    if (!reduceMotion) setInterval(render, 1000);
  })();

  /* „Moje cesta“ jako git graf (#gg): linky větví se kreslí podle scrollu (jen přibývají), commit jde rozbalit,
     [weby]/[foto] zvýrazní větev a [git merge foto] větve stáhne k sobě, ohlásí konflikt a pustí je zpátky.
     Souřadnice se měří přes offsetTop (neovlivní je transformace .reveal); větev foto odbočuje pod úhlem 13°. */
  (function () {
    var gg = document.getElementById("gg");
    if (!gg) return;
    var body = gg.querySelector(".gg__body"), svg = gg.querySelector(".gg__svg");
    var pW = gg.querySelector(".gg__path--weby"), pF = gg.querySelector(".gg__path--foto");
    var rows = [].slice.call(gg.querySelectorAll(".gg__row")), head = gg.querySelector(".gg__head");
    var fotoRow = gg.querySelector('.gg__row[data-b="foto"]');
    var dots = [].slice.call(gg.querySelectorAll(".gg__dot"));
    var XW = 44, XF = 14, RUN = (XW - XF) / Math.tan(13 * Math.PI / 180);
    var merge = { p: 0 }, drawn = { h: reduceMotion ? 1e5 : 0 }, reach = drawn.h;

    function y(row) { return row.offsetTop + 11; }
    function paint() {
      svg.style.clipPath = "inset(-20px -20px " + Math.max(body.offsetHeight - drawn.h, 0) + "px -20px)";
      dots.forEach(function (d) { d.classList.toggle("on", drawn.h >= y(d.closest(".gg__row")) - 4); });
    }
    function layout() {
      var xf = XF + (XW - XF) * merge.p;
      body.style.setProperty("--xf", xf + "px");
      var first = y(rows[0]), foto = y(fotoRow), end = y(head);
      pW.setAttribute("d", "M" + XW + " " + first + "V" + end);
      pF.setAttribute("d", "M" + XW + " " + Math.max(first + 16, foto - RUN) + "L" + xf + " " + foto + "V" + end);
      paint();
    }
    function grow() {
      if (reduceMotion) return;
      var want = Math.min(window.innerHeight * 0.72 - body.getBoundingClientRect().top, body.offsetHeight);
      if (want <= reach) return;
      reach = want;
      gsap.to(drawn, { h: reach, duration: 0.9, ease: "power2.out", overwrite: true, onUpdate: paint });
    }
    window.addEventListener("scroll", grow, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(function () { layout(); grow(); }).observe(body);
    layout();
    grow();

    gg.addEventListener("click", function (e) {
      var b = e.target.closest(".gg__show, button.gg__dot");
      if (!b) return;
      var row = b.closest(".gg__row"), open = row.classList.toggle("is-open"), show = row.querySelector(".gg__show");
      show.setAttribute("aria-expanded", open);
      row.querySelector("button.gg__dot").setAttribute("aria-expanded", open);
      show.textContent = open ? "[zavřít]" : "[git show]";
      setTimeout(function () { ScrollTrigger.refresh(); }, 450);
    });

    var legend = [].slice.call(gg.querySelectorAll(".gg__legend button")), pinned = "";
    function focusBranch(b) { if (b) gg.setAttribute("data-show", b); else gg.removeAttribute("data-show"); }
    legend.forEach(function (b) {
      var name = b.getAttribute("data-focus");
      b.addEventListener("mouseenter", function () { focusBranch(name); });
      b.addEventListener("mouseleave", function () { focusBranch(pinned); });
      b.addEventListener("click", function () {
        pinned = pinned === name ? "" : name;
        legend.forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-focus") === pinned); });
        focusBranch(pinned);
      });
    });

    var btn = gg.querySelector(".gg__merge"), term = gg.querySelector(".gg__term"), tries = 0;
    var runs = [
      { cmd: "git merge foto", reach: 0.82, out: [["", "Auto-merging jiri.js"], ["err", "CONFLICT (content): obojí mě baví."], ["", "<<<<<<< weby"], ["", "======="], ["", ">>>>>>> foto"], ["ok", "Automatic merge failed. Nechávám obě větve."]] },
      { cmd: "git merge foto --no-ff", reach: 0.9, out: [["", "Auto-merging jiri.js"], ["err", "CONFLICT (content): pořád mě baví obojí."], ["ok", "Automatic merge failed. Nechávám obě větve."]] },
      { cmd: "git push --force", reach: 1, out: [["err", "remote: rejected (obě větve jsou chráněné)"], ["ok", "Tak jo, žijou si dál vedle sebe."]] }
    ];
    function line(cls, text) { var d = document.createElement("div"); d.className = cls; d.textContent = text; term.appendChild(d); }
    function done() {
      btn.disabled = false;
      btn.textContent = "[" + runs[Math.min(tries, runs.length - 1)].cmd + "]";
      ScrollTrigger.refresh();
    }
    btn.addEventListener("click", function () {
      var r = runs[Math.min(tries, runs.length - 1)];
      tries++;
      btn.disabled = true;
      term.textContent = "";
      line("cmd", "$ " + r.cmd);
      if (reduceMotion) { r.out.forEach(function (o) { line(o[0], o[1]); }); done(); return; }
      var tl = gsap.timeline({ onComplete: done });
      tl.to(merge, { p: r.reach, duration: 0.9, ease: "power3.in", onUpdate: layout }, 0.2)
        .add(function () { body.classList.add("is-clash"); if (navigator.vibrate) navigator.vibrate(30); })
        .to(body, { keyframes: { x: [0, -9, 8, -6, 5, -3, 0] }, duration: 0.45, ease: "none" })
        .add(function () { body.classList.remove("is-clash"); })
        .to(merge, { p: 0, duration: 1.1, ease: "elastic.out(1, .35)", onUpdate: layout });
      r.out.forEach(function (o, i) { tl.add(function () { line(o[0], o[1]); }, 1.15 + i * 0.22); });
    });
  })();

  /* Boční šikmé značky sekcí: aktivní = poslední sekce, jejíž vršek je nad 45 % výšky okna; vidět jen
     od první po poslední sekci. Kliknutí řeší obecná obsluha kotev výše. */
  (function () {
    var nav = document.getElementById("secIndex");
    if (!nav) return;
    var links = [].slice.call(nav.querySelectorAll("a"));
    var secs = links.map(function (a) { return document.querySelector(a.getAttribute("href")); });
    var ticking = false;
    function upd() {
      ticking = false;
      var vh = window.innerHeight, on = -1;
      secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top <= vh * 0.45) on = i; });
      links.forEach(function (a, i) { a.classList.toggle("is-on", i === on); });
      var first = secs[0].getBoundingClientRect(), last = secs[secs.length - 1].getBoundingClientRect();
      nav.classList.toggle("is-show", first.top < vh * 0.6 && last.bottom > vh * 0.4);
    }
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
    window.addEventListener("resize", upd);
    upd();
  })();

  /* foceni.html, "Proč to dělám": portrét (.focus-demo, sticky vpravo vedle textu), který jde zaostřit klikem/klepnutím.
     Výchozí stav je nedotčený originál; klik sevře ostrý kruh na starém místě, přeskočí na nové a znovu se rozšíří
     ("hledání zaostření"), políčko autofokusu se přesune za ním. Nápověda se ukáže, když okno přijede do záběru,
     a zmizí po prvním použití. S reduced-motion se kruh a políčko přepnou bez animace. Dekorativní (aria-hidden). */
  (function () {
    var foto = document.querySelector(".focus-demo");
    if (!foto) return;
    var focus = foto.querySelector(".vf-focus"), flash = foto.querySelector(".vf-flash"), hint = foto.querySelector(".vf-caption");
    var mouse = window.matchMedia("(hover:hover) and (pointer:fine)").matches;
    var R_ALL = 1200, R_FOCUS = 170, FX = 44, FY = 42; /* R_ALL = maska přes celou fotku (originál), R_FOCUS = ostrý kruh po kliknutí */
    var tl = null, used = false;
    hint.textContent = mouse ? "klikni a zaostři" : "klepni a zaostři";
    gsap.set(foto, { "--fx": FX, "--fy": FY, "--r": R_ALL });

    function hideHint() { gsap.to(hint, { opacity: 0, duration: 0.4, overwrite: true }); }
    function focusAt(fx, fy) {
      if (tl) tl.kill();
      if (reduceMotion) {
        gsap.set(foto, { "--fx": fx, "--fy": fy, "--r": R_FOCUS });
        gsap.set(focus, { left: fx + "%", top: fy + "%" });
        return;
      }
      tl = gsap.timeline();
      tl.to(foto, { "--r": 55, duration: 0.18, ease: "power2.in" })
        .set(foto, { "--fx": fx, "--fy": fy })
        .to(foto, { "--r": R_FOCUS, duration: 0.55, ease: "power2.out" });
      gsap.to(focus, { left: fx + "%", top: fy + "%", duration: 0.45, delay: 0.1, ease: "back.out(1.6)", overwrite: "auto" });
      gsap.fromTo(focus, { scale: 1.5, opacity: 0.5 }, { scale: 1, opacity: 1, duration: 0.35, delay: 0.1, ease: "power3.out" });
    }
    foto.addEventListener("click", function (e) {
      var r = foto.getBoundingClientRect();
      focusAt(clampN((e.clientX - r.left) / r.width * 100, 10, 90), clampN((e.clientY - r.top) / r.height * 100, 24, 68));
      if (navigator.vibrate) navigator.vibrate(8);
      used = true; hideHint();
    });

    ScrollTrigger.create({ trigger: foto, start: "top 75%", once: true, onEnter: function () {
      if (reduceMotion) { if (!used) gsap.set(hint, { opacity: 1 }); return; }
      gsap.fromTo(flash, { opacity: 0.5 }, { opacity: 0, duration: 0.5, ease: "power2.out" });
      gsap.fromTo(focus, { scale: 1.7, opacity: 0.4 }, { scale: 1, opacity: 1, duration: 0.45, ease: "power3.out", delay: 0.1 });
      if (used) return;
      gsap.fromTo(hint, { opacity: 0 }, { opacity: 1, duration: 0.5, delay: 0.9 });
      gsap.to(hint, { opacity: 0, duration: 0.5, delay: 6.5 });
    } });
  })();

  /* Patička: obrysové příjmení se prosvětluje okolo kurzoru (jako .sub-ghost v hero; jen myš, bez reduced-motion).
     Proměnné se píšou jen na .footer-ghost, ne na :root. Styl: konec style.css. Zrcadleno v script.js. */
  (function () {
    var ghost = document.querySelector(".footer-ghost"), foot = document.querySelector("footer");
    if (!ghost || !foot || reduceMotion || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    ghost.setAttribute("data-text", ghost.textContent.trim());
    foot.addEventListener("mousemove", function (e) {
      var r = ghost.getBoundingClientRect();
      ghost.style.setProperty("--gx", (e.clientX - r.left) + "px");
      ghost.style.setProperty("--gy", (e.clientY - r.top) + "px");
    });
    foot.addEventListener("mouseleave", function () {
      ghost.style.setProperty("--gx", "-999px");
      ghost.style.setProperty("--gy", "-999px");
    });
  })();

  /* Vzkaz v konzoli pro ty, kdo otevřou devtools (všechny podstránky). */
  try {
    console.log("%c</>", "color:#0ef;font-size:34px;font-weight:800;font-family:monospace");
    console.log("%cKoukáš pod kapotu? Bez frameworku, jen HTML, CSS a JS. Pokud hledáš někoho, kdo to dotáhne, napiš mi: info@jirikratochvil.eu", "color:#0ac8e0;font-size:12px");
  } catch (_) {}

  /* ---------------- Hledané dotazy (marketing.html): vyřazování zbytečných dotazů ----------------
     S JS a pohybem začíná okno "nevytříděné" (všechny dotazy ✓) a po dopsání lze klepnutím/kliknutím dotaz vyřadit
     (✕, přeškrtnutý) nebo vrátit. Ukazatel dole = kolik dotazů je zařazených správně (zbytečné = [data-bad]);
     při 6/6 poznámka "hotovo". Bez JS / s reduced-motion zůstane hotový stav z HTML (3× ✓, 3× ✕). */
  function buildQueries(win) {
    var lines = Array.prototype.slice.call(win.querySelectorAll(".q-line"));
    var note = win.querySelector(".q-note .tok-comment");
    var mouse = window.matchMedia("(hover:hover) and (pointer:fine)").matches;
    var hint = mouse ? "// klikni na zbytečné dotazy" : "// klepni na zbytečné dotazy";
    var meter = document.createElement("div"); meter.className = "q-meter";
    meter.innerHTML = '<span class="q-meter-bar"><i></i></span><span class="q-meter-txt"></span>';
    win.querySelector(".code-win__body").appendChild(meter);
    var fill = meter.querySelector("i"), txt = meter.querySelector(".q-meter-txt");
    var setLine = function (l, yes) {
      l.classList.toggle("q-yes", yes); l.classList.toggle("q-no", !yes);
      l.querySelector(".q-mark").textContent = yes ? "✓" : "✕";
    };
    lines.forEach(function (l) { setLine(l, true); }); /* začátek: nic nevyřazeno */
    var acted = false;
    var sync = function () {
      var ok = lines.filter(function (l) { return l.hasAttribute("data-bad") === l.classList.contains("q-no"); }).length;
      var done = ok === lines.length;
      gsap.to(fill, { scaleX: ok / lines.length, duration: 0.3, ease: "power2.out", overwrite: "auto" });
      txt.textContent = done ? "jen správné dotazy ✓" : "správné dotazy " + ok + "/" + lines.length;
      win.classList.toggle("is-solved", done);
      note.textContent = done ? "// hotovo, přehled je jasný" : (acted ? "// zbytečné vyřazuju" : hint);
    };
    gsap.set(fill, { scaleX: 0 });
    win.addEventListener("click", function (e) {
      var l = e.target.closest(".q-line");
      if (!l || !win.classList.contains("is-ready")) return;
      acted = true;
      setLine(l, l.classList.contains("q-no"));
      gsap.fromTo(l.querySelector(".q-mark"), { scale: 1.8 }, { scale: 1, duration: 0.25, ease: "back.out(3)" });
      if (navigator.vibrate) navigator.vibrate(8);
      sync();
    });
    return { ready: function () { win.classList.add("is-ready"); sync(); } };
  }

  /* ---------------- Dekorativní okna s kódem (web.html): řádky se jednou "napíšou" ----------------
     Řádky mají v CSS width: fit-content, takže gsap.from(width: 0) píše přesně do konce textu
     (steps = počet znaků, jako na úvodní stránce). Po doběhnutí se inline width smaže. data-gap
     na řádku = pauza před ním (střídání mluvčích v chatu). Bez animací vidět hotový text. */
  if (!reduceMotion) {
    gsap.utils.toArray("[data-type-code]").forEach(function (win) {
      var tl = gsap.timeline({ scrollTrigger: { trigger: win, start: win.classList.contains("code-win--aside") ? "top 60%" : (win.classList.contains("code-win--chat") ? "top 95%" : "top 85%"), once: true } });
      var qs = win.querySelector(".q-line") ? buildQueries(win) : null;
      if (qs) tl.eventCallback("onComplete", qs.ready);
      if (win.classList.contains("code-win--chat")) {
        var chat = buildChat(win);
        tl.eventCallback("onComplete", function () { gsap.delayedCall(0.1, chat.start); });
      }
      var first = true, k = win.classList.contains("code-win--chat") ? 0.12 : (win.querySelector(".q-line") ? 0.3 : (parseFloat(win.getAttribute("data-type-speed")) || 1)); /* chat a dotazy píšou rychleji: čeká se na interakci */
      win.querySelectorAll(".code-line").forEach(function (line) {
        var n = line.textContent.trim().length;
        if (!n) return;
        var gap = (first ? parseFloat(win.getAttribute("data-type-delay") || "0.5") : parseFloat(line.getAttribute("data-gap") || "0.15")) * k;
        first = false;
        tl.from(line, { width: 0, duration: Math.max(0.3 * k, n * 0.032 * k), ease: "steps(" + n + ")", clearProps: "width" }, ">+" + gap);
      });
    });
  }

  /* ---------------- Okna u postupu: stavěný web (web), kampaň (marketing), hledáček (fotografie) ----------------
     Na širokém displeji (>=1200 px) je okno sticky vedle kroků, takže se posouvá po jednotlivých krocích
     (#postup-1..N, scroll dojede ke kroku -> show(i)). Pod 1200 px je ale okno až POD seznamem kroků: než
     k němu scroll dojede, všechny kroky by už byly projeté a animace hotová. Tam ji proto spouští samotné
     okno: jakmile se objeví, přehraje se sekvence show(0..n-1) po `gap` sekundách. Obě cesty jsou
     zaregistrované a rozhoduje se až při spuštění (podle šířky), guard `now` brání dvojímu přehrání. */
  var wideMq = window.matchMedia("(min-width: 1200px)");
  function stepsWithWindow(winEl, n, gap, show) {
    var now = -1, calls = [];
    function go(i) { if (i > now) { now = i; show(i); } }
    for (var i = 0; i < n; i++) {
      (function (i) {
        var st = document.getElementById("postup-" + (i + 1));
        if (!st) return;
        ScrollTrigger.create({ trigger: st, start: "top 72%", onEnter: function () { if (wideMq.matches) go(i); } });
      })(i);
    }
    ScrollTrigger.create({
      trigger: winEl, start: "top 78%", once: true,
      onEnter: function () {
        if (wideMq.matches) return;
        for (var i = 0; i < n; i++) calls.push(gsap.delayedCall(0.35 + i * gap, go, [i]));
      }
    });
    /* ruční převzetí (hledáček): zruší zbytek časované sekvence, ať nepřebije kroky, které uživatel zvolil sám */
    return { cancel: function () { calls.forEach(function (c) { c.kill(); }); now = n; } };
  }

  /* Čtecí linka a štítky u kroků (web i marketing): n = poslední krok, jehož začátek je nad linkou na 72 % výšky okna.
     Štítky [ ] čeká / [běží] / [hotovo ✓] se vkládají do nadpisů kroků jen jednou (druhé volání nic nedělá),
     poslední krok nikdy nedoběhne ([běží dál]). Platí na všech šířkách, řídí je jen scroll, aria-hidden. */
  var stepEls = null, stepTagEls = null, stepTagN = -2;
  function stepList() {
    return stepEls || (stepEls = [1, 2, 3, 4, 5].map(function (i) { return document.getElementById("postup-" + i); }));
  }
  function readStep() {
    var n = 0;
    stepList().forEach(function (s, i) { if (s && s.getBoundingClientRect().top < window.innerHeight * 0.72) n = i + 1; });
    return n;
  }
  function stepTags() {
    if (stepTagEls) return;
    stepTagEls = stepList().map(function (s) {
      var h = s && s.querySelector("h3");
      if (!h) return null;
      var t = document.createElement("span");
      t.className = "st-tag";
      t.setAttribute("aria-hidden", "true");
      h.appendChild(t);
      return t;
    });
    function sync() {
      var n = readStep();
      if (n === stepTagN) return;
      stepTagN = n;
      stepTagEls.forEach(function (t, i) {
        if (!t) return;
        var run = i + 1 === n, done = i + 1 < n;
        t.className = "st-tag" + (run ? " is-run" : done ? " is-done" : "");
        t.textContent = run ? (i === 4 ? "[běží dál]" : "[běží]") : done ? "[hotovo ✓]" : "[ ]";
      });
    }
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    sync();
  }

  /* Stavěný web u kroků (web.html, #sb): okno s ukázkovým webem se skládá po krocích (lístečky -> kostra -> barvy ->
     obsah a kód -> spuštění -> úpravy). Stav je jen sada tříd g1..g5, všechno ostatní dělá CSS. Od 1200 px ho řídí scroll
     (čtecí linka na 72 % výšky okna, oběma směry), pod 1200 px je okno až pod kroky a přehraje se samo, jakmile je vidět
     celé. Klik/klepnutí = další krok. Po pátém kroku přibývají drobné úpravy (nejvýš čtyři, jen když je okno vidět).
     Tentýž blok přidává k nadpisům kroků štítky [ ] / [běží] / [hotovo ✓] (poslední zůstává [běží dál]). */
  (function () {
    var sb = document.getElementById("sb");
    if (!sb) return;
    var reduce = reduceMotion;
    var chip = sb.querySelector(".sb-chip"), commit = sb.querySelector(".sb-commit");
    var labels = ["prázdno", "zadání", "návrh", "vývoj", "online", "v1.1"];
    var log = [
      '<span class="tok-comment">// klepni a projdi kroky</span>',
      '<span class="tok-kw">a3f9c2</span> <span class="tok-fn">zadání:</span> jasný rozsah',
      '<span class="tok-kw">7be0d1</span> <span class="tok-fn">návrh:</span> ještě o pixel',
      '<span class="tok-kw">91c44a</span> <span class="tok-fn">vývoj:</span> čtu každý diff',
      '<span class="tok-kw">d00dfe</span> <span class="tok-fn">spuštění:</span> bez paniky',
      '<span class="tok-kw">5c2e8b</span> <span class="tok-fn">péče:</span> web žije dál'
    ];
    var wide = wideMq;
    var cur = -1, manual = false, lastN = -1, calls = [];
    var newStrip = sb.querySelector(".sb-new");
    var msgs = ["rychlejší košík", "nový banner", "opravený formulář", "lepší kontrast"];
    var tick = 0, loopCall = null;
    function hint() { return !wide.matches ? ' <span class="tok-comment">↻ klepni</span>' : ""; }
    function hash() { return Math.random().toString(16).slice(2, 8); }
    function stopLoop() { if (loopCall) { loopCall.kill(); loopCall = null; } }
    /* po spuštění web žije dál: každých pár vteřin drobná úprava a vyšší verze (nejvýš čtyři, jen když je okno vidět) */
    function startLoop() {
      stopLoop();
      if (reduce || tick >= msgs.length) return;
      loopCall = gsap.delayedCall(4.5, function () {
        if (cur !== 5) return;
        var r = sb.getBoundingClientRect();
        if (r.bottom > 0 && r.top < window.innerHeight && !document.hidden) {
          var m = msgs[tick++];
          chip.textContent = "[v1." + (tick + 1) + "]";
          commit.innerHTML = '<span class="tok-kw">' + hash() + '</span> <span class="tok-fn">péče:</span> ' + m + hint();
          newStrip.textContent = "+ " + m;
          sb.classList.add("is-tick");
          gsap.delayedCall(0.95, function () { sb.classList.remove("is-tick"); });
        }
        startLoop();
      });
    }
    function set(n) {
      if (n === cur) return;
      cur = n;
      for (var k = 1; k <= 5; k++) sb.classList.toggle("g" + k, n >= k);
      chip.textContent = "[" + labels[n] + "]";
      /* mimo široký displej se po doběhnutí hodí připomenout, že jde okno přehrát znovu */
      commit.innerHTML = log[n] + (n === 5 ? hint() : "");
      stopLoop();
      if (n !== 5) { tick = 0; newStrip.textContent = "+ novinka"; }
      else startLoop();
    }
    stepTags();

    set(0);
    if (reduce) { set(5); return; }

    function sync() {
      if (!wide.matches) return;
      var n = readStep();
      if (n !== lastN) { lastN = n; manual = false; set(n); }
    }
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    sync();

    /* pod 1200 px je okno až pod seznamem kroků: přehraje se samo, jakmile se objeví */
    var times = [0.3, 1.4, 3.5, 5.2, 6.8];
    ScrollTrigger.create({
      trigger: sb, start: "top 55%", once: true, /* až je okno vidět celé, jinak by začátek proběhl mimo obrazovku */
      onEnter: function () {
        if (wide.matches) return;
        times.forEach(function (t, i) { calls.push(gsap.delayedCall(t, function () { if (!manual) set(i + 1); })); });
      }
    });

    sb.addEventListener("click", function () {
      manual = true;
      calls.forEach(function (c) { c.kill(); });
      set(cur >= 5 ? 1 : cur + 1);
    });
  })();

  /* Kampaň u kroků (marketing.html, #cm): okno se skládá po krocích (cíl -> měření -> kampaně -> ladění -> přehled), pak každý týden
     drobná úprava (nejvýš čtyři, jen když je okno vidět). Chování stejné jako stavěný web: od 1200 px řídí scroll (čtecí linka 72 %),
     níže se přehraje samo, jakmile je vidět celé; klik/klepnutí = další krok. Štítky u kroků přidává stepTags(). */
(function () {
  var cm = document.getElementById("cm");
  if (!cm) return;
  var reduce = reduceMotion;
  var wide = wideMq;
  var chip = cm.querySelector(".cm-chip"), log = cm.querySelector(".cm-log"), now = cm.querySelector(".cm-now");
  var labels = ["prázdno", "cíl", "měření", "kampaně", "ladění", "týden 4"];
  var nowTxt = ["", "cíl 90 Kč", "cíl 90 Kč", "cíl 90 Kč", "teď 99 Kč", "teď 83 Kč"];
  var logs = [
    '<span class="tok-comment">// klepni a projdi kroky</span>',
    '<span class="tok-fn">cíl:</span> objednávka do 90 Kč',
    '<span class="tok-fn">měření:</span> konverze zapnuty',
    '<span class="tok-fn">kampaně:</span> tři skupiny',
    '<span class="tok-fn">ladění:</span> klíčová slova upravena',
    '<span class="tok-fn">přehled:</span> pod cílem ✓'
  ];
  var ticks = [
    { m: "vyřazeno 3 dotazy", v: 80 },
    { m: "nabídky −8 %", v: 77 },
    { m: "nový inzerát", v: 75 },
    { m: "rozpočet → Shopping", v: 73 }
  ];
  var cur = -1, manual = false, lastN = -1, calls = [], tick = 0, loopCall = null;
  function hint() { return !wide.matches ? ' <span class="tok-comment">↻ klepni</span>' : ""; }
  function stopLoop() { if (loopCall) { loopCall.kill(); loopCall = null; } }
  function setT(n) { for (var k = 1; k <= 4; k++) cm.classList.toggle("t" + k, n >= k); }
  function startLoop() {
    stopLoop();
    if (reduce || tick >= ticks.length) return;
    loopCall = gsap.delayedCall(4.5, function () {
      if (cur !== 5) return;
      var r = cm.getBoundingClientRect();
      if (r.bottom > 0 && r.top < window.innerHeight && !document.hidden) {
        var t = ticks[tick++];
        setT(tick);
        chip.textContent = "[týden " + (4 + tick) + "]";
        now.textContent = "teď " + t.v + " Kč";
        log.innerHTML = '<span class="tok-fn">týden ' + (4 + tick) + ':</span> ' + t.m + (tick === ticks.length ? hint() : "");
        cm.classList.add("is-tick");
        gsap.delayedCall(0.95, function () { cm.classList.remove("is-tick"); });
      }
      startLoop();
    });
  }
  function set(n) {
    if (n === cur) return;
    cur = n;
    for (var k = 1; k <= 5; k++) cm.classList.toggle("g" + k, n >= k);
    stopLoop(); tick = 0; setT(0);
    chip.textContent = "[" + labels[n] + "]";
    now.textContent = nowTxt[n];
    log.innerHTML = logs[n] + (n === 5 ? hint() : "");
    if (n === 5) startLoop();
  }
  stepTags();

  set(0);
  if (reduce) { set(5); return; }
  function sync() {
    if (!wide.matches) return;
    var n = readStep();
    if (n !== lastN) { lastN = n; manual = false; set(n); }
  }
  window.addEventListener("scroll", sync, { passive: true });
  window.addEventListener("resize", sync);
  sync();
  /* pod 1200 px je okno až pod seznamem kroků: přehraje se samo, jakmile je vidět celé */
  var times = [0.3, 1.3, 2.6, 3.9, 5.6];
  ScrollTrigger.create({
    trigger: cm, start: "top 55%", once: true,
    onEnter: function () {
      if (wide.matches) return;
      times.forEach(function (t, i) { calls.push(gsap.delayedCall(t, function () { if (!manual) set(i + 1); })); });
    }
  });
  cm.addEventListener("click", function () {
    manual = true;
    calls.forEach(function (c) { c.kill(); });
    set(cur >= 5 ? 1 : cur + 1);
  });
})();

  /* ---------------- Galerie: fotky se při odkrytí "vyvolají" (rozmazané a ztlumené → ostré) ----------------
     Jen filter na <img> (ne transform: ten má CSS transition pro hover). Na mobilu bez blur, ať to
     nezatěžuje GPU; po doběhnutí se filter smaže. */
  if (!reduceMotion) {
    var devFrom = isMobile ? "brightness(0.55) saturate(0.6)" : "blur(14px) brightness(0.55) saturate(0.6)";
    gsap.utils.toArray(".photo-gallery figure").forEach(function (fig) {
      var img = fig.querySelector("img");
      if (!img) return;
      gsap.set(img, { filter: devFrom });
      ScrollTrigger.create({
        trigger: fig, start: "top 90%", once: true,
        onEnter: function () {
          gsap.to(img, { filter: isMobile ? "brightness(1) saturate(1)" : "blur(0px) brightness(1) saturate(1)", duration: 1.4, delay: 0.15, ease: "power2.out", clearProps: "filter" });
        }
      });
    });
  }

  /* ---------------- Hledáček u postupu (foceni.html): počítadlo snímků, popisek, expozice, záblesk ----------------
     V HTML je hotový stav (5/5), takže bez JS / s reduced-motion zůstane vidět; tady se vrátí na začátek
     a postupuje, jak scroll dojíždí ke krokům (#postup-1..5). */
  var vf = document.querySelector("#postup .viewfinder"); /* ne ten zaostřovací nahoře v "Proč to dělám" (.focus-demo) */
  if (vf && !reduceMotion) {
    var vfCount = vf.querySelector(".vf-count"), vfCap = vf.querySelector(".vf-caption"),
        vfF = vf.querySelector(".vf-f"), vfS = vf.querySelector(".vf-s"), vfISO = vf.querySelector(".vf-iso"),
        vfFlash = vf.querySelector(".vf-flash"), vfFocus = vf.querySelector(".vf-focus");
    var vfSteps = [
      { cap: "káva a pokec", f: "f/2.8", s: "1/125", iso: "ISO 200", ev: -1, blur: 10 },
      { cap: "kde je hezké světlo?", f: "f/2.0", s: "1/200", iso: "ISO 160", ev: -0.5, blur: 5 },
      { cap: "nehlídej se, jen buď", f: "f/1.8", s: "1/250", iso: "ISO 100", ev: 0, blur: 0 },
      { cap: "vyberu jen ty nejlepší", f: "f/1.8", s: "1/250", iso: "ISO 100", ev: 0.3, blur: 0 },
      { cap: "hotovo, pochlub se", f: "f/1.8", s: "1/250", iso: "ISO 100", ev: 0, blur: 0 }
    ];
    var vfLastFlash = -1;
    /* Vrstvy hledáčku podle kroku (data-s = 0..5 na hledáčku, vzhled řeší CSS .vfx): 2 slunce na zlatou hodinu, 3 čítač snímků,
       4 kontaktní arch (vyřazené se ztlumí, tři dostanou hvězdu), 5 formáty předání a srdíčka, která se po pár vteřinách zvedají.
       Čísla jsou ukázková. Bez JS / s omezeným pohybem zůstává v HTML hotový stav (krok 5). */
    var vfMode = vf.querySelector(".vf-mode"), vfTxt = vf.querySelector(".vfx-txt");
    var vfModes = ["portrét", "domluva", "místo", "focení", "výběr", "předáno"], vfLikes = [12, 31, 48, 64];
    var vfLayerN = -1, vfShots = { v: 0 }, vfShotTw = null, vfLikeCall = null;
    var vfSay = function (t) { vfTxt.textContent = t; vfTxt.classList.remove("pop"); void vfTxt.offsetWidth; vfTxt.classList.add("pop"); };
    var vfLikeLoop = function (i) {
      vfLikeCall = gsap.delayedCall(3, function () {
        var r = vf.getBoundingClientRect();
        if (r.bottom > 0 && r.top < window.innerHeight && !document.hidden) vfSay("♥ " + vfLikes[++i]);
        if (i < vfLikes.length - 1) vfLikeLoop(i);
      });
    };
    var vfLayers = function (n) {
      if (!vfTxt || n === vfLayerN) return;
      vfLayerN = n;
      if (vfShotTw) { vfShotTw.kill(); vfShotTw = null; }
      if (vfLikeCall) { vfLikeCall.kill(); vfLikeCall = null; }
      vf.setAttribute("data-s", n);
      if (vfMode) vfMode.textContent = vfModes[n];
      if (n === 2) vfSay("18:40");
      else if (n === 3) {
        vfSay("0 snímků"); vfShots.v = 0;
        vfShotTw = gsap.to(vfShots, { v: 127, duration: 1.5, delay: 0.3, ease: "power2.out", onUpdate: function () { vfTxt.textContent = Math.round(vfShots.v) + " snímků"; } });
      }
      else if (n === 4) vfSay("★ 3 z 127");
      else if (n === 5) { vfSay("♥ " + vfLikes[0]); vfLikeLoop(0); }
    };
    var vfCur = -1, vfBtn = null, vfHint = null, vfActed = false;
    var vfMouse = window.matchMedia("(hover:hover) and (pointer:fine)").matches;
    var vfHintSync = function () { /* nápověda: "klepni" dokud uživatel nezačal ovládat sám, na 5/5 vždy "znovu" */
      if (!vfHint) return;
      var last = vfCur === vfSteps.length - 1;
      vfHint.textContent = last ? "znovu" : (vfMouse ? "klikni" : "klepni");
      vfHint.classList.toggle("is-off", vfActed && !last);
    };
    var vfReturn = null, vfShot = null;
    var vfShow = function (i, keep) {
      var d = vfSteps[i];
      vfCur = i;
      if (vfBtn) vfBtn.classList.toggle("is-last", i === vfSteps.length - 1);
      vfHintSync();
      if (vfReturn) { vfReturn.kill(); vfReturn = null; }
      if (vfFocus) { /* nový snímek = ostření zpět na obličej; po klepnutí až po záblesku, ať je vidět, kam se zaostřilo */
        if (keep) vfReturn = gsap.to(vfFocus, { x: 0, y: 0, duration: 0.5, delay: 0.9, ease: "power2.inOut", overwrite: "auto" });
        else gsap.to(vfFocus, { x: 0, y: 0, duration: 0.4, ease: "power2.out", overwrite: "auto" });
      }
      vfCount.textContent = (i + 1) + "/" + vfSteps.length;
      vfLayers(i + 1);
      vfCap.textContent = d.cap; vfF.textContent = d.f; vfS.textContent = d.s; vfISO.textContent = d.iso;
      gsap.fromTo([vfCount, vfCap, vfF, vfS, vfISO], { opacity: 0.2 }, { opacity: 1, duration: 0.45, ease: "power1.out" });
      gsap.to(vf, { "--ev": d.ev, "--blur": d.blur, duration: 0.8, ease: "power2.inOut", overwrite: "auto" }); /* fotka se zaostřuje a dostává správnou expozici */
      if (keep) gsap.fromTo(vfFocus, { scale: 1.3, opacity: 1 }, { scale: 1, duration: 0.35, ease: "power3.out", overwrite: false }); /* zaostření "sedne" */
      else gsap.fromTo(vfFocus, { scale: 1.6, opacity: 0.4 }, { scale: 1, opacity: 1, duration: 0.4, ease: "power3.out" });
      if (gsap.ticker.time - vfLastFlash > 0.35) { /* při skoku přes víc kroků nezáblesknout pětkrát */
        vfLastFlash = gsap.ticker.time;
        gsap.fromTo(vfFlash, { opacity: 0.5 }, { opacity: 0, duration: 0.5, ease: "power2.out" });
      }
    };
    /* počáteční stav: nic nevyfoceno, expozice "hledá" */
    vfCount.textContent = "0/" + vfSteps.length; vfCap.textContent = "připraveno";
    vfLayers(0);
    vfF.textContent = "f/2.8"; vfS.textContent = "1/125"; vfISO.textContent = "ISO 200";
    gsap.set(vf, { "--ev": -1.4, "--blur": 12 }); /* na začátku rozostřená a podexponovaná fotka */
    var vfSeq = stepsWithWindow(vf, vfSteps.length, 2.2, vfShow); /* pod 1200 px časovaně: 2,2 s na krok, ať stihne slunce, čítač i vyřazení v arch */
    /* Spoušť (všude): sekvence doběhne sama (pod 1200 px časovaně, nad ním podle scrollu), pak ji klepnutí na
       spoušť posouvá po snímcích; po 5/5 je z ní "znovu" a vrátí hledáček na začátek. Ruční zásah (spoušť / tah)
       přebírá řízení: vfSeq.cancel() vypne i krokování scrollem, ať ho scroll nepřebije. */
    vfBtn = document.createElement("button");
    vfBtn.type = "button"; vfBtn.className = "vf-shutter"; vfBtn.tabIndex = -1;
    vfBtn.innerHTML = '<i class="vf-shutter-dot"></i><svg class="vf-shutter-redo" viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2z"/><path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466"/></svg>';
    vf.appendChild(vfBtn);
    vfHint = document.createElement("span");
    vfHint.className = "vf-hint"; vfHint.textContent = vfMouse ? "klikni" : "klepni";
    vf.appendChild(vfHint);
    var vfBuzz = function () { if (navigator.vibrate) navigator.vibrate(8); }; /* Android: cvaknutí spouště; iOS Safari to nepodporuje */
    var vfStep = function (dir, keep) { /* ruční posun (spoušť / swipe / klepnutí): přeruší časovanou sekvenci, dokola */
      vfSeq.cancel();
      if (vfShot) { vfShot.kill(); vfShot = null; }
      vfActed = true;
      vfBuzz();
      vfShow((vfCur + dir + vfSteps.length) % vfSteps.length, keep);
    };
    vfBtn.addEventListener("click", function () { vfStep(1); });

    /* Dotyk / myš na hledáčku: krátké klepnutí = zaostři a cvakni (čtvereček skočí pod prst, fotka se krátce "hledá",
       po ~0,3 s záblesk a další snímek; čtvereček zůstane u klepnutí, než se vrátí na střed),
       vodorovný tah = předchozí / další snímek. touch-action:pan-y v CSS nechává svislý scroll stránky. */
    var vfDown = null;
    vf.addEventListener("pointerdown", function (e) {
      if (e.target.closest(".vf-shutter")) return;
      vfDown = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    });
    vf.addEventListener("pointercancel", function () { vfDown = null; });
    vf.addEventListener("pointerup", function (e) {
      if (!vfDown) return;
      var dx = e.clientX - vfDown.x, dy = e.clientY - vfDown.y, dt = e.timeStamp - vfDown.t;
      vfDown = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { vfStep(dx < 0 ? 1 : -1); return; }
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 500) {
        var r = vf.getBoundingClientRect(), fr = vfFocus.getBoundingClientRect();
        var curX = gsap.getProperty(vfFocus, "x"), curY = gsap.getProperty(vfFocus, "y");
        var baseX = fr.left + fr.width / 2 - curX, baseY = fr.top + fr.height / 2 - curY; /* kde čtvereček sedí bez posunu */
        var mx = Math.max(r.left + 34, Math.min(r.right - 34, e.clientX)); /* ne přes rohy a dolní lištu */
        var my = Math.max(r.top + 40, Math.min(r.bottom - r.height * 0.34, e.clientY));
        vfActed = true; vfHintSync();
        vfSeq.cancel(); /* ruční zásah: časovaná / scrollová sekvence už nemluví do věci */
        if (vfShot) { vfShot.kill(); vfShot = null; }
        if (vfReturn) { vfReturn.kill(); vfReturn = null; }
        gsap.fromTo(vfFocus, { scale: 1.7, opacity: 0.5 }, { x: mx - baseX, y: my - baseY, scale: 1, opacity: 1, duration: 0.3, ease: "power3.out", overwrite: "auto" });
        var tgt = vfSteps[Math.max(vfCur, 0)].blur;
        gsap.fromTo(vf, { "--blur": tgt + 5 }, { "--blur": tgt, duration: 0.3, ease: "power2.out", overwrite: "auto" }); /* "hledá" ostření */
        vfShot = gsap.delayedCall(0.32, function () { vfShot = null; vfStep(1, true); }); /* zaostřeno → cvak */
      }
    });
  }

  /* ---------------- Karty: záře za kurzorem a jemný náklon ---------------- */
  document.querySelectorAll(".feature-card").forEach(function (card) {
    card.addEventListener("mousemove", function (e) {
      var r = card.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      card.style.setProperty("--mx", x + "px");
      card.style.setProperty("--my", y + "px");
      if (!isMobile && !reduceMotion && !card.classList.contains("card-wide")) {
        gsap.to(card, { rotateX: ((y / r.height) - 0.5) * -8, rotateY: ((x / r.width) - 0.5) * 8, duration: 0.3, ease: "power2.out", transformPerspective: 700 });
      }
    });
    card.addEventListener("mouseleave", function () {
      if (!isMobile && !reduceMotion && !card.classList.contains("card-wide")) gsap.to(card, { rotateX: 0, rotateY: 0, duration: 0.5, ease: "power2.out" });
    });
  });

  /* ---------------- 404.html: „terminál“ s chybou ----------------
     Do příkazů dosadí skutečnou adresu (jen přes textContent, nikdy innerHTML), příkazy „napíše“ po znacích
     a nakonec ukáže nápovědu: nejpodobnější existující stránku (překlep, přezdívka jako /fotografie,
     /contact), jinak tři hlavní stránky. S reduced-motion je hned hotovo. */
  (function () {
    var win = document.querySelector("[data-404]");
    if (!win) return;
    var PAGES = ["web", "marketing", "foceni", "o-mne", "kontakt", "faq", "gdpr", "sitemap"];
    var ALIAS = {
      fotografie: "foceni", foto: "foceni", fotky: "foceni", portret: "foceni", portrety: "foceni", portfolio: "foceni", gallery: "foceni",
      weby: "web", webovky: "web", eshop: "web", "e-shop": "web", eshopy: "web", reference: "web", shoptet: "web",
      reklama: "marketing", ppc: "marketing", ads: "marketing", "google-ads": "marketing", seo: "marketing",
      contact: "kontakt", kontakty: "kontakt", napsat: "kontakt", about: "o-mne", "o-nas": "o-mne", jiri: "o-mne", onas: "o-mne",
      dotazy: "faq", otazky: "faq", mapa: "sitemap", "mapa-stranek": "sitemap", cookies: "gdpr", privacy: "gdpr", "ochrana-udaju": "gdpr"
    };

    function dist(a, b) { /* Damerau–Levenshtein (záměna sousedních písmen = 1), ať „wbe“ trefí „web“ */
      var d = [], i, j;
      for (i = 0; i <= a.length; i++) { d[i] = [i]; }
      for (j = 1; j <= b.length; j++) { d[0][j] = j; }
      for (i = 1; i <= a.length; i++) {
        for (j = 1; j <= b.length; j++) {
          var c = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
          d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
          if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
      }
      return d[a.length][b.length];
    }
    function suggest(path) {
      var best = null, bestD = 99;
      path.split("/").forEach(function (seg) {
        seg = seg.replace(/\.html?$/i, "").toLowerCase();
        try { seg = seg.normalize("NFD").replace(/[̀-ͯ]/g, ""); } catch (e) {}
        if (!seg) return;
        if (ALIAS.hasOwnProperty(seg)) { best = ALIAS[seg]; bestD = 0; return; }
        var max = seg.length <= 3 ? 1 : seg.length <= 6 ? 2 : 3;
        PAGES.forEach(function (p) {
          var dd = dist(seg, p);
          if (dd <= max && dd < bestD) { best = p; bestD = dd; }
        });
      });
      return best;
    }

    var path = location.pathname || "/";
    try { path = decodeURIComponent(path); } catch (e) {}
    var shown = path.length > 26 ? path.slice(0, 25) + "…" : path;
    var rows = win.querySelectorAll(".t-row");
    var cmds = win.querySelectorAll("[data-cmd]");
    var caret = win.querySelector(".code-caret");
    var hint = win.querySelector("[data-hint]");

    Array.prototype.forEach.call(win.querySelectorAll("[data-p]"), function (el) { el.textContent = shown; });
    var texts = Array.prototype.map.call(cmds, function (el) {
      var t = el.getAttribute("data-cmd").replace("{p}", shown);
      el.textContent = t;
      return t;
    });

    var hit = suggest(path);
    function link(slug) {
      var a = document.createElement("a");
      a.href = "/" + slug;
      a.textContent = "/" + slug;
      return a;
    }
    hint.textContent = "";
    if (hit) {
      hint.appendChild(document.createTextNode("nápověda: myslel jsi "));
      hint.appendChild(link(hit));
      hint.appendChild(document.createTextNode("?"));
    } else {
      hint.appendChild(document.createTextNode("nápověda: zkus "));
      hint.appendChild(link("web"));
      hint.appendChild(document.createTextNode(", "));
      hint.appendChild(link("foceni"));
      hint.appendChild(document.createTextNode(" nebo "));
      hint.appendChild(link("kontakt"));
    }

    if (reduceMotion) return;

    /* řádky 1–5 čekají (visibility, výška okna je tedy hotová od začátku), příkaz 1 se píše, kurzor běží za ním */
    var i;
    for (i = 1; i < rows.length; i++) rows[i].classList.add("is-wait");
    cmds[0].textContent = "";
    cmds[0].appendChild(caret);

    function typeInto(el, text, done) {
      var n = 0, node = document.createTextNode("");
      el.insertBefore(node, caret);
      (function step() {
        n++;
        node.nodeValue = text.slice(0, n);
        if (n < text.length) setTimeout(step, 34 + Math.random() * 46);
        else setTimeout(done, 380);
      })();
    }
    function show(k) { rows[k].classList.remove("is-wait"); }

    setTimeout(function () {
      typeInto(cmds[0], texts[0], function () {
        show(1);
        setTimeout(function () {
          show(2);
          cmds[1].textContent = "";
          cmds[1].appendChild(caret);
          typeInto(cmds[1], texts[1], function () {
            show(3);
            setTimeout(function () {
              show(4);
              setTimeout(function () {
                show(5);
                rows[5].appendChild(caret);
              }, 260);
            }, 200);
          });
        }, 450);
      });
    }, 1000);
  })();

  /* ---------------- Odkrývání obsahu při scrollu ----------------
     Výchozí průhlednost je v CSS (.js .reveal), tady se jen dávkově odkrývá
     (ScrollTrigger.batch → prvky, které vstoupí najednou, naskakují po sobě).
     Čistě časovaná animace, ne scrub — na mobilech by u scrubu drhla. */
  var revealEls = gsap.utils.toArray(".reveal");
  if (reduceMotion) {
    gsap.set(revealEls, { opacity: 1, y: 0 });
  } else if (revealEls.length) {
    gsap.set(revealEls, { y: 28 });
    ScrollTrigger.batch(revealEls, {
      start: "top 90%",
      once: true,
      onEnter: function (batch) {
        batch.forEach(function (el) {
          el.querySelectorAll(".hl").forEach(function (h) { h.classList.add("is-on"); });
        });
        gsap.to(batch, {
          opacity: 1, y: 0, duration: 0.9, ease: "power2.out",
          stagger: Math.min(0.09, 0.5 / Math.max(batch.length, 1)), /* celé odkrytí max ~0,5 s, i když se při skoku v okně sejde spousta prvků */
          overwrite: "auto", /* ne true: zabilo by i tweeny kroků/karet na stejných prvcích */
          onComplete: function () {
            /* Široká karta nemá náklon, tak jí po odkrytí zmizí inline transform (translate 0,0). Jinak zůstane
               samostatná vrstva a Safari (iOS) jí po změně výšky nepřekreslil spodní hranu, až při další animaci uvnitř. */
            batch.forEach(function (el) { if (el.classList.contains("card-wide")) gsap.set(el, { clearProps: "transform" }); });
          }
        });
      }
    });
  }
})();
