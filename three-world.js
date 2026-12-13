import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

(() => {
  "use strict";
  const host = document.getElementById("mansion-3d");
  if (!host) return;

  const scene = new THREE.Scene();
  // Keep the exterior in clear daytime; the mansion interiors retain their warm fixture lighting.
  scene.background = new THREE.Color(0x8fc5ed);
  scene.fog = new THREE.FogExp2(0xc8dff0, 0.0018);
  const camera = new THREE.PerspectiveCamera(74, 1, 0.1, 220);
  camera.position.set(0, 1.68, 17);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  host.prepend(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xd9edff, 0x77664b, 1.45));
  const sun = new THREE.DirectionalLight(0xffe5bd, 2.0);
  sun.position.set(-28, 42, -18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  scene.add(sun);

  // Repository-provided material images are the authoritative surface references.
  const textureLoader = new THREE.TextureLoader();
  const marbleTexture = textureLoader.load("./大理石.jpeg");
  marbleTexture.colorSpace = THREE.SRGBColorSpace;
  marbleTexture.wrapS = marbleTexture.wrapT = THREE.RepeatWrapping;
  marbleTexture.repeat.set(2.2, 2.2);
  marbleTexture.anisotropy = 4;

  const wallTexture = textureLoader.load("./壁.jpeg");
  wallTexture.colorSpace = THREE.SRGBColorSpace;
  wallTexture.wrapS = wallTexture.wrapT = THREE.RepeatWrapping;
  wallTexture.repeat.set(2.0, 1.0);
  wallTexture.anisotropy = 4;

  const mat = {
    wall: new THREE.MeshStandardMaterial({ color: 0xffffff, map: wallTexture, roughness: 0.88 }),
    floor: new THREE.MeshStandardMaterial({ color: 0xffffff, map: marbleTexture, roughness: 0.28, metalness: 0.02 }),
    marble: new THREE.MeshStandardMaterial({ color: 0xffffff, map: marbleTexture, roughness: 0.24, metalness: 0.025 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x281b14, roughness: 0.72 }),
    trim: new THREE.MeshStandardMaterial({ color: 0xa18156, roughness: 0.55 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x121722, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x263c50, emissive: 0x172a3d, emissiveIntensity: 0.65, roughness: 0.2 }),
    carpet: new THREE.MeshStandardMaterial({ color: 0x493039, roughness: 1 }),
    gold: new THREE.MeshStandardMaterial({ color: 0x9a7547, metalness: 0.55, roughness: 0.36 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0xe8dfcc, roughness: 0.88 }),
    ceilingWood: new THREE.MeshStandardMaterial({ color: 0x62472e, roughness: 0.76 })
  };
  const wallColliders = [];
  const floors = [];
  function addObstacle(x, z, w, d, level, padding = 0) {
    wallColliders.push({
      minX: x - w / 2 - padding, maxX: x + w / 2 + padding,
      minZ: z - d / 2 - padding, maxZ: z + d / 2 + padding,
      level
    });
  }
  const rooms = [];

  function addBox(w, h, d, material, x, y, z, cast = true, collision = false) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (collision) wallColliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, level: Math.round((y - 2.05) / 4.2) });
    return mesh;
  }

  function floorTile(x, z, w, d, level, material = mat.floor) {
    const y = level * 4.2;
    addBox(w, 0.22, d, material, x, y - 0.11, z, false, false);
    floors.push({ x, z, w, d, level });
  }

  function wallSegment(x1, z1, x2, z2, level, thickness = 0.24) {
    const y = level * 4.2 + 2.05;
    const dx = x2 - x1, dz = z2 - z1;
    const length = Math.hypot(dx, dz);
    const mesh = addBox(Math.abs(dx) > Math.abs(dz) ? length : thickness, 4.1,
      Math.abs(dz) > Math.abs(dx) ? length : thickness, mat.wall,
      (x1 + x2) / 2, y, (z1 + z2) / 2, true, true);
    return mesh;
  }

  function room(name, x, z, w, d, level, options = {}) {
    const base = level * 4.2;
    const floorMat = mat.marble; // All interior floors use 大理石.jpeg as the standard finish.
    floorTile(x, z, w, d, level, floorMat);
    rooms.push({ name, x, z, w, d, level });

    // Traditional saobuchi ceiling: pale ceiling boards with regularly spaced
    // exposed wooden battens. Keep the atrium and outdoor terraces open above.
    if (!options.noCeiling && !["アトリウム", "プールデッキ", "パティオ"].includes(name)) {
      const ceilingY = base + 3.98;
      addBox(w, 0.12, d, mat.ceiling, x, ceilingY, z, false, false);
      const battenCount = Math.max(3, Math.floor(w / 0.85) + 1);
      for (let i = 0; i < battenCount; i++) {
        const bx = x - w / 2 + (w / (battenCount - 1)) * i;
        addBox(0.075, 0.09, d, mat.ceilingWood, bx, ceilingY - 0.105, z, false, false);
      }
      // A restrained perimeter frame finishes the traditional ceiling.
      addBox(w, 0.11, 0.13, mat.wood, x, ceilingY - 0.045, z - d / 2 + 0.065, false, false);
      addBox(w, 0.11, 0.13, mat.wood, x, ceilingY - 0.045, z + d / 2 - 0.065, false, false);
    }
    const gap = options.open ? 0 : Math.min(2.25, Math.max(1.35, Math.min(w, d) * 0.24));
    const halfW = w / 2, halfD = d / 2;
    const edges = [
      [x - halfW, z - halfD, x + halfW, z - halfD, "h"],
      [x - halfW, z + halfD, x + halfW, z + halfD, "h"],
      [x - halfW, z - halfD, x - halfW, z + halfD, "v"],
      [x + halfW, z - halfD, x + halfW, z + halfD, "v"]
    ];
    if (!options.noWalls) edges.forEach(edge => {
      const [x1, z1, x2, z2, axis] = edge;
      if (options.openEdges && options.openEdges.includes(axis)) return;
      const len = axis === "h" ? w : d;
      const doorGap = Math.min(gap, len * 0.42);
      if (axis === "h") {
        wallSegment(x1, z1, x - doorGap / 2, z1, level);
        wallSegment(x + doorGap / 2, z1, x2, z1, level);
        addBox(doorGap, 0.22, 0.16, mat.trim, x, base + 0.12, z1, false, false);
      } else {
        wallSegment(x1, z1, x1, z - doorGap / 2, level);
        wallSegment(x1, z + doorGap / 2, x1, z2, level);
        addBox(0.16, 0.22, doorGap, mat.trim, x1, base + 0.12, z, false, false);
      }
    });
    // Decorative crown trim.
    addBox(w, 0.12, 0.12, mat.trim, x, base + 4.0, z - halfD, false);
    addBox(0.12, 0.12, d, mat.trim, x - halfW, base + 4.0, z, false);
  }

  function table(x, z, level, w = 2.2, d = 1.2) {
    const y = level * 4.2;
    addObstacle(x, z, w, d, level, 0.12);
    addBox(w, 0.14, d, mat.wood, x, y + 0.82, z);
    for (const dx of [-w * 0.42, w * 0.42]) for (const dz of [-d * 0.35, d * 0.35]) {
      addBox(0.12, 0.8, 0.12, mat.trim, x + dx, y + 0.4, z + dz);
    }
  }

  function sofa(x, z, level, rotation = 0) {
    const group = new THREE.Group();
    const y = level * 4.2;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.42, 0.88), mat.carpet);
    seat.position.y = y + 0.48;
    group.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.9, 0.2), mat.wood);
    back.position.set(0, y + 0.9, -0.35);
    group.add(back);
    group.position.set(x, 0, z);
    group.rotation.y = rotation;
    scene.add(group);
    addObstacle(x, z, 2.8, 1.15, level, 0.12);
  }

  function bed(x, z, level, w = 2.2, d = 3.1) {
    const y = level * 4.2;
    addObstacle(x, z, w + 0.18, d + 0.18, level, 0.08);
    addBox(w, 0.42, d, mat.wood, x, y + 0.25, z);
    addBox(w * 0.94, 0.2, d * 0.72, mat.carpet, x, y + 0.55, z + 0.16);
    addBox(w * 0.9, 0.22, 0.72, mat.marble, x, y + 0.72, z - d * 0.32);
    addBox(w, 0.9, 0.16, mat.wood, x, y + 0.7, z - d * 0.5);
  }

  function lamp(x, z, level, intensity = 4) {
    const baseY = level * 4.2;
    const light = new THREE.SpotLight(0xe8bd83, intensity * 2.2, 15, Math.PI / 3.1, 0.55, 1.4);
    light.position.set(x, baseY + 3.55, z);
    light.target.position.set(x, baseY + 0.08, z);
    scene.add(light, light.target);
    light.castShadow = false;
    // Fixture placeholder only; the final lamp texture will be supplied separately.
    addBox(0.32, 0.12, 0.32, mat.gold, x, baseY + 3.88, z, false);
  }

  // 1F: the central atrium is the visual and navigational anchor.
  room("グランドエントランス", 0, 15, 9, 8, 0, { marble: true });
  room("アトリウム", 0, 0, 11, 11, 0, { marble: true });
  room("フォーマルリビング", -11, -5, 10, 8, 0, { carpet: true });
  room("フォーマルダイニング", 11, -5, 10, 8, 0, { marble: true });
  room("プールデッキ", -20, -14, 8, 10, 0, { open: true, noWalls: true, noCeiling: true });
  room("パティオ", 0, -17, 10, 7, 0, { open: true, noWalls: true, noCeiling: true });
  room("ゲームルーム（北）", 21, -5, 8, 8, 0, { carpet: true });
  room("書斎", -20, -3, 8, 7, 0, { carpet: true });
  room("キッチン＆パントリー", -20, 6, 8, 9, 0);
  room("ゲームルーム（南）", -20, 17, 8, 8, 0, { carpet: true });
  room("メイドルーム", 11, 8, 7, 7, 0);
  room("サービス廊下", 20, 8, 8, 7, 0);
  room("ガレージ", 21, 19, 12, 11, 0, { marble: true });
  room("バー", 11, 15, 7, 5, 0);
  room("地下ワインセラー入口", -5, 22, 7, 4, 0);

  // Proper connecting corridors, rather than isolated room floor plates.
  function corridor(x, z, w, d, level, axis = "x") {
    const base = level * 4.2;
    floorTile(x, z, w, d, level, mat.marble);
    addBox(w, 0.12, d, mat.ceiling, x, base + 3.98, z, false, false);
    if (axis === "x") {
      wallSegment(x - w / 2, z - d / 2, x + w / 2, z - d / 2, level);
      wallSegment(x - w / 2, z + d / 2, x + w / 2, z + d / 2, level);
    } else {
      wallSegment(x - w / 2, z - d / 2, x - w / 2, z + d / 2, level);
      wallSegment(x + w / 2, z - d / 2, x + w / 2, z + d / 2, level);
    }
    // Dark timber skirting makes the hall visually continuous with the rooms.
    addBox(w, 0.42, 0.08, mat.wood, x, base + 0.22, z - d / 2 + 0.05, false, false);
    addBox(w, 0.42, 0.08, mat.wood, x, base + 0.22, z + d / 2 - 0.05, false, false);
  }
  corridor(0, 8.35, 3.2, 5.7, 0, "z");
  corridor(13.2, 10.0, 13.0, 3.2, 0, "x");
  corridor(-13.5, 10.0, 13.0, 3.2, 0, "x");
  corridor(0, 12.9, 3.2, 6.0, 0, "z");
  corridor(0, 9.0, 3.2, 3.0, 1, "z");

  // Pool on the west terrace, with a dark reflective water surface.
  addBox(5.8, 0.12, 5.2, mat.glass, -20, 0.03, -14, false);
  for (const edge of [
    [-23.1,-14,6.2,0.28],[-16.9,-14,6.2,0.28],[-20,-16.7,0.28,5.6],[-20,-11.3,0.28,5.6]
  ]) addBox(edge[2],0.28,edge[3],mat.marble,edge[0],0.12,edge[1],false);
  // Exterior landscaping: a paved garden walk, low planters and compact trees.
  const gardenMat = new THREE.MeshStandardMaterial({ color: 0x263b2b, roughness: 1 });
  const pathMat = new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 0.92 });
  addBox(2.8, 0.08, 12, pathMat, -14.2, 0.015, -14, false);
  addBox(10, 0.08, 2.4, pathMat, -20, 0.015, -20.2, false);
  function gardenTree(x, z, scale = 1) {
    addBox(0.28 * scale, 1.6 * scale, 0.28 * scale, mat.wood, x, 0.8 * scale, z, true, true);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.9 * scale, 10, 8), gardenMat);
    crown.position.set(x, 2.05 * scale, z);
    crown.castShadow = true;
    scene.add(crown);
    addObstacle(x, z, 1.45 * scale, 1.45 * scale, 0, 0.1);
  }
  gardenTree(-25.2, -10.5, 1.0);
  gardenTree(-25.0, -18.2, 0.85);
  gardenTree(-14.7, -19.5, 0.9);
  for (const x of [-24.5, -15.5]) {
    addBox(0.9, 0.42, 0.9, mat.wood, x, 0.21, -22.5, true, true);
    addObstacle(x, -22.5, 0.9, 0.9, 0, 0.08);
  }
  // 1F furnishings and recognizable landmarks.
  sofa(-11, -5, 0, Math.PI);
  sofa(-11, -2.1, 0, 0);
  table(-11, -5, 0, 2.8, 1.3);
  table(11, -5, 0, 3.6, 1.4);
  table(0, 0, 0, 2.1, 1.2);
  bed(11, 8, 0, 1.7, 2.4);
  // Garage: replace the placeholder sofa-like blocks with two recognizable cars.
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.96 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9da5ad, metalness: 0.72, roughness: 0.3 });
  const carGlass = new THREE.MeshStandardMaterial({ color: 0x172b3d, metalness: 0.18, roughness: 0.16 });
  const headLampMat = new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffd98a, emissiveIntensity: 0.65 });
  const tailLampMat = new THREE.MeshStandardMaterial({ color: 0x8d1720, emissive: 0x5a080d, emissiveIntensity: 0.45 });
  function garageCar(x, z, paintColor) {
    const paint = new THREE.MeshStandardMaterial({ color: paintColor, metalness: 0.58, roughness: 0.28 });
    const car = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.62, 4.45), paint);
    body.position.y = 0.78;
    body.castShadow = true;
    body.receiveShadow = true;
    car.add(body);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.2, 1.05), paint);
    hood.position.set(0, 1.12, -1.52);
    car.add(hood);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.78, 2.25), paint);
    cabin.position.set(0, 1.42, 0.05);
    cabin.castShadow = true;
    car.add(cabin);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.57, 0.055), carGlass);
    windshield.position.set(0, 1.48, -1.09);
    windshield.rotation.x = -0.12;
    car.add(windshield);
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.52, 0.055), carGlass);
    rearGlass.position.set(0, 1.47, 1.18);
    rearGlass.rotation.x = 0.12;
    car.add(rearGlass);
    for (const side of [-1, 1]) {
      const sideWindow = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.48, 1.65), carGlass);
      sideWindow.position.set(side * 0.825, 1.46, 0.04);
      car.add(sideWindow);
      for (const wz of [-1.42, 1.42]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18), tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(side * 1.04, 0.43, wz);
        wheel.castShadow = true;
        car.add(wheel);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.255, 16), rimMat);
        rim.rotation.z = Math.PI / 2;
        rim.position.copy(wheel.position);
        car.add(rim);
      }
    }
    for (const side of [-1, 1]) {
      const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.07), headLampMat);
      headlight.position.set(side * 0.62, 0.91, -2.24);
      car.add(headlight);
      const taillight = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.17, 0.07), tailLampMat);
      taillight.position.set(side * 0.65, 0.91, 2.24);
      car.add(taillight);
    }
    car.position.set(x, 0, z);
    scene.add(car);
    addObstacle(x, z, 2.5, 4.9, 0, 0.16);
  }
  garageCar(18.0, 19.0, 0x263f63);
  garageCar(24.0, 19.0, 0x777b80);
  // Atrium railings leave the center open through both floors.
  for (let a = 0; a < 4; a++) {
    const y = 1.05;
    if (a < 2) addBox(10.5, 0.12, 0.12, mat.gold, 0, y, a === 0 ? -5.55 : 5.55, false);
    else addBox(0.12, 0.12, 10.5, mat.gold, a === 2 ? -5.55 : 5.55, y, 0, false);
  }
  for (const p of [[-15,-8],[-20,0],[-20,10],[-20,19],[0,-17],[11,-5],[21,-5],[11,15],[21,19],[0,15]]) lamp(p[0], p[1], 0, 3.8);

  // 2F: bedrooms, lounge, library, theatre and a gallery around the void.
  room("追加寝室1（北西）", -18, -15, 9, 7, 1, { carpet: true });
  room("ラウンジ", -7, -15, 10, 7, 1, { carpet: true });
  room("主寝室", 13, -15, 12, 8, 1, { carpet: true });
  room("主バスルーム", 23, -15, 6, 8, 1, { marble: true });
  room("巨大ウォークインクローゼット", 19, -5, 10, 7, 1);
  room("図書室＆吹き抜け", 21, 7, 11, 10, 1, { carpet: true });
  room("シアタールーム", 20, 20, 12, 8, 1, { carpet: true });
  room("追加寝室2", 5, 20, 9, 8, 1, { carpet: true });
  room("子供部屋", -18, 20, 9, 8, 1, { carpet: true });
  room("追加寝室1（南西）", -19, 5, 8, 8, 1, { carpet: true });
  room("2階ラウンジ廊下", 0, 9, 10, 18, 1, { open: true });
  // Second-floor atrium remains an open void.
  bed(-18, -15, 1);
  sofa(-7, -15, 1);
  bed(13, -15, 1, 2.6, 3.4);
  bed(5, 20, 1);
  bed(-18, 20, 1);
  sofa(20, 20, 1, Math.PI / 2);
  // Library shelves.
  for (let i = 0; i < 4; i++) {
    addBox(0.55, 3.0, 5.8, mat.wood, 17 + i * 2.1, 5.7, 7);
    addObstacle(17 + i * 2.1, 7, 0.8, 6.0, 1, 0.08);
    for (let j = 0; j < 5; j++) addBox(0.62, 0.06, 5.9, mat.trim, 17 + i * 2.1, 4.45 + j * 0.52, 7, false);
  }
  // Theatre screen and seating.
  addBox(5.8, 2.8, 0.2, mat.dark, 20, 5.8, 23.7, false);
  addBox(5.4, 2.4, 0.08, mat.glass, 20, 5.8, 23.55, false);
  for (let i = 0; i < 3; i++) sofa(16 + i * 3.2, 18 + i * 1.15, 1, Math.PI);
  for (const p of [[-18,-15],[-7,-15],[13,-15],[23,-15],[19,-5],[21,7],[20,20],[5,20],[-18,20],[-19,5]]) lamp(p[0], p[1], 1, 3.4);

  // The open central atrium: upper gallery rails, no floor in the middle.
  const railY = 4.2 + 1.05;
  for (const z of [-5.8, 5.8]) addBox(11.5, 0.14, 0.14, mat.gold, 0, railY, z, false);
  for (const x of [-5.8, 5.8]) addBox(0.14, 0.14, 11.5, mat.gold, x, railY, 0, false);
  // Staircases, one grand stair near the atrium and one service stair.
  for (let i = 0; i < 14; i++) {
    const y = 0.18 + i * 0.29;
    addBox(3.2, 0.18, 0.72, mat.wood, 7.4, y, 7.0 - i * 0.42);
  }
  for (let i = 0; i < 12; i++) addBox(1.8, 0.16, 0.62, mat.wood, 20.2, 0.18 + i * 0.32, 10.2 - i * 0.46);

  // Basement wine cellar: reached through the marked south-west entrance.
  room("地下ワインセラー", -7, 29, 13, 10, -1, { carpet: false });
  for (let x = -12; x <= -2; x += 2) {
    addBox(0.55, 2.7, 7.2, mat.wood, x, -2.1, 29);
    for (let row = 0; row < 3; row++) for (let col = 0; col < 5; col++) {
      addBox(0.23, 0.38, 0.23, mat.trim, x, -3.0 + row * 0.72, 26 + col * 1.4, false);
    }
  }
  lamp(-7, 29, -1, 2.8);

  // Estate grounds: a bright, landscaped private property surrounding the mansion.
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x66865a, roughness: 1 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x777a7b, roughness: 0.94 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x765b4a, roughness: 0.96 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x45494b, roughness: 0.96 });
  const gravelMat = new THREE.MeshStandardMaterial({ color: 0xaaa69a, roughness: 1 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x202a30, metalness: 0.68, roughness: 0.42 });
  const estateGround = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), grassMat);
  estateGround.rotation.x = -Math.PI / 2;
  estateGround.position.set(0, -0.28, 0);
  estateGround.receiveShadow = true;
  scene.add(estateGround);

  // Long private drive, turning apron and public road beyond the main gate.
  addBox(8.5, 0.1, 58, asphaltMat, 0, -0.16, 15, false);
  addBox(15, 0.1, 8, asphaltMat, 0, -0.16, 43, false);
  addBox(34, 0.1, 9, asphaltMat, 0, -0.16, 51, false);
  for (const x of [-5.1, 5.1]) {
    addBox(0.18, 0.025, 57, gravelMat, x, -0.095, 15, false);
  }
  for (let z = -10; z <= 40; z += 10) {
    addBox(0.16, 0.025, 2.4, gravelMat, 0, -0.09, z, false);
  }

  // Tall stone perimeter wall with capped pillars. The front opening is reserved for the main gate.
  function perimeterWall(x, z, w, d) {
    addBox(w, 3.4, d, stoneMat, x, 1.42, z, true, false);
    addBox(w + 0.18, 0.22, d + 0.18, mat.trim, x, 3.23, z, true, false);
    addObstacle(x, z, w, d, 0, 0.18);
  }
  perimeterWall(-44, 0, 0.8, 88);
  perimeterWall(44, 0, 0.8, 88);
  perimeterWall(-22, -44, 44, 0.8);
  perimeterWall(22, -44, 44, 0.8);
  perimeterWall(-22, 44, 34, 0.8);
  perimeterWall(22, 44, 34, 0.8);
  function gatePillar(x, z) {
    addBox(1.15, 4.2, 1.15, stoneMat, x, 1.82, z, true, false);
    addBox(1.5, 0.3, 1.5, mat.trim, x, 4.08, z, true, false);
    addObstacle(x, z, 1.2, 1.2, 0, 0.1);
  }
  gatePillar(-5.8, 44);
  gatePillar(5.8, 44);
  // Decorative closed iron gate leaves with a clear central drive opening.
  for (const side of [-1, 1]) {
    const gate = new THREE.Group();
    const panelW = 5.0;
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.14, 0.14), ironMat);
    rail1.position.y = 1.05;
    gate.add(rail1);
    const rail2 = rail1.clone();
    rail2.position.y = 2.35;
    gate.add(rail2);
    for (let i = 0; i <= 10; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.35, 0.075), ironMat);
      bar.position.set(-panelW / 2 + i * panelW / 10, 1.7, 0);
      gate.add(bar);
    }
    gate.position.set(side * 3.25, 0, 44);
    scene.add(gate);
    addObstacle(side * 3.25, 44, panelW, 0.35, 0, 0.08);
  }

  // Main guardhouse with windows and a small covered entrance.
  addBox(4.8, 2.8, 4.0, brickMat, 9.2, 1.25, 40.0, true, true);
  addBox(5.2, 0.22, 4.4, mat.dark, 9.2, 2.78, 40.0, true, false);
  addBox(4.9, 1.1, 0.08, mat.glass, 9.2, 1.55, 37.96, false, false);
  addBox(1.2, 2.0, 0.12, mat.wood, 9.2, 1.0, 37.88, true, false);
  // Camera housings are visual props only.
  for (const x of [-5.8, 5.8]) {
    addBox(0.32, 0.22, 0.48, ironMat, x, 3.55, 43.1, false, false);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mat.glass);
    lens.position.set(x, 3.5, 42.83);
    scene.add(lens);
  }

  // Discreet service entrance on the far side of the property.
  gatePillar(-3.0, -44);
  gatePillar(3.0, -44);
  addBox(5.1, 2.3, 0.22, ironMat, 0, 1.15, -44, true, false);
  addObstacle(0, -44, 5.1, 0.4, 0, 0.08);
  addBox(3.2, 2.5, 3.0, brickMat, 8, 1.1, -41.0, true, true);
  addBox(3.35, 0.18, 3.15, mat.dark, 8, 2.45, -41.0, true, false);

  // Private woodland buffers the estate from the surrounding mountain road.
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x59402c, roughness: 1 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x315b3b, roughness: 1 });
  function forestTree(x, z, scale = 1) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.32 * scale, 2.8 * scale, 7), trunkMat);
    trunk.position.set(x, 1.4 * scale, z);
    trunk.castShadow = true;
    scene.add(trunk);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.55 * scale, 3.8 * scale, 8), foliageMat);
    crown.position.set(x, 4.0 * scale, z);
    crown.castShadow = true;
    scene.add(crown);
    addObstacle(x, z, 0.9 * scale, 0.9 * scale, 0, 0.08);
  }
  for (const [x,z,scale] of [
    [-37,-35,1.2],[-29,-39,1],[-18,-37,1.1],[-8,-38,0.9],[17,-38,1.1],[29,-37,1.2],[38,-28,1.1],
    [-38,-20,1],[-39,-5,1.2],[-38,12,1],[-38,28,1.2],[-31,36,1],[-20,37,0.9],
    [18,37,1],[30,36,1.1],[38,25,1.2],[38,8,1],[38,-10,1.1],[29,30,0.9],[-30,25,1]
  ]) forestTree(x,z,scale);

  // A winding approach road outside the gate and a distant neighbouring residence.
  addBox(7, 0.12, 19, asphaltMat, 0, -0.18, 60, false);
  addBox(10, 0.12, 12, asphaltMat, 5, -0.18, 70, false);
  addBox(6.5, 3.2, 5.5, brickMat, -27, 1.35, -25, true, false);
  addBox(7.0, 0.28, 6.0, mat.dark, -27, 3.1, -25, true, false);
  addBox(2.0, 1.4, 0.08, mat.glass, -27, 1.65, -27.78, false, false);


  // 3D player characters: every seat uses the same original Ebikatsu-kun mascot.
  const characterGroups = [];
  const characterClock = new THREE.Clock();
  const ebiMaterials = {
    orange: new THREE.MeshStandardMaterial({ color: 0xf28a36, roughness: 0.58 }),
    orangeLight: new THREE.MeshStandardMaterial({ color: 0xffb45e, roughness: 0.5 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf4f3ed, roughness: 0.72 }),
    black: new THREE.MeshStandardMaterial({ color: 0x17151a, roughness: 0.38 }),
    red: new THREE.MeshStandardMaterial({ color: 0xc92f45, roughness: 0.48 }),
    redLight: new THREE.MeshStandardMaterial({ color: 0xf06b70, roughness: 0.45 }),
    olive: new THREE.MeshStandardMaterial({ color: 0x68713b, roughness: 0.78 })
  };

  function makeEbikatsuCharacter(player, index) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), ebiMaterials.white);
    torso.scale.set(0.43, 0.57, 0.34);
    torso.position.y = 0.72;
    torso.castShadow = true;
    torso.receiveShadow = true;
    body.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), ebiMaterials.orange);
    head.scale.set(0.53, 0.44, 0.46);
    head.position.set(0, 1.43, 0);
    head.castShadow = true;
    body.add(head);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), ebiMaterials.black);
      eye.scale.set(0.78, 1.5, 0.55);
      eye.position.set(side * 0.18, 1.47, 0.414);
      body.add(eye);
    }

    // Shrimp-tail antenna, not a bow: a small curved tail silhouette above the head.
    const tailShape = new THREE.Shape();
    tailShape.moveTo(-0.13, -0.08);
    tailShape.quadraticCurveTo(-0.20, 0.10, -0.02, 0.18);
    tailShape.lineTo(0.11, 0.27);
    tailShape.lineTo(0.17, 0.13);
    tailShape.lineTo(0.08, 0.08);
    tailShape.lineTo(0.19, -0.03);
    tailShape.lineTo(0.05, -0.12);
    tailShape.quadraticCurveTo(-0.05, -0.17, -0.13, -0.08);
    const tail = new THREE.Mesh(new THREE.ShapeGeometry(tailShape), ebiMaterials.red);
    tail.position.set(0.02, 1.79, 0.015);
    tail.rotation.z = -0.22;
    tail.castShadow = true;
    body.add(tail);

    // The red tie is a defining part of the mascot silhouette.
    const tieShape = new THREE.Shape();
    tieShape.moveTo(0, 0.13);
    tieShape.lineTo(0.105, 0.07);
    tieShape.lineTo(0.055, -0.19);
    tieShape.lineTo(0, -0.25);
    tieShape.lineTo(-0.055, -0.19);
    tieShape.lineTo(-0.105, 0.07);
    tieShape.closePath();
    const tie = new THREE.Mesh(new THREE.ShapeGeometry(tieShape), ebiMaterials.red);
    tie.position.set(0, 0.99, 0.326);
    tie.castShadow = true;
    body.add(tie);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), ebiMaterials.redLight);
    knot.scale.set(1, 0.8, 0.45);
    knot.position.set(0, 1.105, 0.345);
    body.add(knot);

    for (const side of [-1, 1]) {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 14), ebiMaterials.white);
      hand.position.set(side * 0.58, 0.78, 0.02);
      hand.scale.set(1, 0.95, 0.92);
      hand.castShadow = true;
      body.add(hand);

      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), ebiMaterials.olive);
      foot.scale.set(1.15, 0.52, 1.3);
      foot.position.set(side * 0.23, 0.105, 0.04);
      foot.castShadow = true;
      body.add(foot);
    }

    // Small floating nameplate keeps the 3D cast identifiable without changing the mascot.
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(8, 11, 19, 0.82)";
    ctx.fillRect(5, 5, 502, 118);
    ctx.strokeStyle = "rgba(211, 177, 119, 0.8)";
    ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, 502, 118);
    ctx.fillStyle = "#f1e8d7";
    ctx.font = "bold  thirtypx sans-serif";
    ctx.font = "bold 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = player.is_bot ? "えびかつ君 CPU" : (player.display_name || "PLAYER");
    ctx.fillText(label.slice(0, 18), 256, 64);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const labelSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
    labelSprite.position.set(0, 2.18, 0);
    labelSprite.scale.set(1.55, 0.39, 1);
    root.add(labelSprite);

    const positions = [
      [-4.0, 10.8], [-2.0, 10.8], [0, 10.8], [2.0, 10.8], [4.0, 10.8]
    ];
    const [x, z] = positions[index] || [0, 10.8];
    root.position.set(x, 0, z);
    // Face the initial first-person camera in the entrance hall.
    root.rotation.y = Math.PI;
    root.userData.baseY = 0;
    root.userData.phase = index * 0.9;
    root.userData.body = body;
    root.userData.isBot = Boolean(player.is_bot);
    scene.add(root);
    characterGroups.push(root);
    return root;
  }

  function setPlayers3D(players = []) {
    for (const group of characterGroups) {
      scene.remove(group);
      group.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach(material => {
            if (material.map) material.map.dispose();
            material.dispose();
          });
        }
      });
    }
    characterGroups.length = 0;
    players.slice(0, 5).forEach((player, index) => makeEbikatsuCharacter(player, index));
  }

  // Destination tuple order: [x, z, cameraY, floorLevel].
  const destinations = {
    "エントランスホール": [0, 15, 1.68, 0],
    "アトリウム": [0, 2, 1.68, 0],
    "フォーマルリビング": [-11, -5, 1.68, 0],
    "フォーマルダイニング": [11, -5, 1.68, 0],
    "書斎": [-20, -3, 1.68, 0],
    "ゲームルーム": [-20, 17, 1.68, 0],
    "ガレージ": [15.2, 19, 1.68, 0],
    "主寝室": [13, -15, 5.88, 1],
    "ラウンジ": [-7, -15, 5.88, 1],
    "図書室": [21, 7, 5.88, 1],
    "シアタールーム": [20, 20, 5.88, 1],
    "追加寝室": [5, 20, 5.88, 1],
    "地下ワインセラー": [-7, 29, -2.52, -1]
  };
  const keys = new Set();
  const clock = new THREE.Clock();
  let yaw = 0, pitch = 0, locked = false, active = false;

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  function blocked(x, z, level) {
    const y = level * 4.2;
    const radius = 0.34;
    for (const c of wallColliders) {
      if (c.level !== level) continue;
      const cx = Math.max(c.minX, Math.min(x, c.maxX));
      const cz = Math.max(c.minZ, Math.min(z, c.maxZ));
      if ((x - cx) ** 2 + (z - cz) ** 2 < radius ** 2) return true;
    }
    return false;
  }
  function currentLevel() { return camera.position.y < 0 ? -1 : (camera.position.y < 4.2 ? 0 : 1); }
  function goTo(name) {
    const p = destinations[name];
    if (!p) return;
    camera.position.set(p[0], p[2], p[1]);
    yaw = 0;
    pitch = 0;
    camera.rotation.set(0, 0, 0);
    if (name === "地下ワインセラー") camera.position.y = -2.1;
  }

  window.addEventListener("keydown", event => {
    if (["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(event.code)) event.preventDefault();
    keys.add(event.code);
    if (event.code === "KeyE" && active) {
      if (camera.position.y < 4.2) camera.position.set(0, 6.0, 9.0);
      else camera.position.set(0, 1.68, 13.5);
    }
  });
  window.addEventListener("keyup", event => keys.delete(event.code));
  renderer.domElement.addEventListener("click", () => {
    if (active && document.pointerLockElement !== renderer.domElement) renderer.domElement.requestPointerLock?.();
  });
  document.addEventListener("pointerlockchange", () => {
    locked = document.pointerLockElement === renderer.domElement;
    host.classList.toggle("is-locked", locked);
    document.getElementById("enter-3d").classList.toggle("hidden", locked);
  });
  document.addEventListener("mousemove", event => {
    if (!locked) return;
    yaw -= event.movementX * 0.0022;
    pitch = Math.max(-1.12, Math.min(1.12, pitch - event.movementY * 0.002));
  });
  document.getElementById("enter-3d").addEventListener("click", () => {
    active = true;
    document.getElementById("enter-3d").classList.add("hidden");
    renderer.domElement.requestPointerLock?.();
  });

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.04);
    const characterTime = characterClock.getElapsedTime();
    for (const group of characterGroups) {
      group.position.y = group.userData.baseY + Math.sin(characterTime * 2.1 + group.userData.phase) * 0.035;
      group.userData.body.rotation.z = Math.sin(characterTime * 1.35 + group.userData.phase) * 0.018;
    }
    if (active) {
      const forward = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
      const side = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
      const turn = (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0);
      yaw -= turn * dt * 1.55;
      const direction = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const move = direction.multiplyScalar(forward).add(right.multiplyScalar(side));
      if (move.lengthSq()) {
        move.normalize().multiplyScalar(dt * 4.0);
        const level = currentLevel();
        const nx = camera.position.x + move.x, nz = camera.position.z + move.z;
        if (!blocked(nx, camera.position.z, level)) camera.position.x = nx;
        if (!blocked(camera.position.x, nz, level)) camera.position.z = nz;
      }
      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
    }
    renderer.render(scene, camera);
  }
  animate();
  document.getElementById("three-loading").textContent = "FLOORPLAN LOADED · 1F / 2F / B1";
  window.Mansion3D = { start() { active = true; resize(); }, goTo, setPlayers: setPlayers3D, clearPlayers() { setPlayers3D([]); } };
})();
