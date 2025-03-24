// グローバル変数
let components = [];
let nodes = {};
let nodePositions = {};
let zoom = 1;
let pan = { x: 0, y: 0 };
let isDragging = false;
let dragStart = { x: 0, y: 0 };
let draggedNode = null;
let currentLayoutType = 'force';
let currentLibraryType = 'd3';
let svgElement;

// UI要素の参照を取得
document.addEventListener('DOMContentLoaded', function() {
  // 要素参照
  svgElement = document.getElementById('circuit-svg');
  const spiceCodeTextarea = document.getElementById('spice-code');
  const parseButton = document.getElementById('parse-button');
  const exportSvgButton = document.getElementById('export-svg-button');
  const exportPngButton = document.getElementById('export-png-button');
  const resetPositionsButton = document.getElementById('reset-positions-button');
  const zoomInButton = document.getElementById('zoom-in');
  const zoomOutButton = document.getElementById('zoom-out');
  const resetViewButton = document.getElementById('reset-view');
  const zoomLevelDisplay = document.getElementById('zoom-level');
  const errorDisplay = document.getElementById('error');
  const circuitPlaceholder = document.getElementById('circuit-placeholder');
  const resultsSection = document.getElementById('results');
  const componentCountElement = document.getElementById('component-count');
  const nodeCountElement = document.getElementById('node-count');
  const dragInstruction = document.getElementById('drag-instruction');
  
  // マニュアルレイアウトボタン
  const arrangeCircleButton = document.getElementById('arrange-circle');
  const arrangeHorizontalButton = document.getElementById('arrange-horizontal');
  const arrangeVerticalButton = document.getElementById('arrange-vertical');
  
  // レイアウト選択と関連パラメータ
  const layoutTypeSelect = document.getElementById('layout-type');
  const librarySelect = document.getElementById('library-select');
  const libraryTypeSelect = document.getElementById('library-type');
  const forceParamsDiv = document.getElementById('force-params');
  const gridParamsDiv = document.getElementById('grid-params');
  
  // 力指向レイアウトパラメータ
  const kSlider = document.getElementById('k-value');
  const kDisplay = document.getElementById('k-display');
  const repulsionSlider = document.getElementById('repulsion-value');
  const repulsionDisplay = document.getElementById('repulsion-display');
  const iterationsSlider = document.getElementById('iterations-value');
  const iterationsDisplay = document.getElementById('iterations-display');
  
  // グリッドレイアウトパラメータ
  const gridSizeSlider = document.getElementById('grid-size');
  const gridSizeDisplay = document.getElementById('grid-size-display');
  const gridRowsSlider = document.getElementById('grid-rows');
  const gridRowsDisplay = document.getElementById('grid-rows-display');
  const gridColsSlider = document.getElementById('grid-cols');
  const gridColsDisplay = document.getElementById('grid-cols-display');

  // レイアウトタイプの変更を監視
  layoutTypeSelect.addEventListener('change', function() {
    currentLayoutType = this.value;
    
    // パラメータの表示/非表示を切り替え
    forceParamsDiv.classList.remove('active');
    gridParamsDiv.classList.remove('active');
    librarySelect.classList.remove('active');
    
    // マニュアルレイアウトツールの表示/非表示
    const manualLayoutTools = document.getElementById('manual-layout-tools');
    manualLayoutTools.style.display = currentLayoutType === 'manual' ? 'block' : 'none';
    
    // ドラッグ指示の表示/非表示
    if (currentLayoutType === 'manual') {
      dragInstruction.style.display = components.length > 0 ? 'block' : 'none';
    } else {
      dragInstruction.style.display = 'none';
    }
    
    // 選択されたレイアウトのパラメータを表示
    if (currentLayoutType === 'force') {
      forceParamsDiv.classList.add('active');
    } else if (currentLayoutType === 'grid') {
      gridParamsDiv.classList.add('active');
    } else if (currentLayoutType === 'library') {
      librarySelect.classList.add('active');
    }
    
    // コンポーネントがあればレイアウトを再生成
    if (components.length > 0) {
      generateLayout();
    }
  });
  
  // ライブラリタイプの変更を監視
  libraryTypeSelect.addEventListener('change', function() {
    currentLibraryType = this.value;
    if (components.length > 0 && currentLayoutType === 'library') {
      generateLayout();
    }
  });
  
  // パラメータの変更を監視
  kSlider.addEventListener('input', function() {
    kDisplay.textContent = this.value;
    if (components.length > 0 && currentLayoutType === 'force') {
      generateLayout();
    }
  });
  
  repulsionSlider.addEventListener('input', function() {
    repulsionDisplay.textContent = this.value;
    if (components.length > 0 && currentLayoutType === 'force') {
      generateLayout();
    }
  });
  
  iterationsSlider.addEventListener('input', function() {
    iterationsDisplay.textContent = this.value;
    if (components.length > 0 && currentLayoutType === 'force') {
      generateLayout();
    }
  });
  
  gridSizeSlider.addEventListener('input', function() {
    gridSizeDisplay.textContent = `${this.value}px`;
    if (components.length > 0 && currentLayoutType === 'grid') {
      generateLayout();
    }
  });
  
  gridRowsSlider.addEventListener('input', function() {
    gridRowsDisplay.textContent = this.value;
    if (components.length > 0 && currentLayoutType === 'grid') {
      generateLayout();
    }
  });
  
  gridColsSlider.addEventListener('input', function() {
    gridColsDisplay.textContent = this.value;
    if (components.length > 0 && currentLayoutType === 'grid') {
      generateLayout();
    }
  });

  // イベントリスナー
  parseButton.addEventListener('click', parseSpiceCode);
  exportSvgButton.addEventListener('click', exportSVG);
  exportPngButton.addEventListener('click', exportPNG);
  resetPositionsButton.addEventListener('click', resetPositions);
  zoomInButton.addEventListener('click', () => updateZoom(Math.min(3, zoom + 0.1)));
  zoomOutButton.addEventListener('click', () => updateZoom(Math.max(0.5, zoom - 0.1)));
  resetViewButton.addEventListener('click', resetView);
  svgElement.addEventListener('wheel', handleWheel);
  svgElement.addEventListener('mousedown', handleSvgMouseDown);
  window.addEventListener('mousemove', handleMouseMove);
  window.addEventListener('mouseup', handleMouseUp);
  
  // マニュアルレイアウトのイベントリスナー
  if (arrangeCircleButton) {
    arrangeCircleButton.addEventListener('click', function() {
      if (currentLayoutType === 'manual' && components.length > 0) {
        arrangeNodesInCircle();
      }
    });
  }
  
  if (arrangeHorizontalButton) {
    arrangeHorizontalButton.addEventListener('click', function() {
      if (currentLayoutType === 'manual' && components.length > 0) {
        arrangeNodesHorizontally();
      }
    });
  }
  
  if (arrangeVerticalButton) {
    arrangeVerticalButton.addEventListener('click', function() {
      if (currentLayoutType === 'manual' && components.length > 0) {
        arrangeNodesVertically();
      }
    });
  }
});

