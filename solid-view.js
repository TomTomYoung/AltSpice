(function (S, T) {
  'use strict';
  const V = T.Vector3;
  S.view = function (host, choose, frameBounds) {
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(),
      group = new T.Group(),
      target = new V(),
      canvas = document.createElement('canvas');
    host.append(canvas);
    let gl, ctx;
    const context = canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (context) {
      gl = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
      gl.setPixelRatio(Math.min(2, devicePixelRatio));
    } else ctx = canvas.getContext('2d');
    const sun = new T.DirectionalLight(0xfff7ec, 2.35);
    sun.position.set(60, 110, 75);
    const rim = new T.DirectionalLight(0xbdeeff, 1.4);
    rim.position.set(-60, 20, -90);
    scene.add(group, sun, rim, new T.HemisphereLight(0xf3faff, 0x8997aa, 1.9));
    let yaw = 0.7,
      pitch = 0.53,
      size = 80,
      zoom = 1,
      w = 0,
      h = 0,
      down,
      grid,
      lastMechanism;
    function draw() {
      if (!host.clientWidth || !host.clientHeight) return;
      if (w !== host.clientWidth || h !== host.clientHeight) {
        w = host.clientWidth;
        h = host.clientHeight;
        if (gl) gl.setSize(w, h, false);
        else {
          canvas.width = w;
          canvas.height = h;
        }
      }
      const s = ((size / Math.min(w, h)) * 0.5) / zoom;
      Object.assign(camera, {
        left: -w * s,
        right: w * s,
        top: h * s,
        bottom: -h * s,
        near: 0.001,
        far: size * 14,
      });
      camera.position
        .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
        .multiplyScalar(size * 5)
        .add(target);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      S.projectLinkage?.(camera, host);
      if (gl) gl.render(scene, camera);
      else {
        // Offline fallback for machines without WebGL2.
        const faces = [];
        group.updateMatrixWorld(true);
        for (const mesh of group.children)
          if (mesh.isMesh && mesh.visible)
            S.each(mesh.geometry, (...v) => {
              const [a, b, c] = v.map((p) => p.applyMatrix4(mesh.matrixWorld));
              const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
              if (n.dot(camera.position.clone().sub(target)) < 0) return;
              v.forEach((p) => p.project(camera));
              faces.push({
                v,
                z: a.z + b.z + c.z,
                color: mesh.material.color
                  .clone()
                  .multiplyScalar(0.48 + 0.65 * Math.max(0, n.dot(sun.position.clone().normalize())))
                  .getStyle(),
                opacity: mesh.material.opacity,
              });
            });
        ctx.clearRect(0, 0, w, h);
        for (const { v, color, opacity } of faces.sort((a, b) => b.z - a.z)) {
          ctx.beginPath();
          for (const p of v) ctx.lineTo(((p.x + 1) * w) / 2, ((1 - p.y) * h) / 2);
          ctx.closePath();
          ctx.fillStyle = ctx.strokeStyle = color;
          ctx.globalAlpha = opacity;
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    function dispose(m) {
      m.geometry.dispose();
      m.material.dispose();
    }
    function update(rows, selected, fit = false) {
      group.traverse((m) => {
        if (m.geometry) dispose(m);
      });
      group.clear();
      if (grid) {
        scene.remove(grid);
        dispose(grid);
      }
      const box = new T.Box3();
      for (const row of rows) {
        if (row.hidden) continue;
        const { p, g } = row,
          active = p.id === selected;
        const mesh = new T.Mesh(
          g,
          S.material
            ? S.material(p, active)
            : new T.MeshStandardMaterial({
                color: active ? 0x269b96 : 0x92a9bf,
                roughness: 0.4,
                metalness: 0.18,
                side: T.DoubleSide,
              }),
        );
        mesh.userData.id = p.id;
        if (rows.motion) mesh.userData.rest = row.matrix.clone().invert();
        mesh.add(
          new T.LineSegments(
            new T.EdgesGeometry(g, 24),
            new T.LineBasicMaterial({
              color: active ? 0x06495b : 0x465772,
              transparent: true,
              opacity: (active ? 0.64 : 0.28) * mesh.material.opacity,
            }),
          ),
        );
        group.add(mesh);
        box.expandByObject(mesh);
      }
      // Animated cutaways can supply one fixed frame for the entire stroke.
      if (frameBounds) box.copy(frameBounds);
      if (box.isEmpty()) box.setFromCenterAndSize(new V(), new V(40, 30, 40));
      size = Math.max(1, box.getSize(new V()).length() * 1.22);
      if (fit) zoom = 1;
      box.getCenter(target);
      if (rows.motion && rows.motion.kind !== lastMechanism) {
        yaw = rows.motion.kind === 'umbrella' ? 0.47 : 0.1;
        pitch = rows.motion.kind === 'umbrella' ? 0.32 : 0.13;
        zoom = 1;
      }
      lastMechanism = rows.motion?.kind;
      if (rows.motion && rows.every((r) => r.p.link)) {
        const [x, y, diameter] = rows.motion.frame;
        target.set(x, y, 0);
        size = diameter * 1.06;
      }
      S.decorateLinkage?.(rows, group);
      const step = 10 ** Math.floor(Math.log10(size / 6));
      grid = new T.GridHelper(step * 40, 40, 0x8eabb9, 0xc2d3dc);
      grid.userData.width = step * 40;
      grid.position.copy(target);
      grid.position.y = box.min.y - 0.1;
      grid.material.transparent = true;
      grid.material.opacity = rows.motion ? 0.28 : 0.53;
      scene.add(grid);
      draw();
    }
    function trial(bounds) {
      size = Math.max(1, bounds.getSize(new V()).length() * 1.25);
      bounds.getCenter(target);
      grid.position.set(target.x, -0.05, target.z);
      grid.scale.setScalar(Math.max(1, (4 * size) / grid.userData.width));
      draw();
    }
    function orient(y, p) {
      yaw = y;
      pitch = p;
      draw();
    }
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      down = [e.clientX, e.clientY, yaw, pitch];
    };
    canvas.onpointermove = (e) => {
      if (!down) return;
      orient(
        down[2] - (e.clientX - down[0]) * 0.012,
        Math.max(-1.57079, Math.min(1.57079, down[3] + (e.clientY - down[1]) * 0.012)),
      );
    };
    canvas.onpointerup = (e) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 4) {
        const r = new T.Raycaster();
        r.setFromCamera({ x: (e.offsetX / w) * 2 - 1, y: 1 - (e.offsetY / h) * 2 }, camera);
        const hit = r.intersectObjects(group.children, false).find((k) => k.object.userData.id);
        if (hit) choose(hit.object.userData.id);
      }
      down = null;
    };
    canvas.onpointercancel = () => (down = null);
    canvas.onwheel = (e) => {
      e.preventDefault();
      scale(Math.exp(-e.deltaY * 0.001));
    };
    function scale(k) {
      zoom = Math.max(0.15, Math.min(16, zoom * k));
      draw();
    }
    new ResizeObserver(draw).observe(host);
    return {
      update,
      draw,
      orient,
      trial,
      scale,
      fit() {
        zoom = 1;
        draw();
      },
      group,
      scene,
    };
  };
})(AltSolid, THREE);
