# Портфолио Юрия: сайты для бизнеса в Алматы

`index.html` главная, пять концептов лежат в своих папках. Сборки нет, кроме трёхмерных сцен.

- `assets/3d/src/` исходники сцен: `street.js` (улица на главной), `scene.js` («Терраса 1200»), `shops.js` (вывески)
- пересобрать: `npm i three esbuild && npx esbuild street.js scene.js --bundle --splitting --minify --format=esm --outdir=..`
- `assets/home.js` расчёт цены, форма, кейсы; `assets/street-ui.js` прокрутка первого экрана; `assets/kit.js` общее для концептов
- цены меняются в двух местах: массив `O` в `assets/home.js` и JSON-LD в `index.html`
- заявка уходит в `notify.leadsapp-kz.workers.dev/hello`, оттуда в Telegram
- без WebGL и при «меньше движения» вместо сцен показываются картинки

Компании в концептах вымышлены. Дизайн по принципам unslop by Damir Sokolovsky (@heydamir), CC BY 4.0. Three.js, лицензия MIT.