// SPICE回路コードをパース
function parseSpiceCode() {
  const spiceCodeTextarea = document.getElementById('spice-code');
  const spiceCode = spiceCodeTextarea.value;
  const errorDisplay = document.getElementById('error');
  const circuitPlaceholder = document.getElementById('circuit-placeholder');
  const resultsSection = document.getElementById('results');
  const componentCountElement = document.getElementById('component-count');
  const nodeCountElement = document.getElementById('node-count');
  const dragInstruction = document.getElementById('drag-instruction');
  const exportSvgButton = document.getElementById('export-svg-button');
  const exportPngButton = document.getElementById('export-png-button');
  const resetPositionsButton = document.getElementById('reset-positions-button');
  
  errorDisplay.style.display = 'none';
  components = [];
  nodes = {};
  
  try {
    const lines = spiceCode.split('\n');
    
    for (let line of lines) {
      // コメントやドットコマンドをスキップ
      if (line.trim().startsWith('*') || line.trim().startsWith('.') || line.trim() === '') continue;
      
      // コンポーネント行をパース
      const parts = line.trim().split(/\s+/);
      if (parts.length < 3) continue;
      
      const componentName = parts[0];
      const type = componentName.charAt(0).toUpperCase();
      
      // 特殊なコンポーネントのノード処理
      if (type === 'Q' || type === 'M') {
        // トランジスタは3または4つのノードを持つ
        if (parts.length < 4) {
          throw new Error(`トランジスタ ${componentName} に十分なノードがありません`);
        }
        
        const collector = parts[1];
        const base = parts[2];
        const emitter = parts[3];
        const substrate = parts.length > 4 ? parts[4] : null;
        const model = parts.length > 5 ? parts[5] : '';
        
        // ノードを追跡
        [collector, base, emitter].forEach(node => {
          if (!nodes[node]) nodes[node] = { id: node, connections: [] };
          nodes[node].connections.push(componentName);
        });
        
        if (substrate && substrate !== '0') {
          if (!nodes[substrate]) nodes[substrate] = { id: substrate, connections: [] };
          nodes[substrate].connections.push(componentName);
        }
        
        // ベースノードを中心にコンポーネントを配置
        components.push({
          id: componentName,
          type,
          node1: base,      // ベースを主ノードとする
          node2: collector, // コレクタを第2ノードとする
          node3: emitter,   // エミッタを第3ノードとする
          node4: substrate, // 基板を第4ノードとする
          value: model
        });
      } else {
        // 標準的な2ノードコンポーネント
        const node1 = parts[1];
        const node2 = parts[2];
        let value = parts.length > 3 ? parts[3] : '';
        
        // ノードを追跡
        if (!nodes[node1]) nodes[node1] = { id: node1, connections: [] };
        if (!nodes[node2]) nodes[node2] = { id: node2, connections: [] };
        
        nodes[node1].connections.push(componentName);
        nodes[node2].connections.push(componentName);
        
        // コンポーネントオブジェクトを作成
        components.push({
          id: componentName,
          type,
          node1,
          node2,
          value
        });
      }
    }
    
    // ノード0（GND）が存在しなければ追加
    if (!nodes['0']) {
      nodes['0'] = { id: '0', connections: [] };
    }
    
    // レイアウトを生成
    generateLayout();
    
    // コンポーネント一覧表を更新
    updateComponentsTable();
    componentCountElement.textContent = components.length;
    nodeCountElement.textContent = Object.keys(nodes).length;
    
    // 表示を切り替え
    circuitPlaceholder.style.display = 'none';
    svgElement.style.display = 'block';
    if (currentLayoutType === 'manual') {
      dragInstruction.style.display = 'block';
    }
    resultsSection.style.display = 'block';
    exportSvgButton.disabled = false;
    exportPngButton.disabled = false;
    resetPositionsButton.disabled = false;
    
  } catch (err) {
    errorDisplay.textContent = 'SPICEコードの解析中にエラーが発生しました: ' + err.message;
    errorDisplay.style.display = 'block';
    console.error(err);
  }
}

