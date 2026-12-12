/* Общий слой «Чудных игр»: рекорды, звук, пауза при уходе, полноэкранный режим, PWA.
   Обычный скрипт (не модуль), подключается с defer во всех страницах. */
(function () {
  "use strict";
  const LS = "games:";
  const store = {
    get(k) {
      try {
        return localStorage.getItem(LS + k);
      } catch (e) {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(LS + k, String(v));
      } catch (e) {}
    },
  };

  const hideFns = [];
  const Games = {
    store,
    muted: store.get("muted") === "1",

    /** Рекорд по ключу; если score больше — сохраняет. Возвращает текущий рекорд. */
    best(key, score) {
      const cur = +store.get("best:" + key) || 0;
      if (typeof score === "number" && score > cur) {
        store.set("best:" + key, score);
        return score;
      }
      return cur;
    },

    setMuted(m) {
      Games.muted = !!m;
      store.set("muted", m ? "1" : "0");
      dispatchEvent(new CustomEvent("games:mute", { detail: { muted: Games.muted } }));
    },

    /** fn вызывается, когда вкладка скрыта или окно потеряло фокус (для автопаузы). Возвращает отписку. */
    onHide(fn) {
      hideFns.push(fn);
      return () => {
        const i = hideFns.indexOf(fn);
        if (i >= 0) hideFns.splice(i, 1);
      };
    },

    vibrate(ms) {
      const act = navigator.userActivation;
      if (!Games.muted && navigator.vibrate && (!act || act.hasBeenActive)) {
        try {
          navigator.vibrate(ms);
        } catch (e) {}
      }
    },
  };

  /* ---------- Звук: короткие синтезированные эффекты, без файлов ---------- */
  let ac = null;
  function ctx() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
    }
    if (ac.state === "suspended") ac.resume();
    return ac;
  }
  // f1 -> f2 за dur секунд; type — форма волны; at — задержка
  function tone(f1, f2, dur, type = "sine", vol = 0.08, at = 0) {
    const c = ctx();
    if (!c) return;
    const t = c.currentTime + at,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  const SFX = {
    pop: (n = 0) => tone(520 * 2 ** (n / 12), 880 * 2 ** (n / 12), 0.09, "triangle", 0.09),
    bad: () => {
      tone(220, 110, 0.18, "square", 0.05);
      tone(233, 116, 0.18, "square", 0.04);
    },
    jump: () => tone(300, 620, 0.1, "triangle", 0.06),
    land: () => tone(140, 70, 0.06, "sine", 0.08),
    step: () => tone(900, 700, 0.03, "sine", 0.03),
    hit: () => tone(180, 60, 0.12, "sawtooth", 0.05),
    portal: () => {
      tone(400, 1200, 0.18, "sine", 0.06);
      tone(600, 1800, 0.18, "sine", 0.03, 0.05);
    },
    win: () => [0, 4, 7, 12].forEach((s, i) => tone(523 * 2 ** (s / 12), 523 * 2 ** (s / 12), 0.16, "triangle", 0.08, i * 0.09)),
    lose: () => [7, 4, 0, -5].forEach((s, i) => tone(392 * 2 ** (s / 12), 380 * 2 ** (s / 12), 0.2, "triangle", 0.07, i * 0.12)),
  };
  /** Games.sfx("pop", 3) — играет эффект, если звук не выключен. */
  Games.sfx = (name, arg) => {
    if (Games.muted || !SFX[name]) return;
    try {
      SFX[name](arg);
    } catch (e) {}
  };

  /** Кнопка «звук вкл/выкл» для вставки в интерфейс игры. */
  Games.muteButton = (cls = "btn alt") => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    const sync = () => {
      if (b.dataset.on && !b.isConnected) return removeEventListener("games:mute", sync);
      b.dataset.on = "1";
      b.textContent = Games.muted ? "Звук: выкл" : "Звук: вкл";
      b.setAttribute("aria-pressed", String(!Games.muted));
    };
    b.onclick = () => {
      Games.setMuted(!Games.muted);
      if (!Games.muted) Games.sfx("pop");
    };
    addEventListener("games:mute", sync);
    sync();
    return b;
  };

  Games.toggleFullscreen = () => {
    const el = document.documentElement;
    if (!el.requestFullscreen) return;
    (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen()).catch(() => {});
  };

  /** Добавляет в ряд кнопок меню игры «Звук» и «Во весь экран» (если API есть). */
  Games.overlayExtras = (row, { mute = true } = {}) => {
    if (!row) return;
    if (mute) row.appendChild(Games.muteButton());
    if (document.documentElement.requestFullscreen) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn alt";
      const sync = () => (b.textContent = document.fullscreenElement ? "Обычный экран" : "Во весь экран");
      b.onclick = Games.toggleFullscreen;
      document.addEventListener("fullscreenchange", sync);
      sync();
      row.appendChild(b);
    }
  };

  /** Для игр, которые в портрете на телефоне неиграбельны: просьба повернуть экран. */
  Games.requireLandscape = () => {
    const st = document.createElement("style");
    st.textContent =
      ".games-rotate{display:none}" +
      "@media (pointer:coarse) and (orientation:portrait){.games-rotate{position:fixed;inset:0;z-index:100;display:grid;" +
      "place-items:center;align-content:center;gap:18px;background:#14201a;color:#f6f8f4;text-align:center;padding:24px;" +
      "font:600 18px/1.4 Onest,system-ui,sans-serif}.games-rotate svg{animation:games-rot 2.4s cubic-bezier(.2,.7,.2,1) infinite}}" +
      "@keyframes games-rot{0%,30%{transform:rotate(0)}60%,100%{transform:rotate(-90deg)}}" +
      "@media (prefers-reduced-motion:reduce){.games-rotate svg{animation:none}}";
    document.head.appendChild(st);
    const d = document.createElement("div");
    d.className = "games-rotate";
    d.innerHTML =
      '<svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#ff5a24" stroke-width="1.8" stroke-linecap="round">' +
      '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg>' +
      "<div>Поверните телефон горизонтально — игра рассчитана на широкий экран.</div>";
    const add = () => document.body.appendChild(d);
    document.body ? add() : document.addEventListener("DOMContentLoaded", add);
  };

  const fireHide = () => hideFns.forEach((f) => {
    try {
      f();
    } catch (e) {
      console.error(e);
    }
  });
  document.addEventListener("visibilitychange", () => document.hidden && fireHide());
  addEventListener("blur", fireHide);

  // Отказ pointer lock во встроенных браузерах и iframe безобиден — не засоряем консоль.
  addEventListener("unhandledrejection", (e) => {
    const r = e.reason || {};
    if (/WrongDocumentError|NotSupportedError/.test(r.name) || /pointer ?lock/i.test(r.message || "")) e.preventDefault();
  });

  // Кнопка «во весь экран» — на страницах игр (не на списке игр главной).
  function fsButton() {
    const el = document.documentElement;
    if (!el.requestFullscreen || !document.exitFullscreen) return; // iPhone Safari
    const st = document.createElement("style");
    st.textContent =
      ".games-fs{position:fixed;right:calc(12px + env(safe-area-inset-right));bottom:calc(12px + env(safe-area-inset-bottom));" +
      "z-index:50;width:40px;height:40px;border:0;border-radius:50%;background:rgba(20,32,26,.55);color:#fff;cursor:pointer;" +
      "display:grid;place-items:center;transition:background .15s cubic-bezier(.2,.7,.2,1)}" +
      ".games-fs:hover{background:rgba(20,32,26,.8)}.games-fs[hidden]{display:none}" +
      // <html data-games-fs="bc">: внизу по центру, если правый угол занят кнопками игры
      "html[data-games-fs=bc] .games-fs{right:auto;left:50%;transform:translateX(-50%)}" +
      // на сенсорных экранах низ 3D-игр занят кнопками управления: там fullscreen живёт в меню игры
      "@media (pointer:coarse){html[data-games-fs=bc] .games-fs{display:none}}";
    document.head.appendChild(st);
    const b = document.createElement("button");
    b.className = "games-fs";
    b.type = "button";
    b.setAttribute("aria-label", "Во весь экран");
    b.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">' +
      '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
    b.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen()).catch(() => {});
    document.body.appendChild(b);
    const sync = () => {
      const home = /(^|\/)(index\.html)?$/.test(location.pathname) && !/^#\/\d/.test(location.hash);
      b.hidden = home;
    };
    addEventListener("hashchange", sync);
    sync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fsButton);
  else fsButton();

  // PWA: офлайн и установка.
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  window.Games = Games;
})();
