import * as THREE from 'three';
import type { Weather } from '../sim/types';

export interface CityScene {
  setWeather(weather: Weather): void;
  setNight(night: boolean): void;
  setMood(mood: number): void;
  dispose(): void;
}

interface BuildingSpec {
  name: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: number;
  flavor: string;
}

const BUILDINGS: BuildingSpec[] = [
  { name: '老茶馆', x: -26, z: -9.6, width: 8, depth: 6, height: 5.2, color: 0x8f7460, flavor: '竹椅、盖碗茶，五块钱能坐一下午。' },
  { name: '巷口面馆', x: -15, z: -9.6, width: 7, depth: 5.4, height: 4.1, color: 0xa3744f, flavor: '一碗红油抄手，辣得人眼泪汪汪。' },
  { name: '串串香', x: -4, z: -9.6, width: 7.5, depth: 5.2, height: 4.6, color: 0x9c5546, flavor: '塑料凳一摆，签子一数，夜就深了。' },
  { name: '旧书店', x: 7, z: -9.6, width: 6, depth: 5, height: 5.8, color: 0x6f6a55, flavor: '老板在打瞌睡，书页被翻得起了毛边。' },
  { name: '麻将馆', x: 17, z: -9.6, width: 7.5, depth: 5.4, height: 3.6, color: 0x7d6b5c, flavor: '哗啦哗啦，一整天都不缺人。' },
  { name: '修车摊', x: 27, z: -9.6, width: 6, depth: 4.6, height: 3.1, color: 0x5f6463, flavor: '扳手一敲，链条重新咬上了齿轮。' },
  { name: '社区超市', x: -27, z: 9.6, width: 8, depth: 6, height: 4.4, color: 0x6f7c6b, flavor: '灯泡发黄，货架上的辣条永远不缺。' },
  { name: '裁缝铺', x: -16, z: 9.6, width: 6, depth: 5.2, height: 3.4, color: 0x8a6c72, flavor: '缝纫机哒哒响，裤脚改得刚刚好。' },
  { name: '小酒馆', x: -5, z: 9.6, width: 7, depth: 5.4, height: 4.8, color: 0x7a5a48, flavor: '一杯浊酒，听隔壁桌吹牛。' },
  { name: '菜市场', x: 6, z: 9.6, width: 8, depth: 5.6, height: 4.2, color: 0x74785a, flavor: '清晨最热闹，晚市只剩下便宜菜。' },
  { name: '打字复印店', x: 17, z: 9.6, width: 6, depth: 5, height: 3.8, color: 0x5d6b7a, flavor: '复印五毛一张，老板顺带帮你排版。' },
  { name: '银行网点', x: 27, z: 9.6, width: 7.5, depth: 5.4, height: 6.4, color: 0x6a7482, flavor: '玻璃门一开，冷气和大堂经理一起迎上来。' },
];

