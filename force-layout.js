// 力指向レイアウトアルゴリズムでノード位置を計算
function generateForceLayout() {
    nodePositions = {};
    const nodeCount = Object.keys(nodes).length;
    const width = parseInt(svgElement.getAttribute('width'));
    const height = parseInt(svgElement.getAttribute('height'));
    const centerX = width / 2;
    const centerY = height / 2;
    
    // パラメータ取得
    const k = parseInt(document.getElementById('k-value').value);
    const repulsion = parseInt(document.getElementById('repulsion-value').value);
    const iterations = parseInt(document.getElementById('iterations-value').value);
    
    // 初期位置の設定（ランダムではなく分散させる）
    Object.keys(nodes).forEach((nodeId, index) => {
      // GNDノード（通常は0）は下部中央に固定
      if (nodeId === '0') {
        nodePositions[nodeId] = {
          x: centerX,
          y: height - 50,
          fixed: true
        };
      } else {
        const angle = (2 * Math.PI * index) / (nodeCount - 1);
        const radius = Math.min(width, height) * 0.3;
        nodePositions[nodeId] = {
          x: centerX + radius * Math.cos(angle),
          y: centerY + radius * Math.sin(angle),
          fixed: false
        };
      }
    });
    
    // 力指向レイアウトのシミュレーション
    for (let iter = 0; iter < iterations; iter++) {
      // 各ノードに働く力を計算
      const forces = {};
      Object.keys(nodePositions).forEach(nodeId => {
        forces[nodeId] = { fx: 0, fy: 0 };
      });
      
      // ノード間の反発力
      Object.keys(nodePositions).forEach(nodeId1 => {
        Object.keys(nodePositions).forEach(nodeId2 => {
          if (nodeId1 !== nodeId2) {
            const pos1 = nodePositions[nodeId1];
            const pos2 = nodePositions[nodeId2];
            const dx = pos1.x - pos2.x;
            const dy = pos1.y - pos2.y;
            const distance = Math.sqrt(dx * dx + dy * dy) || 0.1;
            const force = repulsion / (distance * distance);
            const forceX = force * dx / distance;
            const forceY = force * dy / distance;
            
            forces[nodeId1].fx += forceX;
            forces[nodeId1].fy += forceY;
          }
        });
      });
      
      // コンポーネントによる引力（バネ）
      components.forEach(comp => {
        const pos1 = nodePositions[comp.node1];
        const pos2 = nodePositions[comp.node2];
        if (pos1 && pos2) {
          const dx = pos1.x - pos2.x;
          const dy = pos1.y - pos2.y;
          const distance = Math.sqrt(dx * dx + dy * dy) || 0.1;
          const force = k * Math.log(distance / 100 + 1);
          const forceX = force * dx / distance;
          const forceY = force * dy / distance;
          
          if (!pos1.fixed) {
            forces[comp.node1].fx -= forceX;
            forces[comp.node1].fy -= forceY;
          }
          
          if (!pos2.fixed) {
            forces[comp.node2].fx += forceX;
            forces[comp.node2].fy += forceY;
          }
          
          // トランジスタの第3、第4ノードがある場合
          if (comp.node3 && nodePositions[comp.node3]) {
            const pos3 = nodePositions[comp.node3];
            const dx13 = pos1.x - pos3.x;
            const dy13 = pos1.y - pos3.y;
            const distance13 = Math.sqrt(dx13 * dx13 + dy13 * dy13) || 0.1;
            const force13 = k * Math.log(distance13 / 100 + 1);
            const forceX13 = force13 * dx13 / distance13;
            const forceY13 = force13 * dy13 / distance13;
            
            if (!pos1.fixed) {
              forces[comp.node1].fx -= forceX13;
              forces[comp.node1].fy -= forceY13;
            }
            
            if (!pos3.fixed) {
              forces[comp.node3].fx += forceX13;
              forces[comp.node3].fy += forceY13;
            }
          }
        }
      });
      
      // 境界に対する制約
      const margin = 50;
      Object.keys(nodePositions).forEach(nodeId => {
        const pos = nodePositions[nodeId];
        if (pos.fixed) return;
        
        if (pos.x < margin) forces[nodeId].fx += (margin - pos.x) * 0.1;
        if (pos.x > width - margin) forces[nodeId].fx -= (pos.x - (width - margin)) * 0.1;
        if (pos.y < margin) forces[nodeId].fy += (margin - pos.y) * 0.1;
        if (pos.y > height - margin) forces[nodeId].fy -= (pos.y - (height - margin)) * 0.1;
      });
      
      // 位置の更新
      Object.keys(nodePositions).forEach(nodeId => {
        if (nodePositions[nodeId].fixed) return;
        
        const dampingFactor = 0.9;
        const force = forces[nodeId];
        nodePositions[nodeId].x += force.fx * dampingFactor / (iter + 1);
        nodePositions[nodeId].y += force.fy * dampingFactor / (iter + 1);
      });
    }
    
    // 回路を描画
    drawCircuit();
  }