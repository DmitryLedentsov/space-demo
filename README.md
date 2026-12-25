# Гравицапа — Система 09

Атмосферный 3D-прототип. Три миниатюрных сферических мира существуют в единой сцене: Ржавчина (промышленный узел), Мхарь (болота и грибы), Тихий (ледяной спутник). С космической боёвкой против тестового патруля, без загрузочных экранов.

## Запуск

GitHub Pages: Settings → Pages → Deploy from a branch → master / (root). Сборка не требуется: браузер загружает Three.js r170 и addons через закреплённый CDN import map. [Открыть демо](https://dmitryledentsov.github.io/space-demo/). Для запуска с CDN необходим доступ к cdn.jsdelivr.net.

```sh
npm install
npm run dev
```

Production: `npm run build`. Docker: `docker compose up -d --build` (внутренний порт frontend 80, совместим с обратным прокси). Для отдельного локального запуска: `docker build -t space-demo . && docker run --rm -p 8080:80 space-demo`.

## Управление

Старт на поверхности. Клик по миру захватывает мышь (Esc освобождает); если Pointer Lock недоступен, обзор перетаскиванием. Мышь вращает камеру по локальным осям с коротким сглаживанием. Q/E — свободный крен камеры на 360°, без возврата к горизонту. W/S — вперёд/назад, A/D — боковое движение, Space — подъём, Ctrl/X — снижение, Shift — форсаж. Отпущенные клавиши задают нулевую целевую скорость: Flight Assist плавно тормозит в пределах мощности двигателей. Вблизи поверхности горизонтальное движение плавно переходит в касательную плоскость, скорость уменьшается; для посадки достаточно снижаться до контакта. Отдельного режима и сохранённой тяги нет.

ЛКМ/Z — плазменная пушка, ПКМ — свободный обзор (направление движения сохраняется до отпускания, без сброса ракурса), Q/E — крен камеры, стрелки — резервное управление обзором, T — Flight Assist (без него корабль дрейфует). Колесо — масштаб, J — вызвать три корабля патруля, 1–3 — выбрать планету, Esc — снять цель.

F — выйти из остановившегося корабля или вернуться рядом с ним. В скафандре WASD — ход относительно камеры, Space — прыжок, Shift — бег. L — фонарик. V — графический пресет, C — камера, G — качество, H — HUD, M — звук, R — сброс.

## Устройство

Three.js r170 и Vite. Окружение, небо и эффекты созданы кодом; корабль и космонавт используют предоставленные модели. Сферический рельеф — детерминированный 3D-шум; суммарное притяжение всех тел, инерция, запаздывающая тяга, сопротивление атмосферы и контактные импульсы при посадке; ориентация корабля интегрируется кватернионом из локальных угловых скоростей, камера использует фиксированный мировой базис. Модели построек и растительности объединены по материалам и инстансируются. Свет — общее солнце, локальная карта теней, приглушённый HDR bloom, PSX-растр, Bayer dithering, 5-битный цвет и привязка вершин к сетке. Дым, искры, пыль и плазма используют ограниченные пулы частиц.

`src/util.js` — геометрия, шум, текстуры; `src/world.js` — планеты и объекты; `src/visuals.js` — корабль и VFX; `src/physics.js` — гравитация, интегрирование и контактные импульсы; `src/astronaut.js` — космонавт; `src/main.js` — управление, камера, рендер, UI и звук. `window.__spaceDemo.getState()` — диагностическое состояние.

Планеты неподвижны; физические единицы условны, гравитация обратно пропорциональна квадрату расстояния, масса корабля нормирована. Коллизии построек и корпуса аппроксимированы, нет деформации корпуса; урон снижает мощность двигателей и Flight Assist. Нет сохранений и сетевой части.

## Визуальные режимы

V — PSX, PSX + диорама, PSX + макро, PSX + сумерки. G — отдельно качество 420p/280p. C — обычная камера или высокий обзор. L — фонарик на скафандре (только вне корабля). Атмосфера рассчитывается по лучу камеры и ограничивается реальной глубиной непрозрачной сцены. Оптическая фокусировка привязана к персонажу/кораблю и защищает контуры объектов; ретро-дизеринг выполняется после оптики. Вдохновение: глубинная оптика The Last Summer и диапазоны фокуса Ballistica (BombSquad), не копия ассетов или движка.

### Model asset and render recovery

The supplied FBX astronaut is converted to a compact 770-triangle mesh (original topology and UV layout, millimetre positions, 128×128 basecolor). `assets/astronaut.geom.bin` is deflate-compressed and loaded by `src/astronaut_asset.js`. Source mesh is unrigged; it now has a 15-bone runtime skeleton, normalized per-vertex skinning weights and a two-bone IK leg solver. Gait phase is driven by actual speed and stance/swing, with terrain-height correction, run blending, idle breathing/head motion, jump and landing poses. A procedural astronaut remains available if asset loading fails. The standard PSX path is independent of the optional depth-of-field target, and on a failed post-process the renderer falls back to baseline PSX or direct rendering. `window.__spaceDemo.getState()` includes `astronautAsset` and `renderFallback`.

### Camera-relative flight

The camera owns a full quaternion orientation independently of the hull; mouse rotation and Q/E roll use local axes. The view and ship attitude have separate response rates. Engine force spools up/down, and render position interpolates between physics ticks. The camera boom contracts at terrain contact and recovers smoothly. Player intent is transient in the camera frame; a bounded velocity servo supplies acceleration, with limited gravity compensation and distinct horizontal/vertical engine capacity. Parked ships use contact physics rather than hovering. Near terrain movement blends toward a local tangent frame; the hull levels only at low speed during active control. Flight Assist off removes velocity correction and gravity compensation. Damage reduces available force and can cause a fall. The old bot flight controller remains unchanged. EVA retains its own camera and gait.

### Optical refinement

Diorama and macro reduce the depth-of-field radius, preserve very distant terrain detail and fade background blur out at higher camera altitude (12–48 m). Twilight retains its previous optical formula and parameters. The Last Summer's `character_motion.js` provided the stance/swing and speed-based gait reference; `idle_animation.js` the separation of idle activity. Skinning follows the standard Three.js SkinnedMesh/Bone/Skeleton model.

## Pixel-art asset revision

The previous vertex-color low-poly experiment was reverted completely. The original lighting, PSX shader, optics, quality settings, terrain relief, ship physics and EVA are retained. Moss now uses fixed RGBA pixel-art tree silhouettes, ferns, 128px ground/stone and mushroom cap/gill/stem textures. Non-ice trees use three fixed silhouettes; mushroom caps and rock geometry use smooth textured surfaces instead of flat shaded facets. The assets are generated offline with `node tools/bake-pixel-art.mjs` and committed as PNG files. Runtime chooses and places them; it does not generate their pixels. No external image-to-3D service. Texture loads fall back to the original material.

## Dogfight prototype

The SpaceCollectors OBJ is preserved at 3952 triangles with original UVs, normals and glass material split. The mesh is quantized to mm and deflated; the supplied red/yellow basecolor maps are downsampled to 256 px and palette-compressed. `src/ship_asset.js` shares geometry and materials across ships. The render-independent `src/flight.js` handles bounded axial acceleration, lateral slip, throttle, hover force, damage and continuous projectile collision. `src/combat.js` uses the same flight force for bots, 96 pooled bolts, moving-target segment tests and terrain substeps. Player and bots use the same weapon speed; hull damage reduces engine/assist/landing power. This is a local singleplayer prototype, not yet integrated with the multiplayer backend. Planets keep their existing scale and terrain; no permanent death or repairs yet.