export function createCityScene(
  canvas: HTMLCanvasElement,
  onBuildingClick: (name: string, flavor: string) => void,
): CityScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const daySky = new THREE.Color(0x9fb4c4);
  const nightSky = new THREE.Color(0x0e1422);
  const skyColor = daySky.clone();
  scene.background = skyColor;
  scene.fog = new THREE.Fog(skyColor, 45, 110);

  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.position.set(17, 13, 23);
  camera.lookAt(0, 2, 0);

  const ambient = new THREE.AmbientLight(0xfff6e8, 1.15);
  const hemi = new THREE.HemisphereLight(0xc4d8ff, 0x3b332a, 0.65);
  const dir = new THREE.DirectionalLight(0xffe0b0, 2.1);
  dir.position.set(20, 28, 14);
  const fill = new THREE.DirectionalLight(0x8fa7c9, 0.35);
  fill.position.set(-18, 12, -10);
  scene.add(ambient, hemi, dir, fill);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const track = <T extends THREE.BufferGeometry | THREE.Material>(item: T): T => {
    if (item instanceof THREE.BufferGeometry) geometries.push(item);
    else materials.push(item);
    return item;
  };

  const ground = new THREE.Mesh(
    track(new THREE.PlaneGeometry(96, 62)),
    track(new THREE.MeshLambertMaterial({ color: 0x2b2f35 })),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const road = new THREE.Mesh(
    track(new THREE.PlaneGeometry(92, 9)),
    track(new THREE.MeshLambertMaterial({ color: 0x34383f })),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.02;
  scene.add(road);

  for (const side of [-1, 1]) {
    const walk = new THREE.Mesh(
      track(new THREE.PlaneGeometry(92, 3.2)),
      track(new THREE.MeshLambertMaterial({ color: 0x565149 })),
    );
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(0, 0.03, side * 6.1);
    scene.add(walk);
  }

  const dashGeometry = track(new THREE.BoxGeometry(1.8, 0.05, 0.16));
  const dashMaterial = track(new THREE.MeshLambertMaterial({ color: 0xc9c2a4 }));
  const dashes = new THREE.InstancedMesh(dashGeometry, dashMaterial, 22);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 22; i += 1) {
    dummy.position.set(-40 + i * 4, 0.05, 0);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    dashes.setMatrixAt(i, dummy.matrix);
  }
  scene.add(dashes);

  const buildingGeometry = track(new THREE.BoxGeometry(1, 1, 1));
  const buildingMaterial = track(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const buildingMesh = new THREE.InstancedMesh(buildingGeometry, buildingMaterial, BUILDINGS.length);
  const windowGeometry = track(new THREE.PlaneGeometry(0.82, 1.05));
  const windowMaterial = track(
    new THREE.MeshBasicMaterial({ color: 0xffcf7d, transparent: true, opacity: 0.12, side: THREE.DoubleSide }),
  );
  const windowSpecs: { x: number; y: number; z: number; ry: number }[] = [];

  BUILDINGS.forEach((building, index) => {
    dummy.position.set(building.x, building.height / 2, building.z);
    dummy.scale.set(building.width, building.height, building.depth);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    buildingMesh.setMatrixAt(index, dummy.matrix);
    buildingMesh.setColorAt(index, new THREE.Color(building.color));

    const cols = Math.max(1, Math.floor(building.width / 2));
    const rows = Math.max(1, Math.floor(building.height / 1.9));
    const facadeZ = building.z > 0 ? building.z - building.depth / 2 - 0.02 : building.z + building.depth / 2 + 0.02;
    const facing = building.z > 0 ? Math.PI : 0;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const startX = building.x - ((cols - 1) * 1.7) / 2;
        windowSpecs.push({
          x: startX + col * 1.7,
          y: 1.5 + row * 1.55,
          z: facadeZ,
          ry: facing,
        });
      }
    }
  });
  buildingMesh.instanceMatrix.needsUpdate = true;
  if (buildingMesh.instanceColor) buildingMesh.instanceColor.needsUpdate = true;
  scene.add(buildingMesh);

  const windows = new THREE.InstancedMesh(windowGeometry, windowMaterial, windowSpecs.length);
  windowSpecs.forEach((spec, index) => {
    dummy.position.set(spec.x, spec.y, spec.z);
    dummy.rotation.set(0, spec.ry, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    windows.setMatrixAt(index, dummy.matrix);
  });
  windows.instanceMatrix.needsUpdate = true;
  scene.add(windows);

  const lampPostGeometry = track(new THREE.CylinderGeometry(0.08, 0.11, 4.2, 6));
  const lampPostMaterial = track(new THREE.MeshLambertMaterial({ color: 0x3d4148 }));
  const lampBulbGeometry = track(new THREE.SphereGeometry(0.22, 8, 6));
  const lampBulbMaterial = track(new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
  const lampPositions = [-30, -10, 10, 30];
  const posts = new THREE.InstancedMesh(lampPostGeometry, lampPostMaterial, lampPositions.length * 2);
  const bulbs = new THREE.InstancedMesh(lampBulbGeometry, lampBulbMaterial, lampPositions.length * 2);
  let lampIndex = 0;
  for (const side of [-1, 1]) {
    for (const x of lampPositions) {
      dummy.position.set(x, 2.1, side * 6.4);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      posts.setMatrixAt(lampIndex, dummy.matrix);
      dummy.position.set(x, 4.3, side * 6.4);
      dummy.updateMatrix();
      bulbs.setMatrixAt(lampIndex, dummy.matrix);
      lampIndex += 1;
    }
  }
  scene.add(posts, bulbs);

  const trunkGeometry = track(new THREE.CylinderGeometry(0.16, 0.24, 2.1, 6));
  const trunkMaterial = track(new THREE.MeshLambertMaterial({ color: 0x54433a }));
  const canopyGeometry = track(new THREE.IcosahedronGeometry(1.15, 0));
  const canopyMaterial = track(new THREE.MeshLambertMaterial({ color: 0x5d7a52 }));
  const treePositions = [-36, -21, -9, 3, 13, 24, 35];
  const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, treePositions.length * 2);
  const canopies = new THREE.InstancedMesh(canopyGeometry, canopyMaterial, treePositions.length * 2);
  let treeIndex = 0;
  for (const side of [-1, 1]) {
    for (const x of treePositions) {
      dummy.position.set(x + (side === 1 ? 1.5 : 0), 1.05, side * 7.4);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(treeIndex, dummy.matrix);
      dummy.position.set(x + (side === 1 ? 1.5 : 0), 2.4, side * 7.4);
      dummy.updateMatrix();
      canopies.setMatrixAt(treeIndex, dummy.matrix);
      treeIndex += 1;
    }
  }
  scene.add(trunks, canopies);

  const rainCount = 700;
  const rainPositions = new Float32Array(rainCount * 3);
  const rainSpeeds = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i += 1) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 70;
    rainPositions[i * 3 + 1] = Math.random() * 24;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 36;
    rainSpeeds[i] = 14 + Math.random() * 10;
  }
  const rainGeometry = track(new THREE.BufferGeometry());
  rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMaterial = track(
    new THREE.PointsMaterial({ color: 0xaec6e4, size: 0.14, transparent: true, opacity: 0.65 }),
  );
  const rain = new THREE.Points(rainGeometry, rainMaterial);
  rain.visible = false;
  scene.add(rain);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  const onClick = (event: MouseEvent): void => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObject(buildingMesh, false);
    const first = hits[0];
    if (!first || first.instanceId === undefined) return;
    const building = BUILDINGS[first.instanceId];
    if (building) onBuildingClick(building.name, building.flavor);
  };
  canvas.addEventListener('click', onClick);

  const onResize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  };
  window.addEventListener('resize', onResize);

  let weather: Weather = 'sunny';
  let nightValue = 0;
  let nightTarget = 0;
  let moodValue = 70;
  const dayDir = new THREE.Color(0xffe0b0);
  const nightDir = new THREE.Color(0x7f9cd6);
  const happyDir = new THREE.Color(0xffd3a0);
  const sadDir = new THREE.Color(0xa9b6c9);
  const dayAmbient = new THREE.Color(0xfff6e8);
  const nightAmbient = new THREE.Color(0x6f86b8);
  const tmpColor = new THREE.Color();
  let raf = 0;
  let last = performance.now();

  const applyWeather = (): void => {
    rain.visible = weather === 'rain';
  };

  const animate = (now: number): void => {
    raf = requestAnimationFrame(animate);
    const delta = Math.min(0.05, (now - last) / 1000);
    last = now;

    nightValue += (nightTarget - nightValue) * Math.min(1, delta * 2.2);
    if (weather === 'rain') {
      const positions = rainGeometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < rainCount; i += 1) {
        const y = positions.getY(i) - rainSpeeds[i] * delta;
        positions.setY(i, y < 0.2 ? 24 : y);
      }
      positions.needsUpdate = true;
    }

    const weatherDim = weather === 'sunny' ? 1 : weather === 'cloudy' ? 0.82 : 0.62;
    ambient.intensity = (1.2 * (1 - nightValue) + 0.34 * nightValue) * (weather === 'sunny' ? 1 : 0.95);
    hemi.intensity = (0.65 * (1 - nightValue) + 0.22 * nightValue) * weatherDim;
    dir.intensity = (2.1 * (1 - nightValue) + 0.3 * nightValue) * weatherDim;

    ambient.color.copy(dayAmbient).lerp(nightAmbient, nightValue);
    dir.color.copy(dayDir).lerp(nightDir, nightValue);
    tmpColor.copy(happyDir).lerp(sadDir, Math.max(0, Math.min(1, (55 - moodValue) / 55)));
    dir.color.lerp(tmpColor, 0.35);

    skyColor.copy(daySky).lerp(nightSky, nightValue);
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(skyColor);
      scene.fog.near = weather === 'rain' ? 28 + nightValue * 6 : 45;
      scene.fog.far = weather === 'rain' ? 78 : 110;
    }
    windowMaterial.opacity = 0.12 + nightValue * 0.78;

    camera.position.x = 17 + Math.sin(now * 0.00008) * 0.7;
    camera.lookAt(0, 2, 0);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(animate);

  return {
    setWeather(next: Weather): void {
      weather = next;
      applyWeather();
    },
    setNight(night: boolean): void {
      nightTarget = night ? 1 : 0;
    },
    setMood(mood: number): void {
      moodValue = Math.max(0, Math.min(100, mood));
    },
    dispose(): void {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('click', onClick);
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      renderer.dispose();
    },
  };
}