// 選択されているレイアウトタイプに基づいてレイアウトを生成
function generateLayout() {
  switch (currentLayoutType) {
    case 'force':
      generateForceLayout();
      break;
    case 'grid':
      generateGridLayout();
      break;
    case 'manual':
      setupManualLayout();
      drawCircuit();
      break;
    case 'library':
      generateLibraryLayout(currentLibraryType);
      break;
  }
}

// ノードの初期位置を設定（マニュアルレイアウト用）
function initializePositions() {
  const width = parseInt(svgElement.getAttribute('width'));
  const height = parseInt(svgElement.getAttribute('height'));
  const centerX = width / 2;
  const centerY = height / 2;
  const nodeCount = Object.keys(nodes).length;
  const radius = Math.min(width, height) * 0.35;
  
  nodePositions = {};
  
  Object.keys(nodes).forEach((nodeId, index) => {
    // GNDノードは下部中央に配置
    if (nodeId === '0') {
      nodePositions[nodeId] = {
        x: centerX,
        y: height - 50
      };
    } else {
      // 残りのノードは円形に配置
      const angle = (2 * Math.PI * index) / (nodeCount - 1);
      nodePositions[nodeId] = {
        x: centerX + radius * Math.cos(angle),
        y: centerY + radius * Math.sin(angle)
      };
    }
  });
}

// ノードの位置をリセット
function resetPositions() {
  initializePositions();
  drawCircuit();
}

// コンポーネント一覧表を更新
function updateComponentsTable() {
  const componentsTableBody = document.getElementById('components-table-body');
  componentsTableBody.innerHTML = '';
  
  components.forEach(comp => {
    const row = document.createElement('tr');
    
    const nameCell = document.createElement('td');
    nameCell.textContent = comp.id;
    
    const typeCell = document.createElement('td');
    typeCell.textContent = comp.type;
    
    const connectionCell = document.createElement('td');
    if (comp.type === 'Q') {
      connectionCell.textContent = `B:${comp.node1}, C:${comp.node2}, E:${comp.node3}`;
    } else if (comp.type === 'M') {
      connectionCell.textContent = `G:${comp.node1}, D:${comp.node2}, S:${comp.node3}`;
    } else {
      connectionCell.textContent = `${comp.node1} → ${comp.node2}`;
    }
    
    const valueCell = document.createElement('td');
    valueCell.textContent = comp.value;
    
    row.appendChild(nameCell);
    row.appendChild(typeCell);
    row.appendChild(connectionCell);
    row.appendChild(valueCell);
    
    componentsTableBody.appendChild(row);
  });
}

