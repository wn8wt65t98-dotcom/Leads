# Портфолио Юрия: сайты для бизнеса в Алматы

`index.html` главная, пять концептов лежат в своих папках. Сборки нет, кроме трёхмерных сцен.

- на главной работают куски самих концептов: `okto/?part=1`, `qonyr/?part=1`, `sabyr/?part=1` (стили `.part` в их `index.html`)
- `assets/home.js` проба сообщения, расчёт цены, форма, высота встроенных кусков; `assets/kit.js` общее для концептов
- `assets/3d/src/scene.js` исходник сцены «Терраса 1200», пересобрать: `npm i three esbuild && npx esbuild scene.js --bundle --minify --format=esm --outfile=../scene.js`
- цены меняются в двух местах: массив `O` в `assets/home.js` и JSON-LD в `index.html`
- заявка уходит в `notify.leadsapp-kz.workers.dev/hello`, оттуда в Telegram
- без WebGL и при «меньше движения» вместо сцены показывается рисунок

Компании в концептах вымышлены. Дизайн по принципам unslop by Damir Sokolovsky (@heydamir), CC BY 4.0. Three.js, лицензия MIT.
