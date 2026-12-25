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
- F — выйти из остановившейся на поверхности гравицапы, F рядом с кораблём — вернуться. В скафандре W/S — ходьба, A/D — поворот, Q/E — боковой шаг, Space — прыжок, Shift — бег.
- 1–3 или кнопки навигации — выбор цели (расстояние и угол между тягой и направлением на центр цели), Escape — снять цель. Автоматического разворота/полёта нет.
- Перетаскивание мышью — независимая орбитальная камера, колесо — масштаб. Камера не наследует вращение корабля или радиальную вертикаль планеты. R — вернуться к старту.
- H — скрыть HUD, G — переключить PSX 420p/280p, M — синтезированный звук.
- Для сенсорного управления предусмотрены кнопки вращения, тяги, отсечки и выхода.

## Устройство

Three.js r170 и Vite. Вся геометрия, текстуры, небо и эффекты созданы кодом, без загрузки сторонних игровых ассетов. Сферический рельеф — детерминированный 3D-шум; суммарное притяжение всех тел, инерция, запаздывающая тяга, сопротивление атмосферы и контактные импульсы при посадке; ориентация корабля интегрируется кватернионом из локальных угловых скоростей, камера использует фиксированный мировой базис. Модели построек и растительности объединены по материалам и инстансируются. Свет — общее солнце, локальная карта теней, приглушённый HDR bloom, PSX-растр, Bayer dithering, 5-битный цвет и привязка вершин к сетке. Дым, искры, пыль и плазма используют ограниченные пулы частиц.

`src/util.js` — геометрия, шум, текстуры; `src/world.js` — планеты и объекты; `src/visuals.js` — корабль и VFX; `src/physics.js` — гравитация, интегрирование и контактные импульсы; `src/astronaut.js` — космонавт; `src/main.js` — управление, камера, рендер, UI и звук. `window.__spaceDemo.getState()` — диагностическое состояние.

Планеты неподвижны; физические единицы условны, гравитация обратно пропорциональна квадрату расстояния, масса корабля нормирована. Коллизии построек и корпуса аппроксимированы, нет деформации корпуса или постоянного урона. Нет сохранений и сетевой части.

## Визуальные режимы

V — PSX, PSX + диорама, PSX + макро, PSX + сумерки. G — отдельно качество 420p/280p. C — свободная орбитальная камера или высокий обзор. L — фонарик на скафандре (только вне корабля). Атмосфера рассчитывается по лучу камеры и ограничивается реальной глубиной непрозрачной сцены. Оптическая фокусировка привязана к персонажу/кораблю и защищает контуры объектов; ретро-дизеринг выполняется после оптики. Вдохновение: глубинная оптика The Last Summer и диапазоны фокуса Ballistica (BombSquad), не копия ассетов или движка.

### Model asset and render recovery

The supplied FBX astronaut is converted to a compact 770-triangle mesh (original topology and UV layout, millimetre positions, 128×128 basecolor). `assets/astronaut.geom.bin` is deflate-compressed and loaded by `src/astronaut_asset.js`. Source mesh is unrigged; walking uses a small procedural vertex deformation. A procedural astronaut remains available if asset loading fails. The standard PSX path is independent of the optional depth-of-field target, and on a failed post-process the renderer falls back to baseline PSX or direct rendering. `window.__spaceDemo.getState()` includes `astronautAsset` and `renderFallback`.

### Free-flight attitude

No radial attitude target, Euler-angle return spring, automatic retrograde alignment, or autopilot. Gravity affects translation only. Angular acceleration and bounded local rates model attitude control; SAS is optional rate damping, enabled by default. Contact uses the support extent of an approximate hull transformed into the ground-normal frame. This is not a full rigid-body inertia tensor or collision-torque simulation. EVA retains its local radial walking frame; the flight camera does not use it to rotate the view.