// ズーム処理
function updateZoom(newZoom) {
  zoom = newZoom;
  document.getElementById('zoom-level').textContent = `ズーム: ${zoom.toFixed(1)}x`;
  drawCircuit();
}

// ビューをリセット
function resetView() {
  zoom = 1;
  pan = { x: 0, y: 0 };
  document.getElementById('zoom-level').textContent = `ズーム: ${zoom.toFixed(1)}x`;
  drawCircuit();
}

// ホイールイベント処理
function handleWheel(e) {
  e.preventDefault();
  const delta = e.deltaY;
  const newZoom = Math.max(0.5, Math.min(3, zoom - delta * 0.001));
  updateZoom(newZoom);
}

// SVG内のマウスダウン処理
function handleSvgMouseDown(e) {
  if (e.button !== 0) return; // 左クリックのみ処理
  
  // マニュアルレイアウトモードの場合のみノードドラッグを有効化
  if (currentLayoutType === 'manual') {
    // SVG内の座標に変換
    const rect = svgElement.getBoundingClientRect();
    const mouseX = (e.clientX - rect.left) / zoom - pan.x;
    const mouseY = (e.clientY - rect.top) / zoom - pan.y;
    
    // クリックしたのがノードか確認
    let clickedNode = null;
    Object.keys(nodePositions).forEach(nodeId => {
      const pos = nodePositions[nodeId];
      const dx = mouseX - pos.x;
      const dy = mouseY - pos.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      if (distance <= 10) { // ノードの半径の2倍程度の範囲内
        clickedNode = nodeId;
      }
    });
    
    if (clickedNode) {
      // ノードをドラッグ開始
      draggedNode = clickedNode;
      e.stopPropagation(); // SVGのドラッグを防止
      return;
    }
  }
  
  // SVG全体をパンする
  isDragging = true;
  dragStart = { x: e.clientX, y: e.clientY };
}

// マウス移動処理
function handleMouseMove(e) {
  if (draggedNode && currentLayoutType === 'manual') {
    // SVG内の座標に変換
    const rect = svgElement.getBoundingClientRect();
    const mouseX = (e.clientX - rect.left) / zoom - pan.x;
    const mouseY = (e.clientY - rect.top) / zoom - pan.y;
    
    // ノードの位置を更新
    nodePositions[draggedNode].x = mouseX;
    nodePositions[draggedNode].y = mouseY;
    
    // 回路図を再描画
    drawCircuit();
  } else if (isDragging) {
    // SVG全体をパン
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    pan = { x: pan.x + dx, y: pan.y + dy };
    dragStart = { x: e.clientX, y: e.clientY };
    drawCircuit();
  }
}

// マウスアップ処理
function handleMouseUp() {
  draggedNode = null;
  isDragging = false;
}

