# Emberfall Isles — Upgrade Plan （升级方案）

Goal: turn a polished delivery game into a small, rich 2D open world —
story-driven, gently survival-flavoured, free to explore — without
changing the art style, UI language, islands, or camera. No blocks,
no 3D, no rebuild: every system layers onto the existing game.

## 1. Story main quest （剧情主线）
- Backstory: ten years ago the Great Storm drowned the Duskfall lamp;
  courier Liora's mail boat never came home; her mother Wren kept the
  dark; her child now wears her orange scarf.
- Prologue cutscene (5 lines, letterboxed, typewriter, E to advance).
- Six chapters mapped 1:1 onto the delivery chain: chapter title card,
  opening narration, emotional "heart beat" at each delivery.
- Finale: lamp lit, harbour lanterns answer, a sail turns home,
  Wren's unsent letter on the completion screen.
- NPC dialogue gains emotional lines tied to the story and systems.
- Module: `game/src/story.js`. Verify: node --check, cutscene flow in
  browser, screenshots show chapter card / letter.

## 2. Guardian combat （刷怪战斗）
- Four shadow-thing types: Shadow Crab (shore, sidesteps), Dusk Wolf
  (pinewood, lunges), Gloom Wisp (marsh, weaves), Reef Brute (boss-ish).
- Lantern swing arc (J/Space/F), dodge roll with i-frames (K/L),
  hearts, knockback, hurt blink, camera shake.
- XP/levels (level 3 swings harder, max hearts grow), drops
  (hearts/coins), achievements, respawn, night boldness, lit-lamp calm.
- Defeated shades dissolve into violet fireflies — guarding, not gore.
- Module: `game/src/combat.js`. Verify: AI states, damage, level-up.

## 3. Gather & build （采集建造， small sandbox)
- Gather wood/stone/flowers from scenery nodes (G), regrowing nodes,
  resource pouch HUD.
- Build menu (B): campfire, lantern post, flower arch, lookout bench,
  mailbox garden — costs, placement rules (not on roads/water),
  comfort zones that mend hearts and warmth.
- Module: `game/src/build.js`. Verify: gather→afford→place loop.

## 4. Zoom + fog-hidden map （缩放 + 迷雾探索）
- Camera zoom: mouse wheel and +/- keys, wider range (0.34–1.45),
  speed-based ease-out kept.
- Exploration fog: 120px grid, radius reveal as you travel; minimap
  and parchment map show cloud-covered unexplored cells, landmarks
  appear only once visited, exploration % tracked.
- Light survival: warmth fades on cold nights (slows you, never
  kills), restored by day, campfires, benches and the lit lamp.
- Modules: `main.js` (reveal/warmth), `minimap.js` (fog render).
  Verify: map screenshot shows partial fog + explored route.

## 5. Watcher's Mailbox & easter eggs （守望者信箱彩蛋）
- Drift bottles on shores: 10 pre-written letters (comfort for hard
  days, courage, rest, grief, joy), parchment reading screen,
  letter album collection (x/10), achievements.
- Watcher's Mailbox on Emberwick green: choose a blessing, seal it
  with wax, send it out with the tide (ritual + hearts + confetti).
- Easter egg: carving inside the lighthouse door, readable after the
  lamp is lit — a blessing for whoever judges/reads by lamplight:
  天天开心，天天快乐 (happy every day, joyful every day).
- Module: `game/src/letters.js`. Verify: bottle→read→album,
  mailbox→write→send, carving after finale.

## 6. Healing visuals （治愈画面）
- Rainbow after evening rain, cherry petals + dandelion seeds,
  denser flower meadows with petal clusters, warm golden grade kept,
  fireflies, crescent moon, shooting stars (existing polish kept).
- New entity art in the same style: monsters, bottles, mailbox,
  campfire/lantern/arch/bench, swing arc, hearts.
- Verify: 4 screenshots (cover / fog map / mailbox letter / finale
  night), each ≤256KiB, real renderer via ?shot= scenes.

## Ship checklist
1. node --check every module.
2. Headless Chrome: all ?shot= scenes render, zero console errors;
   interactive smoke test (start, cutscene advance, swing, gather,
   build menu, letter) via scripted keys.
3. dossier build (MAKEFUN_OUTPUT_DIR) passes caps.
4. Commit, push emberfall branch, rebundle transcripts (incl. this
   session, email redacted), submit, poll checks.

## 7. Visual depth （视觉深度：不是纸片）
- Multi-layer parallax: distant island silhouettes + cloud layer move
  slower than the world; foreground foliage silhouettes drift faster
  across the frame edges, softly out of focus.
- Terrain elevation: contour rings, southern cliff shading, hill
  mounds with lit/shadow sides, island drop shadows into the sea.
- Dynamic light & shadow: long golden-hour shadows, god-rays,
  lantern/headlamp cones, rotating lighthouse beam, day/night grade.
- Animation & tilt: walk bob + arm/leg swing, body lean into
  movement, dodge squash, motorcycle lean, boat bob/roll, scarf sim.
- Water: foam scallops, depth contours, sun/moon glitter path,
  lamp reflections, entity reflection streaks near shores,
  lighthouse reflection column at night.
- Atmosphere particles: petals, dandelion seeds, fireflies, embers,
  shade fireflies, confetti, wind streaks, cloud shadows.
- Depth sorting: every entity/building/tree sorted by Y so the
  courier walks behind roofs and in front of fences correctly.
