# 9-games («Чудные игры»)

Доработанный форк 9 браузерных игр (оригинал RYAZHAPOVILNUR/9-games, remote `upstream`; кредит автору в README). Сайт: https://nurmeken.github.io/games/, репо `origin` = github.com/Nurmeken/games.

- Без сборки: статический сайт, локально `python -m http.server` и открыть `index.html`.
- Деплой — GitHub Pages: push в `origin` (пушить только по просьбе пользователя).
- `index.html` — главная и мини-игры 1–5 (hash-роутинг внутри файла); игры 6–9 — `mir3d.html`, `kubiki.html`, `kvaka.html`, `futbol.html`; `sw.js` + `manifest.webmanifest` — PWA/офлайн.
- `shared/core.js` (`window.Games`: звук, автопауза, рекорды, полноэкранный режим) грузится синхронно в `<head>`.
- `vendor/` — three.js r186; в `mir3d` намеренно Sky и UnrealBloomPass из r160 (`*R160.js`) — не обновлять.
- ТЗ и статус этапов — `TZ.md`; дизайн и продукт — `DESIGN.md`, `PRODUCT.md`.
- Открытые решения пользователя: Rapier для мяча в футболе; замена Mario-подобных элементов в `kubiki`.
