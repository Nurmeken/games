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

    /** fn вызывается, когда вкладка скрыта или окно потеряло фокус (для автопаузы). */
    onHide(fn) {
      hideFns.push(fn);
    },

    vibrate(ms) {
      if (!Games.muted && navigator.vibrate) {
        try {
          navigator.vibrate(ms);
        } catch (e) {}
      }
    },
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
