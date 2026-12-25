# Гравицапа — Система 09

Атмосферный 3D-прототип. Три миниатюрных сферических мира существуют в единой сцене: Ржавчина (промышленный узел), Мхарь (болота и грибы), Тихий (ледяной спутник). Без боёвки, квестов и загрузочных экранов.

## Запуск

GitHub Pages: Settings → Pages → Deploy from a branch → master / (root). Сборка не требуется: браузер загружает Three.js r170 и addons через закреплённый CDN import map. [Открыть демо](https://dmitryledentsov.github.io/space-demo/). Для запуска с CDN необходим доступ к cdn.jsdelivr.net.

```sh
npm install
npm run dev
```

Production: `npm run build`. Docker: `docker compose up -d --build` (внутренний порт frontend 80, совместим с обратным прокси). Для отдельного локального запуска: `docker build -t space-demo . && docker run --rm -p 8080:80 space-demo`.

## Управление

- Space — главный реактивный двигатель по локальной оси +Y корпуса. W/S или ↑/↓ — тангаж вокруг локальной X, A/D — рысканье вокруг Y, Q/E — крен вокруг Z. Можно сделать полный оборот по каждой оси. Отпускание клавиш не возвращает корпус в исходное положение.
- Shift + Space — форсаж; Ctrl или X — немедленная отсечка тяги. Для торможения вручную разверните ось тяги против скорости и включите двигатель. T — SAS (только гашение угловых скоростей, не наведение); при выключенном SAS сохраняется вращение.
- F — выйти из остановившейся на поверхности гравицапы, F рядом с кораблём — вернуться. В скафандре WASD — ход относительно камеры (Q/E также боковой ход), персонаж плавно поворачивается в направлении движения, Space — прыжок, Shift — бег. Камера пешего режима ориентируется по местной вертикали независимо от посадки, при возвращении в корабль восстанавливается предыдущий полётный ракурс.
- 1–3 или кнопки навигации — выбор цели (расстояние и угол между тягой и направлением на центр цели), Escape — снять цель. Автоматического разворота/полёта нет.
- Перетаскивание мышью — независимая орбитальная камера, колесо — масштаб. В полёте камера не наследует вращение корабля или радиальную вертикаль планеты; в EVA использует отдельный касательный базис. R — вернуться к старту.
- H — скрыть HUD, G — переключить PSX 640p/420p, M — синтезированный звук.
- Для сенсорного управления предусмотрены кнопки вращения, тяги, отсечки и выхода.

## Устройство

Three.js r170 и Vite. Корабль, небо, эффекты и старые биомы созданы кодом; космонавт использует предоставленный FBX. Мхарь собирается из фиксированных запечённых моделей и отдельной текстуры грунта. Сферический рельеф — детерминированный 3D-шум; суммарное притяжение всех тел, инерция, запаздывающая тяга, сопротивление атмосферы и контактные импульсы при посадке; ориентация корабля интегрируется кватернионом из локальных угловых скоростей, камера использует фиксированный мировой базис. Модели построек и растительности объединены по материалам и инстансируются. Свет — общее солнце, локальная карта теней, приглушённый HDR bloom, PSX-растр, Bayer dithering, 5-битный цвет и привязка вершин к сетке. Дым, искры, пыль и плазма используют ограниченные пулы частиц.

`src/util.js` — геометрия, шум, текстуры; `src/world.js` — планеты и объекты; `src/visuals.js` — корабль и VFX; `src/physics.js` — гравитация, интегрирование и контактные импульсы; `src/astronaut.js` — космонавт; `src/main.js` — управление, камера, рендер, UI и звук. `window.__spaceDemo.getState()` — диагностическое состояние.

Планеты неподвижны; физические единицы условны, гравитация обратно пропорциональна квадрату расстояния, масса корабля нормирована. Коллизии построек и корпуса аппроксимированы, нет деформации корпуса или постоянного урона. Нет сохранений и сетевой части.

## Визуальные режимы

V — PSX, PSX + диорама, PSX + макро, PSX + сумерки. G — отдельно качество 640p/420p. C — свободная орбитальная камера или высокий обзор. L — фонарик на скафандре (только вне корабля). Атмосфера рассчитывается по лучу камеры и ограничивается реальной глубиной непрозрачной сцены. Оптическая фокусировка привязана к персонажу/кораблю и защищает контуры объектов; ретро-дизеринг выполняется после оптики. Вдохновение: глубинная оптика The Last Summer и диапазоны фокуса Ballistica (BombSquad), не копия ассетов или движка.

### Model asset and render recovery

The supplied FBX astronaut is converted to a compact 770-triangle mesh (original topology and UV layout, millimetre positions, 128×128 basecolor). `assets/astronaut.geom.bin` is deflate-compressed and loaded by `src/astronaut_asset.js`. Source mesh is unrigged; it now has a 15-bone runtime skeleton, normalized per-vertex skinning weights and a two-bone IK leg solver. Gait phase is driven by actual speed and stance/swing, with terrain-height correction, run blending, idle breathing/head motion, jump and landing poses. A procedural astronaut remains available if asset loading fails. The standard PSX path is independent of the optional depth-of-field target, and on a failed post-process the renderer falls back to baseline PSX or direct rendering. `window.__spaceDemo.getState()` includes `astronautAsset` and `renderFallback`.

### Free-flight attitude

No radial attitude target, Euler-angle return spring, automatic retrograde alignment, or autopilot. Gravity affects translation only. Angular acceleration and bounded local rates model attitude control; SAS is optional rate damping, enabled by default. Contact uses the support extent of an approximate hull transformed into the ground-normal frame. This is not a full rigid-body inertia tensor or collision-torque simulation. EVA has its own camera-relative movement and parallel-transported radial camera frame; flight camera remains independent.

### Optical refinement

Diorama and macro reduce the depth-of-field radius, preserve very distant terrain detail and fade background blur out at higher camera altitude (12–48 m). Twilight retains its previous optical formula and parameters. The Last Summer's `character_motion.js` provided the stance/swing and speed-based gait reference; `idle_animation.js` the separation of idle activity. Skinning follows the standard Three.js SkinnedMesh/Bone/Skeleton model.

## Art direction: Мхарь

Старт — у станции «Самовар» на Мхаре. Четыре авторские точки интереса, мягкие холмы, болотные низины, вытоптанные дорожки, тёплые локальные фонари. 19 отдельных моделей в `assets/moss-meshes.js` (индексированные меши с запечённым цветом, нормалями и миллиметровыми координатами). `assets/moss-ground.png` — отдельная бесшовная текстура. `src/moss_assets.js` декодирует библиотеку один раз, мир только размещает готовые объекты через InstancedMesh. Ассеты оригинальные, спроектированы программно офлайн, без внешнего image-to-3D сервиса. Регенерация опциональна: `node tools/bake-moss.mjs` и `node tools/bake-moss-ground.mjs`. Основной режим: 640p, ослабленные jitter/dither, более мягкое освещение; качество G: 420p. Старые Ржавчина и Тихий пока используют свои прежние наборы объектов.
