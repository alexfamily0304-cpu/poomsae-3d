// 태권도장 배경: 나무 바닥, 벽, 태극기, 현판, 창문
import * as THREE from 'three';

export const WALL = '#efe4d0';
const HALF = 13, H = 5; // 방의 반 너비, 높이 (m)

const canvasTex = (w, h, draw) => {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};

function woodFloor() {
  const t = canvasTex(1024, 1024, (x, w, h) => {
    const rows = 8, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let px = (r % 2) * -180;
      while (px < w) {
        const len = 300 + ((r * 7 + px) % 5) * 60, shade = 150 + ((r * 13 + px * 3) % 30);
        x.fillStyle = `rgb(${shade + 40},${shade - 2},${shade - 52})`; x.fillRect(px, r * rh, len, rh);
        x.strokeStyle = 'rgba(70,40,20,.35)'; x.lineWidth = 3; x.strokeRect(px, r * rh, len, rh);
        px += len;
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9);
  return t;
}

function wallTex() { // 아래쪽은 나무 판자, 위쪽은 미색 벽
  return canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = WALL; x.fillRect(0, 0, w, h);
    const base = h * (1 - 1.2 / H);
    x.fillStyle = '#a8774a'; x.fillRect(0, base, w, h - base);
    x.fillStyle = '#7a5232'; x.fillRect(0, base - 6, w, 10);
    for (let i = 0; i < w; i += 64) { x.fillStyle = 'rgba(60,35,15,.25)'; x.fillRect(i, base, 3, h - base); }
  });
}

function taegukgi() {
  return canvasTex(600, 400, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#d8d2c4'; x.lineWidth = 4; x.strokeRect(2, 2, w - 4, h - 4);
    const cx = w / 2, cy = h / 2, R = h / 4, ang = Math.atan2(2, 3); // 태극 문양은 대각선 방향으로 기울어 있다
    x.save(); x.translate(cx, cy); x.rotate(ang);
    x.fillStyle = '#c60c30'; x.beginPath(); x.arc(0, 0, R, Math.PI, 0); x.fill();
    x.fillStyle = '#003478'; x.beginPath(); x.arc(0, 0, R, 0, Math.PI); x.fill();
    x.fillStyle = '#c60c30'; x.beginPath(); x.arc(-R / 2, 0, R / 2, 0, Math.PI); x.fill();
    x.fillStyle = '#003478'; x.beginPath(); x.arc(R / 2, 0, R / 2, Math.PI, 0); x.fill();
    x.restore();
    // 4괘: 건(왼쪽 위) · 곤(오른쪽 아래) · 감(오른쪽 위) · 이(왼쪽 아래). 1 = 이어진 막대, 0 = 끊어진 막대
    const bars = (gx, gy, rot, lines) => {
      x.save(); x.translate(gx, gy); x.rotate(rot); x.fillStyle = '#111';
      const bw = R * 1.0, bh = R / 6, gap = bh * 0.55;
      lines.forEach((l, i) => {
        const y = (i - 1) * (bh + gap) - bh / 2;
        if (l) x.fillRect(-bw / 2, y, bw, bh); else { x.fillRect(-bw / 2, y, bw * 0.46, bh); x.fillRect(bw * 0.04, y, bw * 0.46, bh); }
      });
      x.restore();
    };
    const d = R * 1.75, s = (a) => [cx + Math.cos(a) * d, cy + Math.sin(a) * d];
    const a1 = Math.PI + ang, a2 = -ang, a3 = ang, a4 = Math.PI - ang;
    bars(...s(a1), a1 + Math.PI / 2, [1, 1, 1]); bars(...s(a2), a2 + Math.PI / 2, [0, 1, 0]);
    bars(...s(a3), a3 + Math.PI / 2, [0, 0, 0]); bars(...s(a4), a4 + Math.PI / 2, [1, 0, 1]);
  });
}

function board(lines, { w = 1024, h = 256, bg = '#fbf7ee', fg = '#1b1a1d', edge = '#7a2e26', size = 150 } = {}) {
  return canvasTex(w, h, (x) => {
    x.fillStyle = edge; x.fillRect(0, 0, w, h);
    x.fillStyle = bg; x.fillRect(12, 12, w - 24, h - 24);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `800 ${size}px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",serif`;
    lines.forEach((l, i) => x.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.1));
  });
}

const plane = (w, h, mat) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);

export function createDojang(scene) {
  const room = new THREE.Group(); scene.add(room);

  const floor = plane(HALF * 2, HALF * 2, new THREE.MeshStandardMaterial({ map: woodFloor(), roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.012; floor.receiveShadow = true; room.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex(), roughness: 0.9 });
  wallMat.map.wrapS = THREE.RepeatWrapping; wallMat.map.repeat.set(6, 1);
  const deco = (tex, w, h) => plane(w, h, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  const windowMat = new THREE.MeshBasicMaterial({ color: '#cfe4f2' });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#7a5232', roughness: 0.8 });

  // 벽은 안쪽만 보이게: 카메라가 벽 밖으로 나가도 가리지 않는다
  for (const [rotY, side] of [[0, 'front'], [Math.PI, 'back'], [Math.PI / 2, 'left'], [-Math.PI / 2, 'right']]) {
    const wall = new THREE.Group(); wall.rotation.y = rotY;
    wall.position.set(Math.sin(rotY) * -HALF, 0, Math.cos(rotY) * -HALF);
    const w = plane(HALF * 2, H, wallMat); w.position.y = H / 2; wall.add(w);
    if (side === 'front') { // 선수 앞쪽 벽: 태극기와 태권도 현판
      const flag = deco(taegukgi(), 2.1, 1.4); flag.position.set(-2.4, 3.0, 0.02); wall.add(flag);
      const sign = deco(board(['태권도']), 3.2, 0.8); sign.position.set(1.6, 3.1, 0.02); wall.add(sign);
    } else if (side === 'back') { // 뒤쪽 벽: 태권도 정신과 거울
      const motto = deco(board(['예의 · 염치 · 인내 · 극기 · 백절불굴'], { w: 2048, h: 256, size: 130, edge: '#2f4f7a' }), 6.4, 0.8); motto.position.set(0, 3.6, 0.02); wall.add(motto);
      const mirror = plane(8, 1.9, new THREE.MeshBasicMaterial({ map: canvasTex(512, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#eef5f7'); g.addColorStop(0.5, '#d3e0e6'); g.addColorStop(1, '#e6eff2'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.55)'; for (const p of [90, 130, 330, 360]) { x.beginPath(); x.moveTo(p, 0); x.lineTo(p + 18, 0); x.lineTo(p - 22, h); x.lineTo(p - 40, h); x.fill(); } x.strokeStyle = '#8c8f91'; x.lineWidth = 6; x.strokeRect(0, 0, w, h); }) })); // 거울 mirror.position.set(0, 2.15, 0.02); wall.add(mirror);
    } else { // 옆벽: 창문
      for (const px of [-7, 0, 7]) {
        const fr = plane(2.6, 1.8, frameMat); fr.position.set(px, 2.8, 0.015); wall.add(fr);
        const gl = plane(2.4, 1.6, windowMat); gl.position.set(px, 2.8, 0.025); wall.add(gl);
        const bar = plane(0.06, 1.6, frameMat); bar.position.set(px, 2.8, 0.03); wall.add(bar);
      }
    }
    room.add(wall);
  }
  return { room, half: HALF };
}
