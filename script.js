/* ============ Jiří Kratochvíl – one-page scroll experience ============ */
(function () {
  "use strict";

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

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var isMobile = window.matchMedia("(max-width: 991px)").matches;
  var lowPower = reduceMotion || isMobile;
  /* podtržení klíčových slov (.hl) se rozjíždí jen s povoleným pohybem, jinak je hned vidět */
  if (!reduceMotion) document.documentElement.classList.add("hl-anim");
  function hlToggle(els, on) {
    els.forEach(function (el) {
      el.querySelectorAll(".hl").forEach(function (h) { h.classList.toggle("is-on", on); });
    });
  }
  /* Mobil BEZ reduced-motion: dostává lehké efekty bez pinování (písmena hera,
     scrubované nadpisy, parallax grafiky, sticky stack karet, dotykové
     reakce). Jen transform/opacity — žádný pin, žádný velký blur. */
  var mobileFx = isMobile && !reduceMotion;

  /* Detekce slabého HW (≤ 4 logická jádra) je od 2026-12-14 VYPNUTÁ: všichni dostávají plnou verzi
     (Lenis, vlákna u tlačítek, logo z teček, blur v tweenech, 140 částic, sklo navbaru). Zpět zapneš
     změnou na true — řídí to třída html.weak-hw, weakHardware (script.js) i vlákna/Lenis/blur (page.js). */
  var WEAK_HW_DETECT = false;
  var fewCores = WEAK_HW_DETECT && !!(navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

  /* Desktop-width machines with few CPU cores tend to pair with weak
     integrated GPUs (older/budget laptops) — a real FPS benchmark would be
     more accurate but has to run *after* the heavy stuff is already built
     (there's no direct GPU-benchmark API), so it can only react to jank,
     not prevent it. hardwareConcurrency is a synchronous, zero-delay proxy
     available before anything is built. Deliberately kept separate from
     lowPower (not merged into it): mobile's lowPower strips pinning/cursor
     entirely, which is more than a merely underpowered desktop needs — this
     tier keeps pinning, the custom cursor and tilt (the effects that define
     the site), and only trims what profiling showed as actually expensive:
     animated blur-radius tweens (can't be GPU-cached like a static blur,
     unlike lowPower it doesn't disable filters wholesale) and particle/canvas
     load. Any future animated-`filter` tween or particle-cap change should
     be checked against `weakHardware` too, same as lowPower's own mirroring
     rule below. */
  var weakHardware = !lowPower && fewCores;
  /* The CSS class follows the core count alone, NOT weakHardware: phones are
     always lowPower (weakHardware is false there), but the weak-hw CSS rules
     (lighter navbar blur, mobile menu overlay without backdrop-filter) are
     meant for them too. page.js sets the same class on the subpages. */
  document.documentElement.classList.toggle("weak-hw", fewCores);

  /* Vzkaz v konzoli pro ty, kdo otevřou devtools (stejný text jako v page.js na podstránkách); [perf] řádek pod ním je diagnostika. */
  try {
    console.log("%c</>", "color:#0ef;font-size:34px;font-weight:800;font-family:monospace");
    console.log("%cKoukáš pod kapotu? Bez frameworku, jen HTML, CSS a JS. Pokud hledáš někoho, kdo to dotáhne, napiš mi: info@jirikratochvil.eu", "color:#0ac8e0;font-size:12px");
  } catch (_) {}

  /* Visible in the browser console for anyone (dev, or a visitor asked to
     "check what mode you're getting") diagnosing performance — the three
     tiers above collapse into one boolean each, so without this the actual
     detected state isn't inspectable from outside the closure. */
  console.log(
    "[perf] mode: " + (lowPower ? (isMobile ? "mobile (lowPower)" : "reduced-motion (lowPower)") : (weakHardware ? "weak-hardware (mid-tier)" : "full performance")) +
    "  isMobile=" + isMobile +
    " reduceMotion=" + reduceMotion +
    " hardwareConcurrency=" + (navigator.hardwareConcurrency || "n/a") +
    " weakHardware=" + weakHardware
  );

  /* isMobile/lowPower are captured once above; every pin, the custom cursor,
     and the particle cap are all built against that snapshot and never
     revisited. Resizing across the 991px breakpoint (devtools responsive
     mode, window snapping) would otherwise leave desktop/mobile animation
     modes permanently mismatched with the current width, so reload instead
     of trying to rebuild everything live. */
  window.matchMedia("(max-width: 991px)").addEventListener("change", function () {
    location.reload();
  });

  gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);
  /* Mobile browsers resize the viewport as the address bar hides/shows
     mid-scroll; without this, ScrollTrigger recalculates every trigger's
     start position on that resize, so a reveal that should already have
     fired waits for the next scroll tick — cards stay hidden until you
     scroll again. */
  ScrollTrigger.config({ ignoreMobileResize: true });

  /* ---------------- Plynulý scroll (Lenis) – jen desktop s myší ----------------
     Zrcadlí blok v page.js. Na homepage je tu kvůli pinům: nativní scroll běží na compositoru, ale pin
     (position:fixed) přepíná hlavní vlákno až o snímek později, takže při rychlém scrollu obsah na startu
     a hlavně na konci pinu „povyskočí" o posun jednoho snímku (změřeno CDP screencastem). Lenis řídí scroll
     z JS ve stejném snímku jako ScrollTrigger, takže obraz sedí. Vypnuto na dotyku/mobilu, při reduced-motion
     a na slabém hardware (tam zůstává nativní scroll). Skript se stahuje až po `load`. */
  var lenis = null;
  var lenisEase = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }; /* power2.inOut */
  var startLenis = function () {
    lenis = new Lenis({ autoRaf: false, lerp: 0.1, smoothWheel: true, syncTouch: false, anchors: false });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    new MutationObserver(function () {
      var c = document.documentElement.classList;
      if (c.contains("modal-open") || c.contains("nav-open")) lenis.stop(); else lenis.start();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  };
  var lenisWanted = !lowPower && !weakHardware && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  /* anticipatePin zapíná pin o kus dřív podle rychlosti scrollu – kompenzace zpoždění nativního (compositor)
     scrollu. S Lenisem žádné zpoždění není a předčasný pin byl vidět jako skok obsahu o 40–90 px nahoru
     v okamžiku připnutí (změřeno). Proto 0 tam, kde poběží Lenis, jinak 1. */
  var pinAnticipate = lenisWanted ? 0 : 1;
  if (lenisWanted) {
    var lenisScript = document.createElement("script");
    lenisScript.src = "/assets/vendor/lenis/lenis-1.3.20.min.js";
    lenisScript.onload = function () { startLenis(); };
    var loadLenis = function () { document.head.appendChild(lenisScript); };
    if (document.readyState === "complete") loadLenis(); else window.addEventListener("load", loadLenis);
  }
  /* skok na pozici: přes Lenis (když běží), jinak GSAP ScrollTo */
  var scrollToPos = function (target, dur, done) {
    if (lenis) {
      lenis.scrollTo(target, { duration: dur, easing: lenisEase, onComplete: done });
    } else {
      gsap.to(window, { duration: dur, scrollTo: { y: target }, ease: "power2.inOut", onComplete: done });
    }
  };

  /* ---------------- Navbar blur on scroll ---------------- */
  var navbar = document.getElementById("mainNav");
  ScrollTrigger.create({
    start: 40,
    end: 99999,
    onUpdate: function (self) {
      navbar.classList.toggle("scrolled", self.scroll() > 40);
    }
  });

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

  /* ---------------- Go to top button ---------------- */
  var toTopBtn = document.getElementById("toTop");
  if (toTopBtn) {
    ScrollTrigger.create({
      start: 200,
      end: 99999,
      onUpdate: function (self) {
        toTopBtn.classList.toggle("visible", self.scroll() > 200);
      }
    });
    /* Progress ring: fills clockwise with overall page scroll. "max" (not a
       fixed end) so progress spans the real scrollable length, pin spacers
       included; onRefresh keeps it right after load/resize. */
    var ringBar = toTopBtn.querySelector(".ring-bar");
    if (ringBar) {
      var ringLen = 2 * Math.PI * ringBar.r.baseVal.value;
      ringBar.style.strokeDasharray = ringLen;
      var setRing = function (self) {
        ringBar.style.strokeDashoffset = ringLen * (1 - self.progress);
      };
      setRing({ progress: 0 });
      ScrollTrigger.create({
        start: 0,
        end: "max",
        onUpdate: setRing,
        onRefresh: setRing
      });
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
      scrollToPos(0, lowPower ? 0.01 : 1);
    });
  }

  /* ---------------- Anchor nav: GSAP-driven scroll ----------------
     CSS `scroll-behavior: smooth` fights with pinned ScrollTrigger sections
     (the browser computes a fixed scroll distance up front, but pinning
     resizes the page mid-scroll), so nav clicks land in a broken state
     where pinned text never reveals. ScrollToPlugin is used instead, with
     two pin-specific corrections below. */
  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener("click", function (e) {
      var id = link.getAttribute("href");
      if (!id || id === "#") return;
      var target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      if (navOpen) setNav(false, false, true);
      /* Resolve to a fixed pixel offset up front rather than handing the
         element itself to ScrollToPlugin: once scroll enters a pinned
         section's active range the element is position:fixed, so its
         live document-position collapses to "wherever scroll currently
         is" and a live-tracked tween thinks it has already arrived,
         stopping short (or, scrolling backward, overshooting straight to
         the far end of the pin). For pinned targets, getBoundingClientRect
         is also unreliable on its own: once scrolled past the pin's end,
         the element's resting position reports at the pin's *end*, not
         its start, because of how the pin-spacer reserves space. GSAP's
         own ScrollTrigger.start is authoritative regardless of current
         scroll/pin state, so prefer that when the target is pinned. */
      var pinST = ScrollTrigger.getAll().filter(function (st) { return st.pin === target; })[0];
      var y = pinST ? pinST.start : (target.getBoundingClientRect().top + window.scrollY);
      /* +24 lands comfortably past the section's natural top rather than
         exactly on it (harmless: the pinned range is 1600px long).
         Pinned sections' ScrollTrigger only fires its onEnter/onEnterBack
         reveal once scroll actually crosses the "top top" start
         threshold; landing at/just-under progress 0 never crosses it,
         leaving the pinned text/graphic hidden until the visitor
         scrolled again by hand. */
      scrollToPos(y + 24, lowPower ? 0.01 : 0.6, function () { history.pushState(null, "", id); });
    });
  });

  /* ---------------- Side section index (≥1200 px) ----------------
     Slanted 13° ticks fixed on the right (markup <nav id="secIndex">, styles in style.css; mirrors the block in
     page.js). Clicks go through the anchor handler above. Section starts come from the pin's ScrollTrigger.start
     where a section is pinned (its live rect lies while pinned), otherwise from the document position. Active =
     last section that starts above 45 % of the viewport; shown after the first half screen until the last
     section (#contact) has left. */
  (function () {
    var nav = document.getElementById("secIndex");
    if (!nav) return;
    var mq = window.matchMedia("(min-width: 1200px)");
    var links = [].slice.call(nav.querySelectorAll("a"));
    var secs = links.map(function (a) { return document.querySelector(a.getAttribute("href")); });
    var ticking = false;
    function startOf(el) {
      var st = ScrollTrigger.getAll().filter(function (s) { return s.pin === el; })[0];
      return st ? st.start : el.getBoundingClientRect().top + window.scrollY;
    }
    function upd() {
      ticking = false;
      if (!mq.matches) return;
      var vh = window.innerHeight, y = window.scrollY, on = -1;
      secs.forEach(function (s, i) { if (s && startOf(s) <= y + vh * 0.45) on = i; });
      links.forEach(function (a, i) { a.classList.toggle("is-on", i === on); });
      nav.classList.toggle("is-show", y > vh * 0.4 && secs[secs.length - 1].getBoundingClientRect().bottom > vh * 0.4);
    }
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
    window.addEventListener("resize", upd);
    ScrollTrigger.addEventListener("refresh", upd);
    upd();
  })();

  /* Patička: obrysové příjmení se prosvětluje okolo kurzoru (jako .sub-ghost v hero; jen myš, bez reduced-motion).
     Proměnné se píšou jen na .footer-ghost, ne na :root. Styl: konec style.css. Zrcadleno v page.js. */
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

  /* ---------------- Vlákna u tlačítka (.pill-btn[data-tendrils] na úvodu; zrcadlo v page.js — drž oba bloky stejné) ----------------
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

  /* ---------------- Hero typewriter + entrance ---------------- */
  var roleEl = document.getElementById("roleText");
  var roles = ["Web Developer", "Tvůrce E-shopů", "Fotograf Portrétů", "Tvůrce Kampaní"];
  function typewriter() {
    /* Only reduced-motion users get the static word — mobile (isMobile-driven
       lowPower) still gets the full typewriter cycle: it's a lightweight
       text tween, not in the same cost class as pinning/particles/cursor
       that lowPower otherwise strips. */
    if (reduceMotion) { roleEl.textContent = roles[0]; return; }
    var i = 0;
    function loop() {
      var word = roles[i % roles.length];
      var tl = gsap.timeline({ onComplete: loop });
      var chars = { n: 0 };
      tl.to(chars, {
        n: word.length, duration: word.length * 0.06, ease: "none",
        onUpdate: function () { roleEl.textContent = word.slice(0, Math.round(chars.n)); }
      });
      tl.to({}, { duration: 1.1 });
      tl.to(chars, {
        n: 0, duration: word.length * 0.03, ease: "none",
        onUpdate: function () { roleEl.textContent = word.slice(0, Math.round(chars.n)); }
      });
      tl.to({}, { duration: 0.4 });
      i++;
    }
    loop();
  }
  typewriter();

  var heroChars = mobileFx ? splitChars(document.querySelector("#hero h1")) : [];
  /* mobil: mini kód v hero se "píše" řádek po řádku. Samostatný tween mimo heroTl —
     jistička níž (setTimeout 1600 ms) by heroTl dokončila a useklá by psaní. */
  var miniLines = mobileFx ? gsap.utils.toArray("#hero .hero-mini-code .code-line") : [];
  if (miniLines.length) {
    gsap.from(miniLines, { width: 0, duration: 0.7, ease: "steps(24)", stagger: 0.4, delay: 0.15 });
  }
  /* desktop (deskFx): nadpis se při načtení rozletí po písmenech (viz deskTitle níž), proto ho heroTl
     nechává být; prázdný tween drží stejné časování ostatních prvků jako s původním fade-upem. */
  var deskFx = !lowPower;
  var heroTl = gsap.timeline({ defaults: { ease: "power2.out" } });
  if (deskFx) heroTl.to({}, { duration: 0.7 });
  else heroTl.from("#hero .hero-name", { y: 30, opacity: 0, duration: 0.7 });
  heroTl
    /* Překryv kroků je záměrně větší (dřív -0.4/-0.4/-0.3): .lead-text je LCP element,
       takže se objeví o ~0,3 s dřív, a celé intro doběhne za ~1,2 s místo ~1,6 s. */
    .from("#hero .role-line", { y: 30, opacity: 0, duration: 0.7 }, "-=0.55")
    .from("#hero .lead-text", { y: 30, opacity: 0, duration: 0.7 }, "-=0.55")
    .from("#hero .pill-btn", { y: 20, opacity: 0, duration: 0.6 }, "-=0.4");
  /* mobil: písmena nadpisu se při načtení slétnou z náhodných pozic */
  if (heroChars.length) {
    heroTl.from(heroChars, {
      x: function () { return gsap.utils.random(-90, 90); },
      y: function () { return gsap.utils.random(-70, 70); },
      rotation: function () { return gsap.utils.random(-80, 80); },
      scale: function () { return gsap.utils.random(0.4, 1.6); },
      opacity: 0, duration: 0.9, ease: "power3.out",
      stagger: { amount: 0.45, from: "random" }
    }, 0.1);
  }
  /* safety net: if rAF is throttled (e.g. backgrounded/inactive tab), force-complete
     via setTimeout so hero content is never stuck invisible */
  setTimeout(function () {
    if (heroTl.progress() < 1) heroTl.progress(1);
    if (mobileFx) buildHeroScrollMobile(); /* progress(1) nemusí vyvolat onComplete */
  }, 1600);

  /* Desktop: písmena nadpisu se při načtení slétnou z náhodných míst (jako na mobilu a na podstránkách).
     Split až po načtení fontu (jinak by se kerning měřil na záložním písmu). Stejná písmena pak používá
     i scrollová scéna v buildHeroScroll (getDeskChars) — nadpis se nerozděluje dvakrát — a ta se staví
     až po doběhnutí heroTl I tohoto slétnutí (obě animují stejná písmena). */
  var deskChars = null;
  function getDeskChars() {
    if (!deskChars) deskChars = splitChars(document.querySelector("#hero h1"));
    return deskChars;
  }
  var deskTitle = { started: false, done: false, tw: null };
  var deskGfx = { done: false, tw: null }; /* graf vpravo: náběh jako na podstránkách */
  var heroIntroDone = false;
  function tryBuildHeroScroll() { if (heroIntroDone && deskTitle.done && deskGfx.done) buildHeroScroll(); }
  if (deskFx) {
    var deskH1 = document.querySelector("#hero h1");
    gsap.set(deskH1, { opacity: 0 });
    var runDeskTitle = function () {
      if (deskTitle.started) return;
      deskTitle.started = true;
      var chars = getDeskChars();
      gsap.set(deskH1, { opacity: 1 });
      var from = {
        x: function () { return gsap.utils.random(-150, 150); },
        y: function () { return gsap.utils.random(-100, 100); },
        rotation: function () { return gsap.utils.random(-80, 80); },
        scale: function () { return gsap.utils.random(0.4, 1.6); },
        opacity: 0, duration: 0.85, ease: "power3.out", delay: 0.05,
        stagger: { amount: 0.45, from: "random" },
        clearProps: "filter",
        onComplete: function () { deskTitle.done = true; tryBuildHeroScroll(); }
      };
      if (!weakHardware) from.filter = "blur(8px)";
      deskTitle.tw = gsap.from(chars, from);
    };
    var deskFonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    deskFonts.then(runDeskTitle);
    /* pojistka: font se nenačetl včas -> nadpis se ukáže rovnou (bez slétnutí), ať nezůstane skrytý */
    setTimeout(function () {
      if (!deskTitle.started) { deskTitle.started = true; gsap.set(deskH1, { opacity: 1 }); deskTitle.done = true; tryBuildHeroScroll(); }
    }, 1200);
    /* Graf vpravo (kód) při načtení přiletí z boku s 3D natočením a po dosednutí dvakrát zapulzuje
       prstenec — stejný náběh jako hero graf na podstránkách (page.js). Prstence potřebují obal
       (.pin-graphic má overflow:hidden), stejně jako tam. Náklon za myší tu není: scrollová scéna
       (buildHeroScroll) grafu sama natáčí rotationY/X a dvě animace téhož by se rvaly. */
    var deskG = document.querySelector("#hero .hero-graphic");
    if (deskG) {
      var gWrap = document.createElement("div");
      gWrap.className = "sub-hero-gfxwrap";
      deskG.parentNode.insertBefore(gWrap, deskG);
      var gRings = [];
      for (var gri = 0; gri < 2; gri++) {
        var gRing = document.createElement("div");
        gRing.className = "sub-pulse";
        gRing.setAttribute("aria-hidden", "true");
        gWrap.appendChild(gRing);
        gRings.push(gRing);
      }
      gWrap.appendChild(deskG);
      var gPulse = function () {
        gRings.forEach(function (r, i) {
          gsap.fromTo(r, { scale: 1, opacity: 0.5 }, { scale: 1.16 + i * 0.07, opacity: 0, duration: 1.7, delay: i * 0.22, ease: "power2.out", overwrite: true });
        });
      };
      deskGfx.tw = gsap.fromTo(deskG,
        { opacity: 0, scale: 0.7, rotationY: 55, rotationX: 10, x: 120, transformPerspective: 1000 },
        { opacity: 1, scale: 1, rotationY: 0, rotationX: 0, x: 0, duration: 1.3, delay: 0.35, ease: "power3.out",
          onComplete: function () { gPulse(); deskGfx.done = true; tryBuildHeroScroll(); } });
    } else {
      deskGfx.done = true;
    }
    /* pojistka pro zdušený rAF (neaktivní záložka): slétnutí a náběh grafu se dokončí silou */
    setTimeout(function () {
      if (deskTitle.tw && deskTitle.tw.progress() < 1) deskTitle.tw.progress(1);
      if (!deskTitle.done) { deskTitle.done = true; }
      if (deskGfx.tw && deskGfx.tw.progress() < 1) deskGfx.tw.progress(1);
      deskGfx.done = true;
      tryBuildHeroScroll();
    }, 3500);
  }

  /* CSS startovní stav hera (html.hero-pre) se sundá až po druhém ticku GSAP: GSAP vykresluje from/fromTo
     "líně" až v nejbližším ticku, takže dřív by mezi sundáním třídy a inline opacity 0 problikl hotový obsah. */
  (function () {
    var ticks = 0;
    function releaseHeroPre() {
      if (++ticks < 2) return;
      gsap.ticker.remove(releaseHeroPre);
      document.documentElement.classList.remove("hero-pre"); /* root se přiřazuje až níž */
    }
    gsap.ticker.add(releaseHeroPre);
  })();

  /* ---------------- Hero graphic: type-in code, then loop between two code variants ----------------
     Time-based, not scroll-driven (hero isn't pinned). Hidden on mobile via
     the `d-none d-lg-block` wrapper in the markup (same 991px cutoff as
     `isMobile`), so skip building it there entirely.
     Every .code-line across both variants already declares its final width
     via inline style (as in the other pin-graphics' code mockups); each
     line's width is captured once up front, then every reveal — the
     initial load AND every loop swap, not just the first — resets that
     variant's lines to width:0 and re-tweens them up to their captured
     width, staggered per line, so both variants "type in" the same way
     every time they appear (not just a plain opacity crossfade). Text
     content itself is never touched, so syntax-highlighting spans stay
     intact throughout.
     On desktop with prefers-reduced-motion: skip the typing/loop entirely,
     leaving variant A at its final (already-full-width) resting state —
     same "pause, stop, hide" rationale as the card-autoplay gate below. */
  var heroTypeStagger = 0.16, heroTypeDuration = 0.45, heroHold = 3.5;
  var heroVariants = [
    { el: document.querySelector(".hero-code-a"), lines: gsap.utils.toArray(".hero-code-a .code-line") },
    { el: document.querySelector(".hero-code-b"), lines: gsap.utils.toArray(".hero-code-b .code-line") }
  ].filter(function (v) { return v.el && v.lines.length; });
  heroVariants.forEach(function (v) {
    v.widths = v.lines.map(function (el) { return el.style.width; });
    /* total time for the staggered width tween below to fully finish:
       last line's start offset plus its own duration. */
    v.typeDuration = (v.lines.length - 1) * heroTypeStagger + heroTypeDuration;
  });

  function typeInHeroVariant(v, fromLoad) {
    gsap.set(v.lines, { width: 0 });
    if (!fromLoad) gsap.set(v.el, { opacity: 1, y: 0, filter: "blur(0px)" });
    gsap.to(v.lines, {
      width: function (i) { return v.widths[i]; },
      duration: heroTypeDuration, stagger: heroTypeStagger, ease: "power1.inOut"
    });
  }

  function swapHeroCode(fromIndex) {
    var toIndex = (fromIndex + 1) % heroVariants.length;
    var to = heroVariants[toIndex];
    /* filter (blur) omitted on weakHardware: unlike opacity/y, an animated
       blur *radius* can't be cached by the compositor — it re-rasterizes
       every frame of the tween, so this is one of the trims that actually
       matters on weak GPUs. See the weakHardware comment near the top. */
    var outVars = {
      opacity: 0, y: -14, duration: 0.7, ease: "power2.inOut",
      onComplete: function () {
        typeInHeroVariant(to);
        gsap.delayedCall(to.typeDuration + heroHold, function () { swapHeroCode(toIndex); });
      }
    };
    if (!weakHardware) outVars.filter = "blur(4px)";
    gsap.to(heroVariants[fromIndex].el, outVars);
  }

  if (heroVariants.length > 1 && !isMobile && !reduceMotion) {
    gsap.set(heroVariants[0].lines, { width: 0 }); /* graf přilétá prázdný, řádky se píšou až po dosednutí */
    gsap.delayedCall(0.5 + 0.6, function () { /* graf přilétá (deskFx) a kód se začne psát, až když skoro dosedl */
      var first = heroVariants[0];
      typeInHeroVariant(first, true);
      gsap.delayedCall(first.typeDuration + heroHold, function () { swapHeroCode(0); });
    });
  }

  /* Camera-iris badge: kept for potential reuse, disabled for now per
     request to just cycle the two code variants above instead. The
     matching markup is commented out in index.html (search
     "hero-iris-layer") — uncomment both to bring it back as a third state
     in the loop. */
  // var heroIrisLayer = document.querySelector(".hero-iris-layer");
  // var heroIrisBlades = gsap.utils.toArray(".hero-iris-blade");
  // if (heroIrisBlades.length && !isMobile && !reduceMotion) {
  //   gsap.to(heroIrisBlades, {
  //     rotation: "+=22",
  //     transformOrigin: "100px 100px",
  //     duration: 1.7,
  //     ease: "sine.inOut",
  //     yoyo: true,
  //     repeat: -1
  //   });
  // }

  /* ---------------- Background: gradient tied to scroll progress ---------------- */
  var root = document.documentElement;
  var stops = [
    { a: "#00eeff", b: "#0a5f7a", angle: 135, glowA: .45, glowB: .30 }, // hero
    { a: "#0ac8e0", b: "#2e6e8f", angle: 110, glowA: .70, glowB: .35 }, // web/eshop
    { a: "#0adcc0", b: "#0a7a5a", angle: 120, glowA: .35, glowB: .70 }, // online marketing
    { a: "#0eb8d8", b: "#0a7a9a", angle: 150, glowA: .50, glowB: .55 }, // portréty
    { a: "#00eeff", b: "#0a5f7a", angle: 135, glowA: .45, glowB: .40 }  // kontakt
  ];
  function lerpColor(c1, c2, t) {
    var p1 = parseInt(c1.slice(1), 16), p2 = parseInt(c2.slice(1), 16);
    var r1 = (p1 >> 16) & 255, g1 = (p1 >> 8) & 255, b1 = p1 & 255;
    var r2 = (p2 >> 16) & 255, g2 = (p2 >> 8) & 255, b2 = p2 & 255;
    var r = Math.round(r1 + (r2 - r1) * t), g = Math.round(g1 + (g2 - g1) * t), b = Math.round(b1 + (b2 - b1) * t);
    return "rgb(" + r + "," + g + "," + b + ")";
  }
  function lerpNum(n1, n2, t) { return n1 + (n2 - n1) * t; }
  var bgLayerEl = document.getElementById("bg-layer");
  var pinBlobs = document.querySelectorAll(".pin-graphic .blob");
  var progressEl = document.querySelector(".navbar-custom"); /* čte ho ::after navbaru i kroužek na togglerech (potomek) */
  ScrollTrigger.create({
    start: 0,
    end: "max",
    onUpdate: function (self) {
      var p = self.progress * (stops.length - 1);
      var idx = Math.min(Math.floor(p), stops.length - 2);
      var t = p - idx;
      var from = stops[idx], to = stops[idx + 1];
      var ga = lerpColor(from.a, to.a, t), gb = lerpColor(from.b, to.b, t);
      /* proměnné se píšou jen na ty elementy, které je čtou: vlastnosti se dědí, takže zápis na :root
         zneplatňoval styly celého dokumentu při každém ticku scrollu */
      if (bgLayerEl) {
        var st = bgLayerEl.style;
        st.setProperty("--grad-a", ga);
        st.setProperty("--grad-b", gb);
        st.setProperty("--grad-angle", (from.angle + (to.angle - from.angle) * t) + "deg");
        st.setProperty("--glow-a", lerpNum(from.glowA, to.glowA, t));
        st.setProperty("--glow-b", lerpNum(from.glowB, to.glowB, t));
      }
      for (var bi = 0; bi < pinBlobs.length; bi++) {
        pinBlobs[bi].style.setProperty("--grad-a", ga);
        pinBlobs[bi].style.setProperty("--grad-b", gb);
      }
      if (isMobile && progressEl) progressEl.style.setProperty("--scroll-progress", self.progress);
      currentSectionProgress = self.progress;
    }
  });

  /* slow ambient float of blobs (paused if reduced motion) */
  var bgTweens = [];
  if (!reduceMotion) {
    /* na mobilu se bloby nehýbou: skvrna putující přes malý displej působila jako reflektor (dýchání níž zůstává) */
    if (!isMobile) {
      bgTweens.push(gsap.to("#bg-blob-a", { x: 80, y: 60, duration: 14, ease: "sine.inOut", yoyo: true, repeat: -1 }));
      bgTweens.push(gsap.to("#bg-blob-b", { x: -60, y: -80, duration: 17, ease: "sine.inOut", yoyo: true, repeat: -1 }));
    }
    bgTweens.push(gsap.to("#bg-gradient", { opacity: 0.85, duration: 6, ease: "sine.inOut", yoyo: true, repeat: -1 }));
  }
  /* Šetření GPU/baterie: bloby i gradient jsou obří vrstvy s blur(70–90px), takže každá změna
     jejich polohy/průhlednosti = přepočet rozmazání celé vrstvy v KAŽDÉM snímku, i když na stránce
     nikdo nic nedělá. Totéž platí pro canvas s tečkami a blikající kurzor/scroll cue: i jediný
     z nich stačí, aby se pozadí překreslovalo 60× za sekundu (změřeno: teprve vypnutí všeho
     dohromady srazí klidovou zátěž). Po ~5 s bez vstupu (myš, scroll, klávesa, dotyk, resize)
     se proto čas blobů plynule zpomalí na nulu, smyčka teček usne (jen 1× za sekundu zkontroluje,
     jestli nemá začít logo z teček) a `html.is-idle` zastaví bliknutí. Při dalším vstupu se vše
     hned rozjede. Zrcadleno v page.js (bez teček) — držet stejné. */
  var idleSleep = false, sleepTimer = null;
  var bgAct = performance.now();
  var bgTs = function (to, d) { if (bgTweens.length) gsap.to(bgTweens, { timeScale: to, duration: d, ease: "power1.out", overwrite: "auto" }); };
  var bgPoke = function () {
    bgAct = performance.now();
    if (!idleSleep) return;
    idleSleep = false;
    document.documentElement.classList.remove("is-idle");
    bgTs(1, 0.8);
    if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = null; requestAnimationFrame(drawParticles); }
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

  /* ---------------- Particle canvas ---------------- */
  var canvas = document.getElementById("particle-canvas");
  var ctx = canvas.getContext("2d");
  var W, H, particles = [];
  var mouse = { x: -9999, y: -9999, active: false };
  var currentSectionProgress = 0;

  var sectionConfigs = [
    { name: "hero", density: 0.00009, speed: 0.15, hue: [185, 195], size: [1, 2] },
    { name: "web", density: 0.00016, speed: 0.35, hue: [185, 200], size: [1, 3], linky: true },
    { name: "marketing", density: 0.00014, speed: 0.3, hue: [160, 185], size: [1, 2.5], linky: true },
    { name: "portrait", density: 0.00011, speed: 0.2, hue: [180, 195], size: [1.5, 3] },
    { name: "values", density: 0.0001, speed: 0.18, hue: [180, 195], size: [1, 2.2] },
    { name: "contact", density: 0.00008, speed: 0.12, hue: [185, 195], size: [1, 2] }
  ];
  var activeConfig = sectionConfigs[0];
  var targetDensity = activeConfig.density;

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resize);
  resize();

  /* Pohyb částice = plynulý drift + krátkodobé "kopnutí".
       - drift: směr `a` se pomalu natáčí (`da`), rychlost `s` je stálá →
         částice kreslí jemné oblouky a nezastaví se. Při prefers-reduced-motion
         je drift vypnutý (s = 0), částice zůstanou stát.
       - kopnutí (vx/vy): myš, výbuch hera a vlna při vstupu do sekce přidávají
         do vx/vy rychlost, která se každý snímek tlumí (×0.985) a doznívá.
     Velikost, odstín i rychlost driftu se po změně sekce plynule dotahují k
     cílovým hodnotám (tSize/tHue/ts), takže konfigurace sekce je vidět i na
     částicích, které už na plátně byly. */
  function driftSpeed(cfg) {
    return reduceMotion ? 0 : cfg.speed * (0.4 + Math.random() * 0.8);
  }
  function retarget(p, cfg) {
    p.ts = driftSpeed(cfg);
    p.tSize = cfg.size[0] + Math.random() * (cfg.size[1] - cfg.size[0]);
    p.tHue = cfg.hue[0] + Math.random() * (cfg.hue[1] - cfg.hue[0]);
  }
  function makeParticle() {
    var cfg = activeConfig;
    var size = cfg.size[0] + Math.random() * (cfg.size[1] - cfg.size[0]);
    var hue = cfg.hue[0] + Math.random() * (cfg.hue[1] - cfg.hue[0]);
    var speed = driftSpeed(cfg);
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      vx: 0, vy: 0,
      a: Math.random() * Math.PI * 2,
      da: (Math.random() - 0.5) * 0.006,
      s: speed, ts: speed,
      size: size, tSize: size,
      hue: hue, tHue: hue
    };
  }

  /* The connecting-line pass below is O(n²) in particle count (every particle
     checks distance to every later particle), so it's the dominant cost of
     this whole canvas on "linky" sections (web/marketing) — halving the cap
     quarters that cost. weakHardware also shrinks the link radius itself
     (LINK_DIST below), pruning even more pairs before they're drawn. */
  var maxParticles = lowPower ? 35 : (weakHardware ? 70 : 140);
  var LINK_DIST = weakHardware ? 70 : 90;
  var LINK_DIST_SQ = LINK_DIST * LINK_DIST;
  function targetCount() { return Math.min(maxParticles, Math.round(W * H * targetDensity)); }

  for (var i = 0; i < targetCount(); i++) particles.push(makeParticle());

  window.addEventListener("mousemove", function (e) {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true;
  });
  window.addEventListener("mouseleave", function () { mouse.active = false; });
  /* Dotyk: částice se odtlačují od prstu stejně jako od myši. Po touchend se
     ještě chvíli počká, protože prohlížeč po klepnutí vyšle emulovaný mousemove,
     který by jinak nechal "odpuzovací zónu" viset na místě posledního doteku. */
  if (!reduceMotion) {
    var touchMove = function (e) {
      var t = e.touches && e.touches[0];
      if (!t) return;
      mouse.x = t.clientX; mouse.y = t.clientY; mouse.active = true;
    };
    var touchEnd = function () { setTimeout(function () { mouse.active = false; }, 450); };
    window.addEventListener("touchstart", touchMove, { passive: true });
    window.addEventListener("touchmove", touchMove, { passive: true });
    window.addEventListener("touchend", touchEnd, { passive: true });
    window.addEventListener("touchcancel", touchEnd, { passive: true });
  }

  var navLinks = document.querySelectorAll('.navbar-custom .nav-link[href^="#"]');
  function updateActiveNavLink(sectionId) {
    /* Z kotev v menu zbyl jen "Úvod" (ostatní položky včetně Kontaktu vedou na podstránky), takže
       "Úvod" zůstává aktivní po celé úvodní stránce. Kdyby se zakomentované kotvy vrátily,
       platí zase přesná shoda s ID sekce. */
    var hasExact = false;
    navLinks.forEach(function (link) { if (link.getAttribute("href") === "#" + sectionId) hasExact = true; });
    var target = hasExact ? "#" + sectionId : "#hero";
    navLinks.forEach(function (link) {
      link.classList.toggle("active", link.getAttribute("href") === target);
    });
  }

  function updateSectionByScroll() {
    var sections = ["hero", "section-web", "section-marketing", "section-portrait", "section-values", "contact"];
    var mid = window.innerHeight / 2;
    var found = sectionConfigs[0];
    var foundId = sections[0];
    sections.forEach(function (id, idx) {
      var el = document.getElementById(id);
      if (!el) return;
      var r = el.getBoundingClientRect();
      if (r.top <= mid && r.bottom >= mid) { found = sectionConfigs[idx]; foundId = id; }
    });
    updateActiveNavLink(foundId);
    if (found !== activeConfig) {
      activeConfig = found;
      targetDensity = found.density;
      var want = targetCount();
      particles.forEach(function (p) { retarget(p, found); });
      while (particles.length < want) particles.push(makeParticle());
      while (particles.length > want) particles.pop();
    }
  }
  /* Raw "scroll" events can fire dozens of times per second during a fast
     scroll/fling, and updateSectionByScroll's getBoundingClientRect reads
     force a synchronous layout each time — unlike ScrollTrigger elsewhere
     in this file, which batches its own scroll-driven reads/writes into a
     single tick. Coalescing to at most one call per animation frame gives
     it the same batching and removes the extra forced layouts. */
  var sectionScrollQueued = false;
  function queueSectionUpdate() {
    if (sectionScrollQueued) return;
    sectionScrollQueued = true;
    requestAnimationFrame(function () {
      sectionScrollQueued = false;
      updateSectionByScroll();
    });
  }
  window.addEventListener("scroll", queueSectionUpdate, { passive: true });
  updateSectionByScroll();

  /* Scroll-driven burst při odjezdu hera (0–1, plní ho buildHeroScroll):
     částice se zrychlí a odtlačí od středu obrazovky. */
  var heroFx = { burst: 0 };
  /* Krátká vlna částic při vstupu do sekce (viz pulse()). Oddělená od heroFx,
     aby gsap overwrite nezabil scrub tweeny hera. */
  var pulseFx = { v: 0 };
  /* Náklon telefonu (gyro, jen mobil; viz blok "Gyro parallax" dole). x/y jsou
     vyhlazené hodnoty -1…1, px/py předchozí snímek — částice se posouvají o
     rozdíl, takže se po vrácení telefonu vrátí na původní místo. */
  var tilt = { x: 0, y: 0, px: 0, py: 0 };
  /* Částice reagují na scroll: každá se (podle velikosti ≈ "hloubky") posouvá proti
     směru scrollu jinou rychlostí a rychlý scroll navíc zrychlí drift. Vypnuto
     při prefers-reduced-motion. */
  var lastScrollY = window.pageYOffset || 0;
  var scrollVel = 0;
  /* Vyhlazený posun podle scrollu. Surová změna scrollu za snímek chodí nerovnoměrně
     (třeba jen každý 3. snímek) → částice se trhaly a mezi trhnutími stály.
     Exponenciální vyhlazení zachová celkový posun, ale rozloží ho plynule
     a po zastavení scrollu krátce doznívá. */
  var scrollShift = 0;
  /* Vyhlazená hodnota heroFx.burst pro vizuální roztažení (zoom) částic od středu. */
  var burstView = 0;
  function pulse() {
    particles.forEach(function (p) { p.pa = Math.random() * Math.PI * 2; });
    gsap.fromTo(pulseFx, { v: 0.8 }, { v: 0, duration: 1.5, ease: "power2.out", overwrite: true });
  }

  /* ---------------- Logo z teček (po nečinnosti) ----------------
     Když se chvíli nic neděje, tečky se pomalu poskládají do loga (body všude, kde je assets/logo.webp neprůhledné)
     a obsah se ztlumí; pohyb myši, scroll, klik nebo klávesa je rozmetá. Čekání záleží na místě: úplný začátek 10 s,
     úplný konec 4 s (jen poprvé za načtení, potom jako uprostřed), jinde 30 s, ať to nepřekáží při čtení. Posouvá se
     jen VYKRESLENÁ pozice (p.x/p.y dál driftují), takže se po rozpadu nikde nic nenahromadí. Jen desktop s myší,
     ne při omezeném pohybu ani na slabém HW; nespustí se, dokud je kurzor v textovém poli. */
  var LOGO = { widthShare: 0.55, targets: 288, waitTop: 10, waitMid: 30, waitEnd: 4 };
  var logoDots = { on: false, busy: false, endShown: false, startedAt: 0, last: 0, idleFrom: 0, actors: [], extras: [], img: null };
  var logoEnabled = !lowPower && !weakHardware && window.matchMedia("(hover:hover) and (pointer:fine)").matches;

  function logoTargets() {
    var img = logoDots.img, iw = img.naturalWidth, ih = img.naturalHeight;
    var c = document.createElement("canvas"); c.width = iw; c.height = ih;
    var g = c.getContext("2d"); g.drawImage(img, 0, 0);
    var data = g.getImageData(0, 0, iw, ih).data, opaque = 0;
    for (var i = 3; i < data.length; i += 4) if (data[i] > 128) opaque++;
    var step = Math.sqrt(opaque / (LOGO.targets * 1.5)) * 1.07;
    var scale = Math.min(H * 0.62 / ih, W * LOGO.widthShare / iw);
    var ox = W / 2 - iw * scale / 2, oy = H / 2 - ih * scale / 2 + 20;
    var pts = [], row = 0;
    for (var y = step / 2; y < ih; y += step * 0.866, row++) {
      for (var x = (row % 2 ? step : step / 2); x < iw; x += step) {
        if (data[(Math.floor(y) * iw + Math.floor(x)) * 4 + 3] > 128) {
          pts.push({ x: ox + x * scale + (Math.random() - 0.5) * 2, y: oy + y * scale + (Math.random() - 0.5) * 2 });
        }
      }
    }
    return pts;
  }
  function logoClear() {
    logoDots.actors.forEach(function (p) { delete p.logo; });
    logoDots.actors = []; logoDots.extras = [];
    logoDots.on = logoDots.busy = false;
    document.documentElement.classList.remove("dots-dim", "dots-front");
  }
  function logoStart(now) {
    var T = logoTargets();
    if (!T.length) return;
    /* Chybějící tečky se na dobu skládání přidají, po rozpadu zase zmizí. */
    for (var i = particles.length; i < T.length; i++) {
      var extra = makeParticle(); extra.extra = true; logoDots.extras.push(extra);
    }
    var pool = particles.concat(logoDots.extras);
    pool.sort(function () { return Math.random() - 0.5; });
    /* Párování zleva doprava, ať se dráhy zbytečně nekříží. */
    pool = pool.slice(0, T.length).sort(function (a, b) { return a.x - b.x; });
    T.sort(function (a, b) { return a.x - b.x; });
    pool.forEach(function (p, k) {
      p.logo = { f: 0, e: 0, x: p.x, y: p.y, tx: T[k].x, ty: T[k].y, wait: Math.random() * 1.4, dur: 2 + Math.random() * 1.4,
                 out: 0.7 + Math.random() * 0.5, bend: (Math.random() - 0.5) * 140, phase: Math.random() * 6.28 };
    });
    logoDots.actors = pool;
    logoDots.on = logoDots.busy = true;
    logoDots.startedAt = now;
    document.documentElement.classList.add("dots-dim", "dots-front");
  }
  function logoWake() {
    logoDots.idleFrom = performance.now();
    if (!logoDots.on) return;
    logoDots.on = false;
    document.documentElement.classList.remove("dots-dim");
    /* rozutečení: krátké kopnutí, každá tečka svým směrem */
    logoDots.actors.forEach(function (p) {
      var dir = Math.random() * Math.PI * 2, k = (0.4 + Math.random() * 0.9) * p.logo.f;
      p.vx += Math.cos(dir) * k; p.vy += Math.sin(dir) * k;
    });
  }
  function logoStep(now) {
    var dt = Math.min(0.05, (now - logoDots.last) / 1000); logoDots.last = now;
    if (!logoDots.busy) {
      var idle = (now - logoDots.idleFrom) / 1000;
      if (idle < LOGO.waitEnd || document.hidden || !logoDots.img.complete || !logoDots.img.naturalWidth) return;
      var focused = document.activeElement;
      if (focused && /^(INPUT|TEXTAREA|SELECT)$/.test(focused.tagName)) return;
      var y = window.pageYOffset || 0, wait = LOGO.waitMid, atEnd = false;
      if (y < 80) wait = LOGO.waitTop;
      else if (!logoDots.endShown && y + window.innerHeight >= document.documentElement.scrollHeight - 40) { wait = LOGO.waitEnd; atEnd = true; }
      if (idle < wait) return;
      if (atEnd) logoDots.endShown = true;
      logoStart(now);
      return;
    }
    var age = (now - logoDots.startedAt) / 1000, left = 0;
    logoDots.actors.forEach(function (p) {
      var m = p.logo;
      if (!logoDots.on) m.f = Math.max(0, m.f - dt / m.out);
      else if (age >= m.wait) m.f = Math.min(1, m.f + dt / m.dur);
      left += m.f;
    });
    if (!logoDots.on && left === 0) logoClear();
  }
  /* Vykreslí tečku na cestě mezi její driftující pozicí (gx, gy) a místem v logu. */
  function logoDot(p, gx, gy, now) {
    var m = p.logo, f = m.f;
    var e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;
    var dx = m.tx - gx, dy = m.ty - gy, d = Math.hypot(dx, dy) || 1;
    var bend = Math.sin(Math.PI * e) * m.bend;
    var x = gx + dx * e - dy / d * bend + Math.sin(now / 800 + m.phase) * 1.3 * e;
    var y = gy + dy * e + dx / d * bend + Math.cos(now / 950 + m.phase) * 1.3 * e;
    ctx.beginPath();
    ctx.fillStyle = "hsla(" + p.hue + "," + (45 + 35 * e) + "%," + (62 + 4 * e) + "%," + (p.extra ? 0.9 * e : 0.55 + 0.35 * e) + ")";
    ctx.arc(x, y, p.size + (Math.max(1.5, p.size) - p.size) * e, 0, Math.PI * 2);
    ctx.fill();
  }
  function logoDrawExtras(now) {
    logoDots.extras.forEach(function (p) {
      if (!p.logo) return;
      p.a += p.da;
      p.x += Math.cos(p.a) * p.s + p.vx; p.y += Math.sin(p.a) * p.s + p.vy;
      p.vx *= 0.985; p.vy *= 0.985;
      logoDot(p, p.x, p.y, now);
    });
  }
  if (logoEnabled) {
    logoDots.img = new Image();
    logoDots.img.src = "assets/logo.webp";
    logoDots.last = logoDots.idleFrom = performance.now();
    var dotsVeil = document.createElement("div");
    dotsVeil.id = "dots-veil";
    dotsVeil.setAttribute("aria-hidden", "true");
    document.body.appendChild(dotsVeil);
    var logoPX = -1, logoPY = -1;
    window.addEventListener("mousemove", function (e) {
      if (Math.abs(e.clientX - logoPX) + Math.abs(e.clientY - logoPY) < 2) return;
      logoPX = e.clientX; logoPY = e.clientY; logoWake();
    }, { passive: true });
    ["mousedown", "wheel", "keydown", "touchstart", "scroll", "focusin"].forEach(function (type) {
      window.addEventListener(type, logoWake, { passive: true });
    });
    document.addEventListener("visibilitychange", logoWake);
    window.addEventListener("resize", function () { logoClear(); logoWake(); });
  }

  function drawParticles() {
    if (idleSleep) {
      /* usnuto: jen zkontrolovat, jestli už nemá naskočit logo z teček (probudí se i vstupem, viz bgPoke) */
      if (logoEnabled) logoStep(performance.now());
      if (!logoDots.busy && !logoDots.on) {
        sleepTimer = setTimeout(function () { sleepTimer = null; requestAnimationFrame(drawParticles); }, 1000);
        return;
      }
    }
    ctx.clearRect(0, 0, W, H);
    var now = performance.now();
    if (logoEnabled) logoStep(now);
    var linky = activeConfig.linky && !lowPower;
    var burst = heroFx.burst + pulseFx.v;
    var sy = window.pageYOffset || 0;
    var dy = reduceMotion ? 0 : Math.max(-80, Math.min(80, sy - lastScrollY));
    lastScrollY = sy;
    scrollVel += (Math.abs(dy) - scrollVel) * 0.12;
    scrollShift += (dy - scrollShift) * 0.18;
    if (scrollShift > -0.01 && scrollShift < 0.01) scrollShift = 0;
    var boost = 1 + burst * 5 + Math.min(scrollVel / 14, 3.5);
    var tdx = (tilt.x - tilt.px) * W * 0.16, tdy = (tilt.y - tilt.py) * H * 0.16;
    tilt.px = tilt.x; tilt.py = tilt.y;
    /* Hero burst (vázaný na scroll tam i zpět) jen ROZTAHUJE vykreslenou pozici
       od středu (p.x/p.y se nemění) → po návratu nahoru jsou částice zase na
       původních místech. Pulz při vstupu do sekce naopak částice opravdu
       POSUNE (kick vx/vy níže), ale každou v jejím vlastním náhodném směru
       (p.pa, viz pulse()) — radiální tlak ven by je s wrap-around nahnal do
       neviditelného pruhu u okraje. */
    burstView += (heroFx.burst - burstView) * 0.12;
    var bv = burstView > 0.001 ? burstView : 0;
    particles.forEach(function (p, idx) {
      if (scrollShift) p.y -= scrollShift * (0.06 + p.size * 0.07);
      if (tdx || tdy) { var depth = 0.3 + p.size * 0.35; p.x -= tdx * depth; p.y -= tdy * depth; }
      if (pulseFx.v > 0.001) {
        var pm = pulseFx.v * 0.07 * (0.6 + p.size * 0.2);
        p.vx += Math.cos(p.pa || 0) * pm;
        p.vy += Math.sin(p.pa || 0) * pm;
      }
      p.a += p.da;
      p.s += (p.ts - p.s) * 0.02; p.size += (p.tSize - p.size) * 0.02; p.hue += (p.tHue - p.hue) * 0.02;
      p.x += (Math.cos(p.a) * p.s + p.vx) * boost;
      p.y += (Math.sin(p.a) * p.s + p.vy) * boost;
      if (mouse.active) {
        var mdx = p.x - mouse.x, mdy = p.y - mouse.y;
        var dist = Math.sqrt(mdx * mdx + mdy * mdy);
        var radius = 130;
        if (dist < radius && dist > 0.1) {
          var force = (radius - dist) / radius * 0.6;
          p.vx += (mdx / dist) * force * 0.04;
          p.vy += (mdy / dist) * force * 0.04;
        }
      }
      p.vx *= 0.985; p.vy *= 0.985;
      if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10;
      if (p.y < -10) p.y = H + 10; if (p.y > H + 10) p.y = -10;

      var gx = p.x, gy = p.y;
      if (bv) {
        var k = bv * (0.45 + p.size * 0.15);
        gx += (p.x - W / 2) * k;
        gy += (p.y - H / 2) * k;
      }

      if (p.logo) {
        logoDot(p, gx, gy, now);
      } else {
        ctx.beginPath();
        ctx.fillStyle = "hsla(" + p.hue + ",45%,62%,.55)";
        ctx.arc(gx, gy, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      if (linky && !p.logo) {
        for (var j = idx + 1; j < particles.length; j++) {
          var q = particles[j];
          if (q.logo) continue;
          var qx = q.x, qy = q.y;
          if (bv) {
            var qk = bv * (0.45 + q.size * 0.15);
            qx += (q.x - W / 2) * qk;
            qy += (q.y - H / 2) * qk;
          }
          var ddx = gx - qx, ddy = gy - qy;
          var dSq = ddx * ddx + ddy * ddy;
          /* Cheap squared-distance check first, so Math.sqrt only runs for
             the (usually small) subset of pairs actually close enough to
             draw — most pairs on a spread-out canvas are far apart and never
             need the sqrt at all. */
          if (dSq < LINK_DIST_SQ) {
            var d = Math.sqrt(dSq);
            ctx.strokeStyle = "hsla(" + p.hue + ",45%,62%," + (0.12 * (1 - d / LINK_DIST)) + ")";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(gx, gy);
            ctx.lineTo(qx, qy);
            ctx.stroke();
          }
        }
      }
    });
    logoDrawExtras(now);
    requestAnimationFrame(drawParticles);
  }
  drawParticles(); // always draw, just fewer particles when lowPower

  /* ---------------- Pinned scrollytelling: section 2 (web/e-shop) a 3 (portrét) ----------------
     Text se odhaluje přes onEnter/onLeave (jistý jednorázový tween, nezávislý na scrubu),
     grafika vpravo má navíc jemný scrub parallax rotace/scale během pinu. */
  function revealIn(targets, delay) {
    gsap.to(targets, { y: 0, opacity: 1, stagger: 0.15, duration: 0.7, delay: delay || 0, ease: "power2.out", overwrite: "auto" });
  }
  function revealOut(targets) {
    gsap.to(targets, { y: -30, opacity: 0, stagger: 0.08, duration: 0.5, ease: "power2.in", overwrite: "auto" });
  }
  /* Pin-graphic line-art symbols (abstract SVG shapes) "draw themselves" via
     stroke-dasharray/-dashoffset rather than GSAP's paid DrawSVGPlugin, which
     isn't in the free cdnjs bundle this project uses. */
  function prepSymbol(graphic) {
    if (!graphic) return [];
    var shapes = gsap.utils.toArray(graphic.querySelectorAll(".pin-symbol .pin-stroke"));
    return shapes.map(function (el) {
      var len = el.getTotalLength();
      gsap.set(el, { strokeDasharray: len, strokeDashoffset: len });
      return { el: el, len: len };
    });
  }
  function drawSymbolIn(entries) {
    entries.forEach(function (e) {
      gsap.to(e.el, { strokeDashoffset: 0, duration: 1, ease: "power2.inOut", overwrite: "auto" });
    });
  }
  function drawSymbolOut(entries) {
    entries.forEach(function (e) {
      gsap.set(e.el, { strokeDashoffset: e.len });
    });
  }
  /* Small satellite "accent" dots pop in after the line-art draws, each with
     a companion "halo" ring that pulses outward like a radar ping
     (outside lowPower, where a static dot is simpler and cheaper). The dots'
     one-shot pop-in uses GSAP; the halo's continuous pulse is a plain CSS
     class toggle (see @keyframes pinHaloPulse in style.css) rather than an
     infinitely-repeating GSAP tween, since that runs alongside ScrollTrigger's
     pin scrub and the particle canvas's rAF loop on the same thread. */
  function prepAccents(graphic) {
    if (!graphic) return { dots: [], halos: [] };
    var dots = gsap.utils.toArray(graphic.querySelectorAll(".pin-symbol .accent-dot"));
    var halos = gsap.utils.toArray(graphic.querySelectorAll(".pin-symbol .accent-halo"));
    if (dots.length) gsap.set(dots, { opacity: 0, scale: 0.3, transformOrigin: "50% 50%" });
    return { dots: dots, halos: halos };
  }
  function drawAccentsIn(accents) {
    accents.dots.forEach(function (d, i) {
      gsap.killTweensOf(d);
      gsap.to(d, { opacity: 1, scale: 1, duration: 0.5, delay: 0.3 + i * 0.12, ease: "back.out(2)", overwrite: "auto" });
    });
    if (lowPower) return;
    accents.halos.forEach(function (h, i) {
      h.style.animationDelay = (0.6 + i * 0.25) + "s";
      h.classList.add("pulsing");
    });
  }
  function drawAccentsOut(accents) {
    accents.dots.forEach(function (d) {
      gsap.killTweensOf(d);
      gsap.set(d, { opacity: 0, scale: 0.3 });
    });
    accents.halos.forEach(function (h) {
      h.classList.remove("pulsing");
    });
  }
  /* Photo card stack (portrait section): N stacked photos fanned behind a
     flat front card. A single 0-1 scalar drives all cards at once — card i
     is "front" when active (progress * (n-1)) crosses i, entering from its
     fanned rest pose over the unit before and exiting over the unit after,
     so consecutive cards crossfade/swap in the same window. */
  function cardStackedPose(i) {
    var dir = i % 2 === 0 ? 1 : -1;
    return { opacity: 1, x: 0, y: 12 + i * 12, rotate: dir * (5 + i * 3), scale: 0.94 - i * 0.06 };
  }
  function cardFrontPose() {
    return { opacity: 1, x: 0, y: 0, rotate: 0, scale: 0.94 };
  }
  function cardExitPose() {
    return { opacity: 0, x: 0, y: -80, rotate: -12, scale: 0.86 };
  }
  /* Mobile has no scroll-scrub to drive updateCardStack, so the fanned photos
     would otherwise sit frozen on card 0 forever. Autoplay rotates the "front"
     slot on a timer instead: whichever card is `offset` steps behind the
     current front (cyclically) gets that offset's stacked pose, so the deck
     keeps its fanned look while cycling through every photo. zIndex is
     reassigned each tick (front on top, deeper offsets below) since a fixed
     stacking order would let a "behind" card cover the new front card. */
  function startCardAutoplay(cards, interval) {
    var n = cards.length;
    if (n < 2) return null;
    var front = 0, timer = null, resumeT = null;
    var box = cards[0].parentNode;
    function offsetOf(i, idx) { return (i - idx + n) % n; }
    function poseFor(offset) { return offset === 0 ? cardFrontPose() : cardStackedPose(offset - 1); }
    function killTl() { if (cards._autoTl) { cards._autoTl.kill(); cards._autoTl = null; } }
    /* Tečky pod balíčkem: ukazují, kolikátá fotka je vpředu (a naznačují, že je
       to balíček, který jde listovat). Vytvoří se jednou, při dalších startech se
       jen přepínají. */
    if (!box._dots) {
      var wrap = document.createElement("div");
      wrap.className = "deck-dots";
      wrap.setAttribute("aria-hidden", "true");
      box._dots = [];
      for (var d = 0; d < n; d++) { var dot = document.createElement("i"); wrap.appendChild(dot); box._dots.push(dot); }
      box.appendChild(wrap);
    }
    function updateDots() { box._dots.forEach(function (dot, i) { dot.classList.toggle("is-on", i === front); }); }
    /* Úvodní seskládání balíčku. */
    function setup(idx) {
      killTl();
      updateDots();
      cards.forEach(function (card, i) {
        var o = offsetOf(i, idx);
        gsap.set(card, { zIndex: n - o });
        var pose = poseFor(o);
        pose.duration = 0.9; pose.ease = "power2.inOut"; pose.overwrite = "auto";
        gsap.to(card, pose);
      });
    }
    /* Jeden krok: přední fotka odletí (nahoru při autoplayi, do strany při swipu)
       a zmizí (zůstává nad všemi), ostatní se posunou o místo dopředu, a teprve až
       je odlétnutá karta neviditelná, tiše se přesune úplně dozadu a vyplave. Dřív
       se z-index všech karet přepsal na začátku přechodu, zatímco byly plně
       viditelné — stará přední fotka tím skokem "spadla" pod ostatní, což vypadalo
       jako probliknutí. Z-index viditelné karty se teď nikdy nemění tak, aby se
       změnilo pořadí překrytí. dir = ±1 → odlet do strany (swipe). */
    function advance(dir) {
      var old = front;
      front = (front + 1) % n;
      updateDots();
      killTl();
      var tl = gsap.timeline();
      cards._autoTl = tl;
      gsap.set(cards[old], { zIndex: n + 1 });
      cards.forEach(function (card, i) {
        if (i === old) return;
        var o = offsetOf(i, front);
        gsap.set(card, { zIndex: n - o });
        var pose = poseFor(o);
        pose.duration = 0.8; pose.ease = "power2.inOut";
        tl.to(card, pose, 0);
      });
      var exit = dir ? { opacity: 0, x: dir * 380, y: -24, rotate: dir * 22, scale: 0.9 } : cardExitPose();
      exit.duration = dir ? 0.42 : 0.55; exit.ease = "power2.in";
      tl.to(cards[old], exit, 0);
      var back = cardStackedPose(n - 2);
      back.opacity = 0; back.zIndex = 1;
      tl.set(cards[old], back);
      tl.to(cards[old], { opacity: 1, duration: 0.5, ease: "power1.out" });
    }
    function autoStep() { advance(); }
    function startTimer() { clearInterval(timer); timer = setInterval(autoStep, interval || 3200); }
    function scheduleResume(ms) {
      clearTimeout(resumeT);
      resumeT = setTimeout(startTimer, ms);
    }

    /* Swipe: přední karta jde za prstem (x + náklon), ostatní se úměrně posunou
       dopředu; po puštění buď odletí (dost daleko/rychle), nebo se pružně vrátí.
       Vodorovné tažení řeší pointer events, svislé nechává prohlížeči
       (touch-action: pan-y), takže se stránka dál scrolluje. Autoplay se při
       dotyku zastaví a po pár vteřinách klidu naběhne znovu. */
    var tracking = false, dragging = false, sx = 0, sy = 0, st = 0, dx = 0, pid = null;
    function settleOthers(dur) {
      cards.forEach(function (card, i) {
        if (i === front) return;
        var pose = poseFor(offsetOf(i, front));
        pose.duration = dur; pose.ease = "power2.out"; pose.overwrite = "auto";
        gsap.to(card, pose);
      });
    }
    function snapBack() {
      var pose = cardFrontPose();
      pose.duration = 0.55; pose.ease = "back.out(1.8)"; pose.overwrite = "auto";
      gsap.to(cards[front], pose);
      settleOthers(0.4);
    }
    function onDown(e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      tracking = true; dragging = false; dx = 0;
      sx = e.clientX; sy = e.clientY; st = e.timeStamp; pid = e.pointerId;
      clearInterval(timer); timer = null; clearTimeout(resumeT);
    }
    function onMove(e) {
      if (!tracking || e.pointerId !== pid) return;
      var mx = e.clientX - sx, my = e.clientY - sy;
      if (!dragging) {
        if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my) * 1.2) {
          dragging = true;
          try { box.setPointerCapture(pid); } catch (err) {}
          /* rozběhnutý krok autoplaye se doběhne až teď, když je jisté, že jde o
             vodorovný tah — kdyby se doběhl už při dotyku, "cukl" by balíček i když
             uživatel jen scrolluje stránku přes fotky */
          if (cards._autoTl) { cards._autoTl.progress(1); cards._autoTl = null; }
          gsap.killTweensOf(cards[front]);
        } else return;
      }
      dx = mx;
      var p = Math.min(Math.abs(dx) / 140, 1) * 0.6;
      gsap.set(cards[front], { x: dx, y: -Math.abs(dx) * 0.05, rotate: gsap.utils.clamp(-22, 22, dx * 0.07) });
      cards.forEach(function (card, i) {
        if (i === front) return;
        var o = offsetOf(i, front);
        gsap.set(card, blendPose(poseFor(o), poseFor(o - 1), p));
      });
    }
    function onUp(e) {
      if (!tracking || e.pointerId !== pid) return;
      tracking = false;
      if (!dragging) { scheduleResume(0); return; }
      dragging = false;
      var v = Math.abs(dx) / Math.max(e.timeStamp - st, 1);
      if (Math.abs(dx) > 70 || (v > 0.5 && Math.abs(dx) > 30)) {
        advance(dx > 0 ? 1 : -1);
        scheduleResume(0);
      } else {
        snapBack();
        scheduleResume(0);
      }
    }
    function onCancel(e) {
      if (!tracking || e.pointerId !== pid) return;
      tracking = false;
      if (dragging) { dragging = false; snapBack(); }
      scheduleResume(0);
    }
    box.style.touchAction = "pan-y";
    box.addEventListener("pointerdown", onDown);
    box.addEventListener("pointermove", onMove);
    box.addEventListener("pointerup", onUp);
    box.addEventListener("pointercancel", onCancel);

    setup(front);
    startTimer();
    return {
      stop: function () {
        clearInterval(timer); clearTimeout(resumeT);
        box.removeEventListener("pointerdown", onDown);
        box.removeEventListener("pointermove", onMove);
        box.removeEventListener("pointerup", onUp);
        box.removeEventListener("pointercancel", onCancel);
        box.style.touchAction = "";
        tracking = false; dragging = false;
        killTl();
      }
    };
  }
  function blendPose(a, b, t) {
    var out = {};
    Object.keys(a).forEach(function (key) { out[key] = a[key] + (b[key] - a[key]) * t; });
    return out;
  }
  /* Section-web pin-graphic: "code" crossfades into a page "wireframe" as the
     pin scrubs. A single 0-1 progress drives both layers via opacity/blur —
     crossfade happens over the middle stretch of the scrub so each layer
     holds fully readable at the pin's ends, not mid-fade. */
  function prepCodeMorph(graphic) {
    if (!graphic) return null;
    var morph = graphic.querySelector(".code-wire-morph");
    if (!morph) return null;
    return { code: morph.querySelector(".code-layer"), wire: morph.querySelector(".wireframe-layer") };
  }
  function updateCodeMorph(morph, progress) {
    if (!morph) return;
    var t = gsap.utils.clamp(0, 1, (progress - 0.2) / 0.6);
    var codeVars = { opacity: 1 - t, y: t * -14 };
    var wireVars = { opacity: t, y: (1 - t) * 14 };
    /* filter (blur) skipped on weakHardware: this runs on every scroll tick
       while the pin is scrubbing, so an animated blur *radius* here is the
       one most directly tied to visible scroll jank. See weakHardware
       comment near the top of the file. */
    if (!weakHardware) {
      codeVars.filter = "blur(" + (t * 2) + "px)";
      wireVars.filter = "blur(" + ((1 - t) * 2) + "px)";
    }
    gsap.set(morph.code, codeVars);
    gsap.set(morph.wire, wireVars);
  }
  /* Section-marketing pin-graphic: same crossfade timing as the section-web
     code→wireframe morph above, but the "after" layer is an analytics
     dashboard whose bar heights and stat counters are also driven straight
     off progress so they land at their final values exactly as the dashboard
     finishes fading in. */
  function prepSerpMorph(graphic) {
    if (!graphic) return null;
    var morph = graphic.querySelector(".serp-dash-morph");
    if (!morph) return null;
    return {
      serp: morph.querySelector(".serp-layer"),
      dash: morph.querySelector(".dash-layer"),
      bars: gsap.utils.toArray(morph.querySelectorAll(".dash-bar")).map(function (bar) {
        /* cílová výška je pevná, animuje se jen scaleY od paty (bez layoutu při každém snímku) */
        bar.style.height = bar.dataset.h + "%";
        bar.style.transformOrigin = "50% 100%";
        return bar;
      }),
      stats: gsap.utils.toArray(morph.querySelectorAll(".dash-stat-value"))
    };
  }
  function updateSerpMorph(morph, progress) {
    if (!morph) return;
    var t = gsap.utils.clamp(0, 1, (progress - 0.2) / 0.6);
    var serpVars = { opacity: 1 - t, y: t * -14 };
    var dashVars = { opacity: t, y: (1 - t) * 14 };
    /* see updateCodeMorph's weakHardware comment: same reasoning applies here. */
    if (!weakHardware) {
      serpVars.filter = "blur(" + (t * 2) + "px)";
      dashVars.filter = "blur(" + ((1 - t) * 2) + "px)";
    }
    gsap.set(morph.serp, serpVars);
    gsap.set(morph.dash, dashVars);
    morph.bars.forEach(function (bar) {
      gsap.set(bar, { scaleY: t });
    });
    morph.stats.forEach(function (stat) {
      stat.textContent = (t * parseFloat(stat.dataset.target)).toFixed(1) + stat.dataset.suffix;
    });
  }
  function updateCardStack(cards, progress) {
    var n = cards.length;
    if (!n) return;
    var active = progress * Math.max(1, n - 1);
    cards.forEach(function (card, i) {
      var t = active - i;
      var pose;
      if (t <= -1) pose = cardStackedPose(i);
      else if (t < 0) pose = blendPose(cardStackedPose(i), cardFrontPose(), t + 1);
      else if (t < 1) pose = (i === n - 1) ? cardFrontPose() : blendPose(cardFrontPose(), cardExitPose(), t);
      else pose = (i === n - 1) ? cardFrontPose() : cardExitPose();
      gsap.set(card, pose);
    });
  }

  /* ---------------- "Epic" reveal choreography (jen desktop, !lowPower) ----------------
     Každý typ prvku v pinnuté sekci se odkrývá jinak (wipe nadpisu, roztažený
     eyebrow, blur-in odstavců, 3D naskočení karet, pop tlačítka) místo jednoho
     generického fade-up. epicFrom() = výchozí skrytý stav, epicTo() = cílový.
     Výstup (epicOut) odletí nahoru a po dokončení vrátí prvek do epicFrom(),
     aby se při dalším vstupu efekt přehrál znovu. overwrite: true je tu
     bezpečné — cílí jen na DOM prvky, ne na sdílené proxy objekty. */
  var epicBlur = !weakHardware;
  function epicFrom(el) {
    if (el.classList.contains("value-card")) return { y: 90, rotationX: -40, opacity: 0, transformPerspective: 900 };
    if (el.classList.contains("feature-card")) return { y: 70, rotationX: -35, scale: 0.85, opacity: 0, transformPerspective: 900 };
    if (el.tagName === "H2") return { clipPath: "inset(0 100% 0 0)", x: -50, y: 0, opacity: 1 };
    if (el.classList.contains("eyebrow")) return { x: -30, opacity: 0, letterSpacing: "0.5em" };
    if (el.classList.contains("pill-btn")) return { y: 30, scale: 0.7, opacity: 0 };
    return epicBlur ? { y: 40, opacity: 0, filter: "blur(8px)" } : { y: 40, opacity: 0 };
  }
  function epicTo(el) {
    if (el.classList.contains("value-card")) return { y: 0, rotationX: 0, opacity: 1, duration: 0.9, ease: "back.out(1.4)" };
    if (el.classList.contains("feature-card")) return { y: 0, rotationX: 0, scale: 1, opacity: 1, duration: 0.9, ease: "back.out(1.5)" };
    if (el.tagName === "H2") return { clipPath: "inset(0 0% 0 0)", x: 0, duration: 1, ease: "power3.out" };
    if (el.classList.contains("eyebrow")) return { x: 0, opacity: 1, letterSpacing: "0.2em", duration: 0.8, ease: "power3.out" };
    if (el.classList.contains("pill-btn")) return { y: 0, scale: 1, opacity: 1, duration: 0.7, ease: "back.out(1.7)" };
    return epicBlur
      ? { y: 0, opacity: 1, filter: "blur(0px)", duration: 0.8, ease: "power2.out", onComplete: function () { gsap.set(el, { clearProps: "filter" }); } }
      : { y: 0, opacity: 1, duration: 0.8, ease: "power2.out" };
  }
  function epicInit(els) { hlToggle(els, false); els.forEach(function (el) { gsap.set(el, epicFrom(el)); }); }
  function epicIn(els) {
    hlToggle(els, true);
    els.forEach(function (el, i) {
      var vars = epicTo(el);
      vars.delay = i * 0.12;
      vars.overwrite = true;
      gsap.to(el, vars);
    });
  }
  function epicOut(els) {
    gsap.to(els, {
      y: -30, opacity: 0, stagger: 0.06, duration: 0.5, ease: "power2.in", overwrite: true,
      onComplete: function () { epicInit(els); }
    });
  }

  /* Mobil: wipe nadpisu sekce. Dřív byl přímo navázaný na pohyb prstu (scrub),
     ale mobilní prohlížeče hlásí pozici scrollu hrubě a se zpožděním, takže se
     animace při přijíždění nadpisu trhala. Teď je to jednorázová časová
     animace spuštěná při vstupu (a plynule vrácená při scrollu zpět), která
     na škubání scrollu nezávisí. */
  /* Mobil: ghost titulek sekce (nahoře, jako titulek kapitoly) driftuje horizontálně
     podle scrollu a podle rychlosti scrollu se naklání (viz skew ticker dole).
     Cíle skew se sbírají do polí, ať je ticker jeden pro všechny. */
  var skewGhosts = [], skewHeads = [], ghostFontsRefresh = false;
  function mobileGhost(ghost, section) {
    skewGhosts.push(ghost);
    /* data-wrap (GOOGLE ADS): na mobilu na víc řádků — slova pod sebe, takže se
       dopočítá větší písmo. Jen DOM na mobilu, desktop zůstává jednořádkový. */
    var lines = 1;
    if (ghost.hasAttribute("data-wrap") && !ghost.querySelector("span")) {
      var words = ghost.textContent.trim().split(/\s+/);
      lines = words.length;
      ghost.textContent = "";
      var wrap = document.createElement("span");
      words.forEach(function (w, i) {
        if (i) wrap.appendChild(document.createElement("br"));
        wrap.appendChild(document.createTextNode(w));
      });
      ghost.appendChild(wrap);
    } else if (ghost.querySelector("span")) {
      lines = ghost.querySelectorAll("br").length + 1;
    }
    /* pivot skew na spodku boxu (= základna písmen) */
    gsap.set(ghost, { transformOrigin: "50% 100%" });
    /* Titulek se vždy vejde celý: velikost písma se dopočítá tak, aby nápis zabral
       ~78 % šířky okna (kratší slova jsou větší, dlouhé menší). Dřív se posouval
       přes okraj a z "WEB" zbylo čitelné jen "EB". Nad obsahem
       dostane sekce místo (padding-top), ať ho nepřekrývá eyebrow/h2. Přepočítává
       se při refreshi. */
    function fit() {
      ghost.style.fontSize = "100px";
      var r = document.createRange(); r.selectNodeContents(ghost);
      var w = r.getBoundingClientRect().width || 1;
      var size = Math.max(44, Math.min(150, 100 * document.documentElement.clientWidth * 0.78 / w));
      ghost.style.fontSize = size.toFixed(1) + "px";
      section.style.paddingTop = Math.ceil(size * (lines > 1 ? 0.96 * lines : 0.8) + 24 + 22) + "px";
    }
    fit();
    ScrollTrigger.addEventListener("refreshInit", fit);
    if (!ghostFontsRefresh && document.fonts && document.fonts.ready) {
      ghostFontsRefresh = true;
      document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
    }
    /* jemný drift ±9 % šířky po dobu, co je titulek v okně; nikdy nevyjede z obrazovky */
    gsap.fromTo(ghost, { x: function () { return document.documentElement.clientWidth * 0.09; } }, {
      x: function () { return -document.documentElement.clientWidth * 0.09; },
      ease: "none",
      scrollTrigger: { trigger: ghost, start: "top bottom", end: "bottom top", scrub: 0.8, invalidateOnRefresh: true }
    });
  }
  function mobileWipe(h2) {
    skewHeads.push(h2);
    gsap.set(h2, { clipPath: "inset(0 100% 0 0)", x: -24 });
    ScrollTrigger.create({
      trigger: h2,
      start: "top 88%",
      onEnter: function () {
        gsap.to(h2, { clipPath: "inset(0 0% 0 0)", x: 0, duration: 0.9, ease: "power3.out", overwrite: true });
      },
      onLeaveBack: function () {
        gsap.to(h2, { clipPath: "inset(0 100% 0 0)", x: -24, duration: 0.5, ease: "power2.in", overwrite: true });
      }
    });
  }

  function buildPinned(sectionId, panelSelector) {
    var section = document.getElementById(sectionId);
    var textEls = gsap.utils.toArray(panelSelector + " .fade-el");
    var graphic = section.querySelector(".pin-graphic");
    var cards = graphic ? gsap.utils.toArray(graphic.querySelectorAll(".photo-card")) : [];
    var symbolEntries = prepSymbol(graphic);
    var accentDots = prepAccents(graphic);
    var codeMorph = prepCodeMorph(graphic);
    var serpMorph = prepSerpMorph(graphic);
    /* Grafika má sama třídu .fade-el, takže je v textEls — v desktop cestě ji
       z epic choreografie vyjímám a řídím zvlášť (3D vlet ze své strany). */
    var epicEls = textEls.filter(function (el) { return el !== graphic; });
    var ghost = section.querySelector(".section-ghost");
    var gdir = graphic && graphic.getBoundingClientRect().left > window.innerWidth / 2 ? 1 : -1;
    function graphicFrom() {
      return { opacity: 0, scale: 0.7, rotationY: gdir * 55, rotationX: 10, x: gdir * 120, transformPerspective: 1000 };
    }
    /* mobil: h2 se odkrývá scrubovaným wipe (viz níž), proto není v jednorázovém fade-up */
    var mobH2 = mobileFx ? textEls.filter(function (el) { return el.tagName === "H2"; }) : [];
    /* mobil: karty ve stejné řadě naskakují po skupinách s odstupem (batch), ne každá zvlášť */
    var mobCards = mobileFx ? textEls.filter(function (el) { return el.classList.contains("feature-card"); }) : [];
    var plainEls = textEls.filter(function (el) { return mobH2.indexOf(el) < 0 && mobCards.indexOf(el) < 0; });
    if (lowPower) {
      gsap.set(plainEls, { y: 28, opacity: 0 });
      if (mobCards.length) gsap.set(mobCards, { y: 28, opacity: 0 });
      if (graphic) gsap.set(graphic, { scale: 0.94, rotate: -2, opacity: 0 });
    } else {
      epicInit(epicEls);
      if (graphic) gsap.set(graphic, graphicFrom());
      if (ghost) gsap.set(ghost, { xPercent: 10 });
    }
    if (cards.length) {
      cards.forEach(function (card, i) { gsap.set(card, { zIndex: cards.length - i }); });
      updateCardStack(cards, 0);
    }
    if (codeMorph) updateCodeMorph(codeMorph, 0);
    if (serpMorph) updateSerpMorph(serpMorph, 0);

    function enterGraphic(self) {
      if (!graphic) return;
      gsap.to(graphic, { opacity: 1, scale: 1, rotationY: 0, rotationX: 0, x: 0, duration: 1.1, ease: "power3.out", overwrite: "auto" });
      if (cards.length) updateCardStack(cards, self.progress);
      else if (codeMorph) updateCodeMorph(codeMorph, self.progress);
      else if (serpMorph) updateSerpMorph(serpMorph, self.progress);
    }

    /* lowPower never scrubs the pin, so there's no continuous scroll progress
       to drive the code→wireframe / SERP→dashboard morphs. On mobile (not
       just reduced-motion desktop), yoyo them back and forth continuously
       while the graphic is in view — a single one-shot play looked "dead"
       next to the portrait section's card autoplay, which keeps cycling
       indefinitely. Same "pause, stop, hide" gate as the card autoplay below:
       only auto-loop when isMobile && !reduceMotion; a reduced-motion visitor
       (mobile or desktop) gets a single one-shot reveal instead. */
    function playCodeMorphOnce() {
      if (!codeMorph) return;
      var proxy = { t: 0 };
      gsap.to(proxy, {
        t: 1, duration: 1.1, ease: "power2.inOut",
        onUpdate: function () { updateCodeMorph(codeMorph, proxy.t); }
      });
    }
    function playSerpMorphOnce() {
      if (!serpMorph) return;
      var proxy = { t: 0 };
      gsap.to(proxy, {
        t: 1, duration: 1.1, ease: "power2.inOut",
        onUpdate: function () { updateSerpMorph(serpMorph, proxy.t); }
      });
    }
    if (lowPower) {
      /* Unlike the desktop pin (whose scrub loops continuously while pinned),
         mobile has no pin at all — each section only gets a single scroll pass.
         Resetting on onLeave/onLeaveBack and replaying on onEnter/onEnterBack
         keeps the reveal alive across repeated scroll-throughs, and the loop
         tweens/interval below keep it animating continuously for as long as
         the graphic stays in view. */
      var autoplayInterval = null;
      function enterEl(el) {
        gsap.to(el, { y: 0, opacity: 1, scale: 1, rotate: 0, duration: 0.9, ease: "power3.out", overwrite: "auto" });
        hlToggle([el], true);
        if (el === graphic) {
          drawSymbolIn(symbolEntries); drawAccentsIn(accentDots);
          /* gated on isMobile (not the broader lowPower/reduceMotion flag): a visitor
             with prefers-reduced-motion on desktop shouldn't get an unrequested
             auto-rotating carousel, per WCAG's "pause, stop, hide" guidance on
             auto-updating content. */
          if (cards.length && isMobile && !reduceMotion && !autoplayInterval) {
            autoplayInterval = startCardAutoplay(cards, 2600);
          }
          /* mobileFx: morf řídí scroll (viz níže), ne časovač */
          if (codeMorph && !mobileFx) playCodeMorphOnce();
          if (serpMorph && !mobileFx) playSerpMorphOnce();
        }
      }
      /* gentle = prvek je ještě vidět (scroll zpět nad jeho vstupní bod) → plynulé
         vyblednutí; jinak je už celý mimo obrazovku a stačí tichý reset, aby se
         efekt při návratu přehrál znovu. Okamžitý reset viditelného prvku
         (dřív už při `bottom 12%`) působil jako trhání. */
      function leaveEl(el, gentle) {
        var hide = el === graphic ? { y: 28, opacity: 0, scale: 0.94, rotate: -2 } : { y: 28, opacity: 0 };
        hlToggle([el], false);
        if (gentle) {
          hide.duration = 0.35; hide.ease = "power2.in"; hide.overwrite = "auto";
          gsap.to(el, hide);
        } else {
          gsap.set(el, hide);
        }
        if (el === graphic) {
          drawSymbolOut(symbolEntries); drawAccentsOut(accentDots);
          if (autoplayInterval) { autoplayInterval.stop(); autoplayInterval = null; }
          if (cards._autoTl) { cards._autoTl.kill(); cards._autoTl = null; }
          if (codeMorph && !mobileFx) updateCodeMorph(codeMorph, 0);
          if (serpMorph && !mobileFx) updateSerpMorph(serpMorph, 0);
          if (cards.length) updateCardStack(cards, 0);
        }
      }
      if (mobileFx) {
        /* nadpis: wipe zleva (časová animace spuštěná při vstupu, viz mobileWipe) */
        mobH2.forEach(mobileWipe);
        if (ghost) mobileGhost(ghost, section);
        /* Morf grafiky (kód → wireframe, SERP → dashboard) jde podle toho, jak grafika
           projíždí obrazovkou: scrolluješ a web/dashboard se před očima "skládá".
           Dřív běžela smyčka na časovač. Scrub s vyhlazením (0.6) kryje hrubý scroll;
           morf je jen opacity/transform, takže to unese. Trigger je rodičovský
           sloupec (ne grafika), aby ho neposouvala její vlastní transformace. */
        if (graphic && (codeMorph || serpMorph)) {
          var morphProxy = { t: 0 };
          gsap.to(morphProxy, {
            t: 1, ease: "none",
            onUpdate: function () {
              if (codeMorph) updateCodeMorph(codeMorph, morphProxy.t);
              if (serpMorph) updateSerpMorph(serpMorph, morphProxy.t);
            },
            scrollTrigger: { trigger: graphic.parentElement, start: "top 82%", end: "top 28%", scrub: 0.6 }
          });
        }
        if (mobCards.length) {
          var cardsIn = function (batch) { gsap.to(batch, { y: 0, opacity: 1, duration: 0.9, ease: "power3.out", stagger: 0.14, overwrite: "auto" }); };
          ScrollTrigger.batch(mobCards, {
            start: "top 90%", end: "bottom top",
            onEnter: cardsIn, onEnterBack: cardsIn,
            onLeave: function (batch) { gsap.set(batch, { y: 28, opacity: 0 }); },
            onLeaveBack: function (batch) { gsap.to(batch, { y: 28, opacity: 0, duration: 0.35, ease: "power2.in", overwrite: "auto" }); }
          });
        }
        /* grafika jede o něco pomaleji než text → hloubka (jen yPercent, aby
           se nepralo s enterEl/leaveEl, které animují y/scale/rotate) */
        if (graphic) {
          gsap.fromTo(graphic, { yPercent: 14 }, {
            yPercent: -14, ease: "none",
            scrollTrigger: { trigger: section, start: "top bottom", end: "bottom top", scrub: 0.8 }
          });
        }
      }
      plainEls.concat(graphic ? [graphic] : []).forEach(function (el) {
        ScrollTrigger.create({
          trigger: el, start: "top 88%", end: "bottom top",
          onEnter: function () { enterEl(el); },
          onEnterBack: function () { enterEl(el); },
          onLeave: function () { leaveEl(el); },
          onLeaveBack: function () { leaveEl(el, true); }
        });
      });
      return;
    }

    /* Viditelnost obsahu sekce (reveal) řídí tři triggery:
       - preview: sekce přijíždí zespodu (její vršek je v ~55 % okna) → obsah se
         odhalí už teď, ne až v pinu (jinak by pod odjíždějící předchozí sekcí
         zela prázdná obrazovka). Sekce Web ho nemá: navazuje na pinnuté hero.
       - pin: stejný reveal jako záloha (flag `shown` zabrání dvojímu přehrání)
         + pulse částic.
       - exit: sekce po konci pinu celá odjela nad okno → tichý reset bez
         viditelné animace; při scrollu zpět se obsah přehraje dřív, než se
         sekce dostane do pinu. Obsah po konci pinu NEmizí hned (dřív epicOut
         na konci pinu = ~1 výška okna prázdného scrollu). */
    var shown = false;
    var preview = sectionId !== "section-web";
    function showAll(self) {
      if (shown) return;
      shown = true;
      epicIn(epicEls); enterGraphic(self); drawSymbolIn(symbolEntries); drawAccentsIn(accentDots);
    }
    function hideAnimated() {
      shown = false;
      epicOut(epicEls);
      if (graphic) { var back = graphicFrom(); back.duration = 0.6; back.ease = "power2.in"; back.overwrite = "auto"; gsap.to(graphic, back); }
      drawSymbolOut(symbolEntries); drawAccentsOut(accentDots);
    }
    function hideSilent() {
      shown = false;
      gsap.killTweensOf(epicEls);
      epicInit(epicEls);
      if (graphic) { gsap.killTweensOf(graphic); gsap.set(graphic, graphicFrom()); }
      drawSymbolOut(symbolEntries); drawAccentsOut(accentDots);
    }

    var pinST = ScrollTrigger.create({
      trigger: section,
      start: "top top",
      end: "+=1600",
      pin: true,
      invalidateOnRefresh: true,
      anticipatePin: pinAnticipate,
      onEnter: function (self) { showAll(self); pulse(); },
      onEnterBack: function (self) { showAll(self); pulse(); },
      onLeaveBack: function () { if (!preview) hideAnimated(); },
      onUpdate: function (self) {
        if (ghost) gsap.set(ghost, { xPercent: 10 - self.progress * 40 });
        if (cards.length) { updateCardStack(cards, self.progress); }
        else if (codeMorph) { updateCodeMorph(codeMorph, self.progress); }
        else if (serpMorph) { updateSerpMorph(serpMorph, self.progress); }
        else if (graphic) { gsap.set(graphic, { rotate: -6 + self.progress * 10 }); }
      }
    });

    if (preview) {
      ScrollTrigger.create({
        start: function () { return pinST.start - window.innerHeight * 0.55; },
        end: function () { return pinST.start - window.innerHeight * 0.55 + 1; },
        invalidateOnRefresh: true,
        onEnter: function () { showAll(pinST); },
        onLeaveBack: function () { hideAnimated(); }
      });
    }
    ScrollTrigger.create({
      start: function () { return pinST.end + section.offsetHeight; },
      end: function () { return pinST.end + section.offsetHeight + 1; },
      invalidateOnRefresh: true,
      onEnter: hideSilent,
      onLeaveBack: function () { showAll(pinST); }
    });
  }
  buildPinned("section-web", "#section-web");
  buildPinned("section-marketing", "#section-marketing");
  buildPinned("section-portrait", "#section-portrait");

  /* Hero: připnutá scrollytelling scéna (scrub, vázané na scroll, plně
     reverzibilní). Hero se po dobu své vlastní výšky přišpendlí (pin bez
     pinSpacing, takže nepřidává žádný scroll navíc) a během toho:
       - nadpis h1 se po písmenech rozletí od středu (split na .split-char),
       - role-line/lead odplují nahoru s blurem, kontakty a tlačítko dolů,
       - graf s kódem se zvětší, natočí v 3D a "přeletí" přes obrazovku,
       - celý obsah zoomuje dopředu a na konci zmizí do sekce Web & e-shop,
       - částice na pozadí explodují od středu (heroFx.burst v drawParticles).
     Timeline (scrub vyhlazený ručně přes gsap.to na progress) se staví až po
     dokončení úvodní heroTl: obě animují y/opacity stejných prvků, takže by
     si přepisovaly počáteční hodnoty.
     lowPower (mobil / reduced-motion) dostává záměrně jen běžný scroll bez
     pinu, rozpadu i blur efektů. */
  /* Rozdělení na písmena zabalí každé do vlastního inline-block spanu a tím
     zruší kerning mezi dvojicemi ("We", "ev"…) — nadpis by po splitu povyskočil
     (u "Web developer" ~6px) a písmena by se rozjela. Proto se před splitem
     změří rozestupy mezi sousedními písmeny uvnitř slova a po splitu se rozdíl
     doplní přes margin-left, takže nadpis zůstane pixel po pixelu stejný. */
  function splitChars(h1) {
    var chars = [];
    h1.setAttribute("aria-label", h1.textContent.replace(/\s+/g, " ").trim());

    /* 1) změřit původní x každého nemezerového písmena (v pořadí v dokumentu),
       dokud je text ještě nedotčený — ještě před jakoukoli změnou DOM */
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

    /* 2) po splitu přečíst všechny pozice naráz (jeden layout) a teprve potom
       zapsat margin-left; mezera mezi i-1 a i nezávisí na marginu i-1 */
    if (beforeX.length === chars.length) {
      var box = h1.getBoundingClientRect();
      var scale = h1.offsetWidth ? box.width / h1.offsetWidth : 1; /* případný zoom předka */
      var afterX = chars.map(function (c) { return c.getBoundingClientRect().left; });
      chars.forEach(function (c, i) {
        if (firstInWord[i]) return;
        var fix = ((beforeX[i] - beforeX[i - 1]) - (afterX[i] - afterX[i - 1])) / scale;
        if (Math.abs(fix) > 0.02) c.style.marginLeft = fix + "px";
      });
    }
    return chars;
  }

  var heroScrollBuilt = false;
  function buildHeroScroll() {
    if (heroScrollBuilt) return;
    heroScrollBuilt = true;
    var h1 = document.querySelector("#hero h1");
    var chars = getDeskChars();
    var blur = weakHardware ? "blur(0px)" : "blur(10px)";
    var tl = gsap.timeline({ paused: true, defaults: { ease: "power2.in" } });

    /* písmena: odlétají od středu nadpisu, nahoru/dolů náhodně, s rotací */
    var box = null;
    function center(i) {
      if (!box) box = h1.getBoundingClientRect();
      var r = chars[i].getBoundingClientRect();
      return { dx: (r.left + r.width / 2) - (box.left + box.width / 2),
               dy: (r.top + r.height / 2) - (box.top + box.height / 2) };
    }
    tl.to(chars, {
      x: function (i) { return center(i).dx * 1.2 + gsap.utils.random(-80, 80); },
      y: function (i) { return center(i).dy * 1.2 + gsap.utils.random(-260, 120); },
      rotation: function () { return gsap.utils.random(-140, 140); },
      scale: function () { return gsap.utils.random(0.4, 1.8); },
      opacity: 0,
      duration: 0.6,
      stagger: { amount: 0.15, from: "center" }
    }, 0)
      .to("#hero p.eyebrow", { y: -60, opacity: 0, duration: 0.35 }, 0)
      .to("#hero .role-line", { y: -90, opacity: 0, filter: blur, duration: 0.45 }, 0.04)
      .to("#hero .lead-text", { y: -70, opacity: 0, filter: blur, duration: 0.45 }, 0.08)
      .to("#hero .hero-contact", { y: 90, opacity: 0, duration: 0.45 }, 0.04)
      .to("#hero .pill-btn", { y: 120, opacity: 0, duration: 0.45 }, 0.08)
      /* graf: zvětšení + 3D náklon + průlet přes obrazovku */
      .to("#hero .hero-graphic", {
        scale: 2.8, rotationY: -35, rotationX: 8, x: -80, transformPerspective: 900,
        ease: "power1.in", duration: 0.85
      }, 0)
      .to("#hero .hero-graphic", { opacity: 0, ease: "power1.in", duration: 0.3 }, 0.6)
      /* celý obsah: zoom dopředu a závěrečné zmizení */
      .to("#hero > .container", { scale: 1.18, ease: "none", duration: 1 }, 0)
      .to("#hero > .container", { opacity: 0, ease: "power1.in", duration: 0.2 }, 0.8)
      /* částice: výbuch od středu a dozvuk */
      .to(heroFx, { burst: 1, ease: "none", duration: 0.5 }, 0)
      .to(heroFx, { burst: 0, ease: "none", duration: 0.5 }, 0.5);

    /* motiv loga: tři šikmé čáry z pravého horního rohu se stáhnou zpátky do rohu po ose řezu (13°),
       každá jinou rychlostí; stejné jako na podstránkách (page.js), ale na časové ose hera.
       Mimo .container, takže je nezasáhne jeho zoom ani zmizení. */
    var cutLines = document.querySelectorAll("#hero .cut-lines i");
    if (cutLines.length) {
      var cutDist = [240, 340, 170], cutRad = 13 * Math.PI / 180;
      gsap.set(cutLines, { rotation: 13, transformOrigin: "50% 0" });
      cutLines.forEach(function (el, i) {
        tl.to(el, { x: Math.sin(cutRad) * cutDist[i], y: -Math.cos(cutRad) * cutDist[i], opacity: 0, ease: "power2.out", duration: 0.4 }, 0);
      });
    }

    heroScrollTl = tl;
    /* hned srovnat s aktuální pozicí (reload uprostřed stránky), bez vyhlazení */
    tl.progress(heroPin.progress);
  }

  /* Pin se vytváří synchronně (ne až po intru), jinak by se při reloadu
     uprostřed stránky špatně spočítal stav hera. Timeline se k němu připojí
     později v buildHeroScroll(); do té doby onUpdate nedělá nic. */
  var heroScrollTl = null;
  var heroPin = null;
  if (!lowPower) {
    heroPin = ScrollTrigger.create({
      trigger: "#hero",
      start: "top top",
      end: "+=100%",
      pin: true,
      pinSpacing: false, /* žádný extra prázdný scroll: sekce Web najede přesně tam, kde pin hera končí */
      anticipatePin: pinAnticipate,
      onUpdate: function (self) {
        if (heroScrollTl) gsap.to(heroScrollTl, { progress: self.progress, duration: 0.6, ease: "power3.out", overwrite: true });
      }
    });
  }
  if (!lowPower) heroTl.eventCallback("onComplete", function () { heroIntroDone = true; tryBuildHeroScroll(); });

  /* Mobil: odjezd hera při scrollu (obdoba desktopové scény, ale BEZ pinu).
     Pin na mobilu zlobí (schovávající se adresní řádek, hrubé hlášení scrollu,
     špatný stav po reloadu uprostřed stránky), proto hero odjíždí normálně a
     scrubovaná časová osa k tomu přidává rozlet písmen, různé směry ostatních
     prvků, průlet mini kódu a výbuch částic. Přirozený scroll a přidaný pohyb se
     sčítají, takže odjezd působí rychleji a dramatičtěji. Vyhlazení progresu je
     stejné jako na desktopu (manuální gsap.to) — zakrývá hrubé hlášení scrollu.
     Jen transform/opacity, žádný blur (na středních telefonech se sekal). Staví
     se až po dokončení intra: oba animují stejné vlastnosti písmen. */
  var heroScrollMobileBuilt = false;
  function buildHeroScrollMobile() {
    if (heroScrollMobileBuilt || !heroChars.length) return;
    heroScrollMobileBuilt = true;
    var h1 = document.querySelector("#hero h1");
    var tl = gsap.timeline({ paused: true, defaults: { ease: "none" } });
    var box = null;
    function center(i) {
      if (!box) box = h1.getBoundingClientRect();
      var r = heroChars[i].getBoundingClientRect();
      return { dx: (r.left + r.width / 2) - (box.left + box.width / 2),
               dy: (r.top + r.height / 2) - (box.top + box.height / 2) };
    }
    tl.to(heroChars, {
      x: function (i) { return center(i).dx * 1.1 + gsap.utils.random(-50, 50); },
      y: function (i) { return center(i).dy * 1.1 + gsap.utils.random(-170, 70); },
      rotation: function () { return gsap.utils.random(-130, 130); },
      scale: function () { return gsap.utils.random(0.5, 1.7); },
      opacity: 0, duration: 0.6,
      stagger: { amount: 0.05, from: "center" }
    }, 0)
      .to("#hero p.eyebrow", { y: -50, x: -30, opacity: 0, duration: 0.35 }, 0)
      .to("#hero .role-line", { y: -80, x: -50, opacity: 0, duration: 0.45 }, 0.04)
      .to("#hero .lead-text", { y: -60, x: 50, opacity: 0, duration: 0.45 }, 0.08)
      .to("#hero .hero-contact", { y: 70, x: -40, opacity: 0, duration: 0.45 }, 0.04)
      .to("#hero .pill-btn", { y: 100, opacity: 0, duration: 0.45 }, 0.08)
      /* mini kód: zvětšení + 3D náklon + průlet přes obrazovku */
      .to("#hero .hero-mini-code", {
        scale: 1.9, rotationY: -30, rotationX: 10, x: -30, y: -90, transformPerspective: 700,
        ease: "none", duration: 0.85
      }, 0)
      .to("#hero .hero-mini-code", { opacity: 0, ease: "power1.in", duration: 0.3 }, 0.55)
      /* celý obsah: zoom dopředu a závěrečné zmizení */
      .to("#hero > .container", { scale: 1.1, ease: "none", duration: 1 }, 0)
      .to("#hero > .container", { opacity: 0, ease: "power1.in", duration: 0.2 }, 0.8)
      /* částice: výbuch od středu a dozvuk */
      .to(heroFx, { burst: 1, ease: "none", duration: 0.5 }, 0)
      .to(heroFx, { burst: 0, ease: "none", duration: 0.5 }, 0.5);
    var st = ScrollTrigger.create({
      trigger: "#hero",
      start: "top top",
      end: function () { return "+=" + Math.round(document.getElementById("hero").offsetHeight * 0.62); },
      invalidateOnRefresh: true,
      onUpdate: function (self) {
        gsap.to(tl, { progress: self.progress, duration: 0.6, ease: "power3.out", overwrite: true });
      }
    });
    /* srovnat s aktuální pozicí (reload uprostřed stránky), bez vyhlazení */
    tl.progress(st.progress);
  }
  if (mobileFx) heroTl.eventCallback("onComplete", buildHeroScrollMobile);

  /* Scroll nápověda: zmizí při prvním scrollu, vrátí se na úplném vrcholu */
  var scrollCue = document.querySelector("#hero .scroll-cue");
  if (scrollCue && !lowPower) {
    ScrollTrigger.create({
      start: 40,
      onEnter: function () { scrollCue.classList.add("is-hidden"); },
      onLeaveBack: function () { scrollCue.classList.remove("is-hidden"); }
    });
  }

  window.addEventListener("load", function () { ScrollTrigger.refresh(); });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
  }

  /* ---------------- Values section: pinned like the other scrollytelling
     sections above (same pin/end/anticipatePin shape as buildPinned), but
     instead of a graphic morph the pin scrubs which of the 4 cards is
     "active" — it grows/lifts continuously as scroll progress passes its
     slot, then hands off to the next one. Kept separate from buildPinned()
     since there's no text/graphic split here, just one reveal batch.
     lowPower never pins (mirrors buildPinned's lowPower branch): cards
     reveal once on enter and sit statically highlighted, no scrub. */
  var valuesSection = document.getElementById("section-values");
  var valuesCards = gsap.utils.toArray("#valuesGrid .value-card");
  var valuesEls = gsap.utils.toArray("#section-values .fade-el");
  /* mobil: nadpis wipe podle scrollu; karty (1 sloupec, ≤767px) jsou "časová osa":
     každá se po příjezdu na obrazovku jednou rozsvítí (třída is-in → CSS přechody),
     bez sticky a bez čehokoli řízeného scrollem — sticky stack se na iOS Safari klepal
     (viz CLAUDE.md). Karty proto nejsou v jednorázovém revealIn. */
  var valuesH2 = mobileFx ? document.querySelector("#section-values h2") : null;
  var timelineMode = mobileFx && window.matchMedia("(max-width: 767.98px)").matches;
  var valuesPlain = valuesEls.filter(function (el) {
    return el !== valuesH2 && !(timelineMode && el.classList.contains("value-card"));
  });
  if (lowPower) gsap.set(valuesPlain, { y: 40, opacity: 0 }); else epicInit(valuesEls);
  var valuesGhost = document.querySelector("#section-values .section-ghost");
  if (valuesGhost && !lowPower) gsap.set(valuesGhost, { xPercent: 10 });

  /* The scrubbed "lift" (scale/y) is written to an inner wrapper, never to
     the .value-card itself — that outer element is also a `fade-el` that
     revealIn/revealOut tween on entrance/exit, and both systems fighting
     over the same y meant the "closest" card could visibly lift into place
     before its own entrance had even started (or finished). Splitting the
     two onto separate elements (outer = entrance, inner = scrub) matches
     how the other pinned sections already keep those roles apart (their
     pin-graphic's inner morph/stack layers aren't `fade-el` either). */
  function updateValuesCards(progress) {
    var n = valuesCards.length;
    if (!n) return;
    var active = progress * (n - 1);
    valuesCards.forEach(function (card, i) {
      var closeness = 1 - gsap.utils.clamp(0, 1, Math.abs(active - i));
      card.classList.toggle("is-active", closeness > 0.5);
      /* Scale the whole card (box + contents) as one unit from its center —
         a separate, larger scale on the inner wrapper plus a `y` lift used
         to look "more dynamic" but actually just pushed the text toward the
         top edge as the box grew around it. `scale` alone on the outer
         element never conflicts with revealIn/revealOut, which only tween
         y/opacity, so no split is needed here (unlike `y`, see comment above). */
      gsap.set(card, { scale: 0.94 + closeness * 0.14 });
      gsap.set(card.querySelector(".value-card-inner"), { opacity: 0.6 + closeness * 0.4 });
    });
  }

  if (lowPower) {
    ScrollTrigger.create({
      trigger: valuesSection, start: "top 80%",
      onEnter: function () { revealIn(valuesPlain); },
      once: true
    });
    if (timelineMode) {
      valuesSection.classList.add("values-timeline");
      valuesCards.forEach(function (card) {
        var col = card.parentElement;
        var show = function () { col.classList.add("is-in"); card.classList.add("is-active"); };
        ScrollTrigger.create({ trigger: col, start: "top 82%", once: true, onEnter: show });
      });
    } else {
      valuesCards.forEach(function (card) { card.classList.add("is-active"); });
    }
    if (valuesH2) mobileWipe(valuesH2);
    if (valuesGhost && mobileFx) mobileGhost(valuesGhost, valuesSection);
  } else {
    var valuesShown = false;
    function valuesShow(self) {
      if (valuesShown) return;
      valuesShown = true;
      epicIn(valuesEls); updateValuesCards(self.progress);
    }
    var valuesST = ScrollTrigger.create({
      trigger: valuesSection,
      start: "top top",
      end: "+=1400",
      pin: true,
      invalidateOnRefresh: true,
      anticipatePin: pinAnticipate,
      onEnter: function (self) { valuesShow(self); pulse(); },
      onEnterBack: function (self) { valuesShow(self); pulse(); },
      onUpdate: function (self) {
        if (valuesGhost) gsap.set(valuesGhost, { xPercent: 10 - self.progress * 40 });
        updateValuesCards(self.progress);
      }
    });
    /* viz buildPinned: preview při příjezdu zespodu, tichý reset až po odjezdu */
    ScrollTrigger.create({
      start: function () { return valuesST.start - window.innerHeight * 0.55; },
      end: function () { return valuesST.start - window.innerHeight * 0.55 + 1; },
      invalidateOnRefresh: true,
      onEnter: function () { valuesShow(valuesST); },
      onLeaveBack: function () { valuesShown = false; epicOut(valuesEls); }
    });
    ScrollTrigger.create({
      start: function () { return valuesST.end + valuesSection.offsetHeight; },
      end: function () { return valuesST.end + valuesSection.offsetHeight + 1; },
      invalidateOnRefresh: true,
      onEnter: function () { valuesShown = false; gsap.killTweensOf(valuesEls); epicInit(valuesEls); },
      onLeaveBack: function () { valuesShow({ progress: 1 }); }
    });
  }

  /* ---------------- Contact section: same reveal choreography as the pinned
     sections (revealIn/stagger), but without pin: true — the section (3 info
     cards + full form) runs taller than the viewport, so locking scroll here
     would trap visitors with the submit button off-screen. */
  /* Zrcadlo rozpadu nadpisu v hero: písmena "Kontaktuj mě" se slétnou z náhodných
     pozic do slova. Jen desktop. Je to časová animace spuštěná scrollem (ne scrub):
     scrub trval jen ~325 px scrollu, takže jedno švihnutí kolečkem ji proletělo.
     Karty a formulář naběhnou až po nadpisu (revealIn s delay). */
  var contactTitle = document.querySelector("#contact h2");
  var contactTitleFx = !!contactTitle && !lowPower;
  if (contactTitleFx) {
    gsap.from(splitChars(contactTitle), {
      x: function () { return gsap.utils.random(-170, 170); },
      y: function () { return gsap.utils.random(-120, 120); },
      rotation: function () { return gsap.utils.random(-70, 70); },
      scale: function () { return gsap.utils.random(0.5, 1.6); },
      opacity: 0,
      duration: 0.9,
      ease: "power3.out",
      stagger: { amount: 0.4, from: "random" },
      scrollTrigger: { trigger: contactTitle, start: "top 88%", toggleActions: "play none none reverse" }
    });
  }
  var contactEls = gsap.utils.toArray("#contact .fade-el");
  /* nadpis (h2) řídí animace písmen výše — z fade seznamu ho vyřadíme */
  if (contactTitleFx) contactEls = contactEls.filter(function (el) { return el !== contactTitle; });
  gsap.set(contactEls, { y: 40, opacity: 0 });
  function contactReveal() {
    /* eyebrow hned, zbytek (karty, formulář) až když se nadpis složí */
    revealIn(contactEls.slice(0, 1));
    /* rychleji než pinované sekce: karty + formulář je hodně obsahu a scroll tu nepinuje */
    gsap.to(contactEls.slice(1), { y: 0, opacity: 1, stagger: 0.07, duration: 0.5, delay: contactTitleFx ? 0.3 : 0, ease: "power2.out", overwrite: "auto" });
    if (!lowPower) pulse();
  }
  ScrollTrigger.create({
    trigger: contactTitle || "#contact",
    start: contactTitle ? "top 88%" : "top 75%",
    onEnter: contactReveal,
    onEnterBack: contactReveal
  });

  /* Trigger off the footer itself, not each column: a per-column trigger
     ("top 85%" of that column's own position) can never fire for the last
     column, since the page runs out of scrollable space before its top
     reaches 85% of the viewport — leaving it stuck at opacity 0. */
  var footerEls = gsap.utils.toArray("footer .fade-el");
  gsap.set(footerEls, { y: 30, opacity: 0 });
  ScrollTrigger.create({
    trigger: "footer",
    start: "top 85%",
    onEnter: function () { revealIn(footerEls); },
    onEnterBack: function () { revealIn(footerEls); }
  });

  /* ---------------- Feature card tilt/glow ---------------- */
  document.querySelectorAll(".feature-card").forEach(function (card) {
    card.addEventListener("mousemove", function (e) {
      var r = card.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      card.style.setProperty("--mx", x + "px");
      card.style.setProperty("--my", y + "px");
      var rx = ((y / r.height) - 0.5) * -10;
      var ry = ((x / r.width) - 0.5) * 10;
      if (!lowPower) gsap.to(card, { rotateX: rx, rotateY: ry, duration: 0.3, ease: "power2.out", transformPerspective: 600 });
    });
    card.addEventListener("mouseleave", function () {
      gsap.to(card, { rotateX: 0, rotateY: 0, duration: 0.5, ease: "power2.out" });
    });
  });

  /* ---------------- Mobil: skew podle rychlosti scrollu ----------------
     Ghost titulky a h2 se při rychlém scrollu nakloní proti směru a po zastavení
     se pružně narovnají ("tekutý" pocit). Jen transform; ticker nic nezapisuje,
     dokud se skew nemění. */
  if (mobileFx && (skewGhosts.length || skewHeads.length)) {
    var skLastY = window.pageYOffset || 0, skVel = 0, skCur = 0;
    gsap.ticker.add(function () {
      var y = window.pageYOffset || 0;
      skVel += ((y - skLastY) - skVel) * 0.14;
      skLastY = y;
      var target = gsap.utils.clamp(-1, 1, skVel / 45);
      if (Math.abs(target - skCur) < 0.002 && Math.abs(skCur) < 0.002) return;
      skCur += (target - skCur) * 0.35;
      if (Math.abs(skCur) < 0.002) skCur = 0;
      skewGhosts.forEach(function (el) { gsap.set(el, { skewX: skCur * -12 }); });
      skewHeads.forEach(function (el) { gsap.set(el, { skewY: skCur * -1.5 }); });
    });
  }

  /* ---------------- Mobil: gyro parallax ----------------
     Náklon telefonu naklání grafiky sekcí (3D), posouvá jejich vrstvy proti sobě
     (symbol vs. blob/mřížka přes CSS proměnné) a částice na pozadí (tilt, viz
     drawParticles). Android posílá deviceorientation rovnou; iOS vyžaduje svolení
     z gesta, proto se ptá až při prvním klepnutí mimo odkazy a formulář (při
     zamítnutí se nic neděje). Nulová poloha se pomalu přesouvá k aktuálnímu
     náklonu, takže nezáleží, v jakém úhlu telefon zrovna držíš. */
  if (mobileFx && "DeviceOrientationEvent" in window && window.matchMedia("(pointer: coarse)").matches) {
    var gyroGraphics = [], gyroVisible = [];
    gsap.utils.toArray("section.pin-section .pin-graphic").forEach(function (g) {
      if (g.classList.contains("hero-graphic")) return;
      gyroGraphics.push(g);
    });
    var gyroBase = null, gyroRawX = 0, gyroRawY = 0, gyroActive = false, gyroStarted = false;
    var gyroDirty = true, gyroLastX = 0, gyroLastY = 0;
    var gyroClamp = gsap.utils.clamp(-1, 1);
    var onOrient = function (e) {
      if (e.gamma == null || e.beta == null || window.innerWidth > window.innerHeight) return;
      if (!gyroBase) gyroBase = { g: e.gamma, b: e.beta };
      gyroRawX = gyroClamp((e.gamma - gyroBase.g) / 22);
      gyroRawY = gyroClamp((e.beta - gyroBase.b) / 22);
      gyroBase.g += (e.gamma - gyroBase.g) * 0.004;
      gyroBase.b += (e.beta - gyroBase.b) * 0.004;
    };
    var gyroStart = function () {
      if (gyroStarted) return;
      gyroStarted = true;
      window.addEventListener("deviceorientation", onOrient, { passive: true });
      if ("IntersectionObserver" in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            var i = gyroVisible.indexOf(en.target);
            if (en.isIntersecting && i < 0) { gyroVisible.push(en.target); gyroDirty = true; }
            else if (!en.isIntersecting && i >= 0) {
              gyroVisible.splice(i, 1);
              gsap.set(en.target, { rotationX: 0, rotationY: 0 });
            }
          });
        });
        gyroGraphics.forEach(function (g) { io.observe(g); });
      } else {
        gyroVisible = gyroGraphics.slice();
      }
      gsap.ticker.add(function () {
        tilt.x += (gyroRawX - tilt.x) * 0.08;
        tilt.y += (gyroRawY - tilt.y) * 0.08;
        if (!gyroActive) {
          if (Math.abs(tilt.x) + Math.abs(tilt.y) < 0.01) return;
          gyroActive = true;
          document.documentElement.classList.add("gyro-on");
        }
        /* zapisovat jen když se náklon změnil (nebo grafika právě vjela do okna) —
           v klidu by se jinak každý snímek zbytečně přepisovaly styly */
        if (!gyroDirty && Math.abs(tilt.x - gyroLastX) < 0.0005 && Math.abs(tilt.y - gyroLastY) < 0.0005) return;
        gyroDirty = false; gyroLastX = tilt.x; gyroLastY = tilt.y;
        gyroVisible.forEach(function (g) {
          gsap.set(g, { rotationY: tilt.x * 9, rotationX: -tilt.y * 9, transformPerspective: 900 });
          g.style.setProperty("--gx", (tilt.x * 16).toFixed(1) + "px");
          g.style.setProperty("--gy", (tilt.y * 16).toFixed(1) + "px");
          g.style.setProperty("--bx", (tilt.x * -14).toFixed(1) + "px");
          g.style.setProperty("--by", (tilt.y * -14).toFixed(1) + "px");
        });
      });
    };
    var DOE = window.DeviceOrientationEvent;
    if (typeof DOE.requestPermission === "function") {
      var asked = false;
      document.addEventListener("click", function askGyro(e) {
        if (asked || (e.target.closest && e.target.closest("a, button, input, textarea, label, select, form"))) return;
        asked = true;
        document.removeEventListener("click", askGyro);
        DOE.requestPermission().then(function (state) { if (state === "granted") gyroStart(); }).catch(function () {});
      });
    } else {
      gyroStart();
    }
  }

  /* ---------------- Mobil: karty — odlesk skla a 3D "buben" ----------------
     Obojí řídí poloha karty na obrazovce (nrm: -1 = u horního okraje, 0 = uprostřed,
     +1 = u spodního), počítaná z rodičovského sloupce (ten nemá transformaci, takže
     se čtení nekouše s animací samotné karty):
     - odlesk: radiální glow z `.feature-card::before` (dřív jen hover/klepnutí)
       sviťí nejvíc uprostřed obrazovky, jeho střed jede podle scrollu a podle
       náklonu telefonu (tilt.x z gyra);
     - buben: karty u horního/dolního okraje se nakloní (rotationX až ±26°) a ve
       středu narovnají. Jen pro karty v pinnutých sekcích (kontaktní zůstávají
       klidné) a ne pro "Proč já" (to má vlastní sticky stack).
     Počítá se jen pro karty v okně (IntersectionObserver), s vyhlazením. */
  if (mobileFx) {
    var fxCards = gsap.utils.toArray(".feature-card:not(.value-card)").map(function (el) {
      return { el: el, ref: el.parentElement, drum: !el.classList.contains("contact-card"),
               rot: 0, vis: false, glare: -1, mx: -1, my: -1 };
    });
    fxCards.forEach(function (c) { if (c.drum) gsap.set(c.el, { transformPerspective: 900 }); });
    if ("IntersectionObserver" in window) {
      var fxIo = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          fxCards.forEach(function (c) { if (c.ref === en.target) c.vis = en.isIntersecting; });
        });
      }, { rootMargin: "10% 0px" });
      fxCards.forEach(function (c) { fxIo.observe(c.ref); });
    } else {
      fxCards.forEach(function (c) { c.vis = true; });
    }
    gsap.ticker.add(function () {
      var half = window.innerHeight / 2, nrms = [], i, c;
      /* nejdřív všechna čtení, pak zápisy — střídání po kartách by vynutilo
         přepočet layoutu pro každou kartu v každém snímku */
      for (i = 0; i < fxCards.length; i++) {
        c = fxCards[i];
        if (!c.vis) { nrms[i] = null; continue; }
        var r = c.ref.getBoundingClientRect();
        nrms[i] = ((r.top + r.height / 2) - half) / half;
      }
      for (i = 0; i < fxCards.length; i++) {
        c = fxCards[i];
        var nrm = nrms[i];
        if (nrm === null) continue;
        if (c.drum) {
          var want = gsap.utils.clamp(-26, 26, -Math.sign(nrm) * Math.max(0, Math.abs(nrm) - 0.2) * 28);
          var prev = c.rot;
          c.rot += (want - c.rot) * 0.2;
          if (Math.abs(c.rot - want) < 0.02) c.rot = want;
          if (c.rot !== prev) gsap.set(c.el, { rotationX: c.rot });
        }
        /* během klepnutí drží glow pod prstem (viz tap feedback), neměnit */
        if (c.el.classList.contains("is-pressed")) continue;
        var g = Math.max(0, 1 - Math.abs(nrm) * 1.15);
        var mx = 50 + tilt.x * 45 + nrm * 18, my = 50 + nrm * 70;
        if (Math.abs(g - c.glare) > 0.01) { c.glare = g; c.el.style.setProperty("--glare", g.toFixed(2)); }
        if (Math.abs(mx - c.mx) > 0.3 || Math.abs(my - c.my) > 0.3) {
          c.mx = mx; c.my = my;
          c.el.style.setProperty("--mx", mx.toFixed(1) + "%");
          c.el.style.setProperty("--my", my.toFixed(1) + "%");
        }
      }
    });
  }

  /* ---------------- Mobil: zpětná vazba při klepnutí ----------------
     Tlačítka a karty se při doteku zmenší a rozsvítí glow v místě prstu
     (--mx/--my používá i hover glow). Přes gsap, ne CSS :active — gsap drží na
     těchto prvcích inline `scale`, který by CSS přebil. Při posunu prstu o víc
     než 10 px (= scrolluje se, neklepe) se stav hned uvolní. */
  if (mobileFx && window.matchMedia("(pointer: coarse)").matches) {
    var tapSel = ".pill-btn, .feature-card:not(.value-card), .social-ico, .btn-vcard";
    var tapEl = null, tapX = 0, tapY = 0;
    var tapRelease = function () {
      if (!tapEl) return;
      var el = tapEl; tapEl = null;
      el.classList.remove("is-pressed");
      gsap.to(el, { scale: 1, duration: 0.35, ease: "back.out(2.2)", overwrite: "auto" });
    };
    document.addEventListener("touchstart", function (e) {
      var el = e.target.closest && e.target.closest(tapSel);
      if (!el) return;
      var t = e.touches[0], r = el.getBoundingClientRect();
      tapEl = el; tapX = t.clientX; tapY = t.clientY;
      el.style.setProperty("--mx", (t.clientX - r.left) + "px");
      el.style.setProperty("--my", (t.clientY - r.top) + "px");
      el.classList.add("is-pressed");
      gsap.to(el, { scale: 0.96, duration: 0.12, ease: "power2.out", overwrite: "auto" });
      if (el.classList.contains("pill-btn") && navigator.vibrate) navigator.vibrate(8);
    }, { passive: true });
    document.addEventListener("touchmove", function (e) {
      var t = e.touches[0];
      if (tapEl && (Math.abs(t.clientX - tapX) > 10 || Math.abs(t.clientY - tapY) > 10)) tapRelease();
    }, { passive: true });
    document.addEventListener("touchend", tapRelease, { passive: true });
    document.addEventListener("touchcancel", tapRelease, { passive: true });
  }

  /* ---------------- Contact: kopírování, třes neplatných polí, odeslání bez přesměrování ----------------
     Formulář pořád patří Netlify Forms (data-netlify, honeypot), jen se odesílá přes
     fetch (Netlify AJAX: POST na "/" s polem form-name) a místo přesměrování na
     obecnou stránku Netlify se ukáže potvrzení přímo ve stránce. Když fetch selže
     (offline, jiná než 2xx odpověď), spadne to na nativní odeslání jako dřív. */
  var toastEl = document.createElement("div");
  toastEl.id = "copyToast";
  toastEl.setAttribute("role", "status");
  toastEl.setAttribute("aria-live", "polite");
  document.body.appendChild(toastEl);
  var toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-visible"); }, 1900);
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy") ? resolve() : reject(); } catch (err) { reject(err); }
      document.body.removeChild(ta);
    });
  }
  document.querySelectorAll(".copy-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var icon = btn.querySelector("use");
      copyText(btn.dataset.copy).then(function () {
        showToast("[ve schránce] " + btn.dataset.copy);
        btn.classList.add("is-copied");
        if (icon) icon.setAttribute("href", "#bi-check2");
        setTimeout(function () { btn.classList.remove("is-copied"); if (icon) icon.setAttribute("href", "#bi-clipboard"); }, 1600);
      }).catch(function () { showToast("[chyba] tohle nevyšlo, zkus to ručně"); });
    });
  });

  var form = document.getElementById("contactForm");
  var formSuccess = document.getElementById("formSuccess");
  if (form) {
    /* neplatné pole se při pokusu o odeslání zatřese (invalid nebublá → capture) */
    if (!reduceMotion) {
      form.addEventListener("invalid", function (e) {
        var box = e.target.closest(".form-floating, .form-check") || e.target;
        gsap.fromTo(box, { x: 0 }, { keyframes: [{ x: -8 }, { x: 8 }, { x: -5 }, { x: 5 }, { x: 0 }], duration: 0.4, ease: "power1.inOut", overwrite: "auto" });
      }, true);
    }
    function showFormSuccess() {
      var done = function () {
        form.style.display = "none";
        formSuccess.hidden = false;
        if (!reduceMotion) {
          var circle = formSuccess.querySelector(".fs-circle"), tick = formSuccess.querySelector(".fs-tick");
          gsap.set([circle, tick], { strokeDasharray: 1, strokeDashoffset: 1 });
          gsap.timeline()
            .to(circle, { strokeDashoffset: 0, duration: 0.6, ease: "power2.out" })
            .to(tick, { strokeDashoffset: 0, duration: 0.4, ease: "power2.out" }, "-=0.1")
            .from(formSuccess.querySelectorAll("h3, p"), { y: 14, opacity: 0, duration: 0.5, stagger: 0.1, ease: "power2.out" }, "-=0.3");
        }
        ScrollTrigger.refresh();
        formSuccess.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
      };
      if (reduceMotion) done(); else gsap.to(form, { opacity: 0, y: -10, duration: 0.35, onComplete: done });
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = form.querySelector("button[type=submit]");
      var label = btn && (btn.querySelector(".pill-btn__label") || btn);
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
  }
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

})();