// SVGをエクスポート
function exportSVG() {
  if (svgElement) {
    const svgData = new XMLSerializer().serializeToString(svgElement);
    const blob = new Blob([svgData], {type: "image/svg+xml;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = "circuit.svg";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

// PNGにエクスポート
function exportPNG() {
  if (svgElement) {
    const svgData = new XMLSerializer().serializeToString(svgElement);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    
    const canvas = document.createElement("canvas");
    canvas.width = 600 * 2; // 高解像度
    canvas.height = 400 * 2;
    const ctx = canvas.getContext("2d");
    
    const img = new Image();
    img.onload = () => {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      
      const pngUrl = canvas.toDataURL("image/png");
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = "circuit.png";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    };
    
    img.src = url;
  }
}

// 回路図を描画する共通関数
function drawCircuit() {
  // SVG要素をクリア
  svgElement.innerHTML = '';
  
  // 変換グループを作成 (ズームとパン用)
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.setAttribute('transform', `translate(${pan.x},${pan.y}) scale(${zoom})`);
  svgElement.appendChild(group);
  
  // グリッドを追加（グリッドレイアウトの場合）
  if (currentLayoutType === 'grid') {
    const gridSize = parseInt(document.getElementById('grid-size').value);
    const rows = parseInt(document.getElementById('grid-rows').value);
    const cols = parseInt(document.getElementById('grid-cols').value);
    
    // グリッド線（薄い色で表示）
    for (let i = 0; i <= rows; i++) {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', 0);
      line.setAttribute('y1', i * gridSize);
      line.setAttribute('x2', cols * gridSize);
      line.setAttribute('y2', i * gridSize);
      line.setAttribute('stroke', '#e5e7eb');
      line.setAttribute('stroke-width', 1);
      group.appendChild(line);
    }
    
    for (let j = 0; j <= cols; j++) {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', j * gridSize);
      line.setAttribute('y1', 0);
      line.setAttribute('x2', j * gridSize);
      line.setAttribute('y2', rows * gridSize);
      line.setAttribute('stroke', '#e5e7eb');
      line.setAttribute('stroke-width', 1);
      group.appendChild(line);
    }
  }
  
  // ノード間の接続線とコンポーネントを描画
  components.forEach(comp => {
    const pos1 = nodePositions[comp.node1];
    const pos2 = nodePositions[comp.node2];
    
    if (!pos1 || !pos2) return;
    
    // コンポーネントの種類によって描画方法を変える
    switch(comp.type) {
      case 'R':
        drawResistor(group, pos1, pos2, comp.id, comp.value);
        break;
      case 'C':
        drawCapacitor(group, pos1, pos2, comp.id, comp.value);
        break;
      case 'L':
        drawInductor(group, pos1, pos2, comp.id, comp.value);
        break;
      case 'V': {
        // 電源の場合は中点に表示
        const midX = (pos1.x + pos2.x) / 2;
        const midY = (pos1.y + pos2.y) / 2;
        
        // 接続線
        drawLine(group, pos1.x, pos1.y, midX, midY - 15);
        drawLine(group, pos2.x, pos2.y, midX, midY + 15);
        
        // 電源シンボル
        drawVoltageSource(group, midX, midY, comp.id, comp.value);
        break;
      }
      case 'D':
        drawDiode(group, pos1, pos2, comp.id, comp.value);
        break;
      case 'Q': {
        // トランジスタの場合は3つのノードを処理
        const pos3 = nodePositions[comp.node3]; // エミッタノード
        if (!pos3) return;
        
        const centerX = (pos1.x + pos2.x + pos3.x) / 3;
        const centerY = (pos1.y + pos2.y + pos3.y) / 3;
        
        // ノードから中心点への線を描画
        drawLine(group, pos1.x, pos1.y, centerX, centerY); // ベース
        drawLine(group, pos2.x, pos2.y, centerX, centerY-15); // コレクタ
        drawLine(group, pos3.x, pos3.y, centerX, centerY+15); // エミッタ
        
        // トランジスタ本体
        drawNPNTransistor(group, centerX, centerY, comp.id, comp.value);
        break;
      }
      case 'M': {
        // MOSFETの場合
        const pos3 = nodePositions[comp.node3]; // ソースノード
        if (!pos3) return;
        
        const centerX = (pos1.x + pos2.x + pos3.x) / 3;
        const centerY = (pos1.y + pos2.y + pos3.y) / 3;
        
        // ノードから中心点への線を描画
        drawLine(group, pos1.x, pos1.y, centerX-20, centerY); // ゲート
        drawLine(group, pos2.x, pos2.y, centerX+15, centerY-15); // ドレイン
        drawLine(group, pos3.x, pos3.y, centerX+15, centerY+15); // ソース
        
        // MOSFET本体
        drawMOSFET(group, centerX, centerY, comp.id, comp.value);
        break;
      }
      default:
        // デフォルトは単純な線と名前
        drawLine(group, pos1.x, pos1.y, pos2.x, pos2.y);
        drawText(group, (pos1.x + pos2.x)/2, (pos1.y + pos2.y)/2 - 10, comp.id);
        break;
    }
  });
  
  // ノードを描画
  Object.entries(nodes).forEach(([nodeId, node]) => {
    const pos = nodePositions[nodeId];
    if (!pos) return;
    
    // ノードの円
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', pos.x);
    circle.setAttribute('cy', pos.y);
    circle.setAttribute('r', 5);
    circle.setAttribute('fill', nodeId === '0' ? 'black' : 'white');
    circle.setAttribute('stroke', 'black');
    circle.setAttribute('stroke-width', 1.5);
    if (currentLayoutType === 'manual') {
      circle.setAttribute('class', 'node-handle');
      circle.setAttribute('data-node-id', nodeId);
    }
    group.appendChild(circle);
    
    // ノードの名前
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', pos.x);
    text.setAttribute('y', pos.y - 10);
    text.setAttribute('font-size', 12);
    text.setAttribute('text-anchor', 'middle');
    text.textContent = nodeId;
    group.appendChild(text);
  });
}