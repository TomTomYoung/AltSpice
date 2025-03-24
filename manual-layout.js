// マニュアルレイアウトの初期位置設定
// initializePositionsはmain.jsに既に実装されているため、
// このファイルは他のレイアウトとの一貫性のために用意しています

// マニュアルレイアウトのリセット機能
// マニュアルレイアウトでノードの位置をリセット
function resetManualLayout() {
    initializePositions();
    drawCircuit();
  }
  
  // SVG内のノードをドラッグ可能にする機能の拡張
  function enableNodeDragging() {
    // SVG要素内のノードハンドルにドラッグイベントを追加
    const nodeHandles = document.querySelectorAll('.node-handle');
    
    nodeHandles.forEach(handle => {
      handle.addEventListener('mousedown', event => {
        event.stopPropagation();
        
        // ドラッグ開始
        const nodeId = handle.getAttribute('data-node-id');
        draggedNode = nodeId;
      });
    });
  }
  
  // マニュアルレイアウトの初期設定
  function setupManualLayout() {
    // 説明テキストの表示
    const dragInstruction = document.getElementById('drag-instruction');
    dragInstruction.style.display = 'block';
    
    // 既存のノード位置がない場合は初期配置
    if (!nodePositions || Object.keys(nodePositions).length === 0) {
      initializePositions();
    }
  }
  
  // マニュアルレイアウト用の円形初期配置
  // より均等に配置するバージョン
  function initializeManualPositionsCircular() {
    const width = parseInt(svgElement.getAttribute('width'));
    const height = parseInt(svgElement.getAttribute('height'));
    const centerX = width / 2;
    const centerY = height / 2;
    const nodeCount = Object.keys(nodes).length;
    
    // GNDノード以外のノード数
    const nonGndNodeCount = nodeCount - (nodes['0'] ? 1 : 0);
    
    // 最適な円の半径を計算（ノード数に応じて調整）
    const radius = Math.min(width, height) * 0.35;
    
    nodePositions = {};
    
    // 非GNDノードを円周上に配置
    let index = 0;
    Object.keys(nodes).forEach(nodeId => {
      if (nodeId === '0') {
        // GNDノードは下部中央に固定
        nodePositions[nodeId] = {
          x: centerX,
          y: height - 50
        };
      } else {
        // 残りのノードは均等に円形配置
        const angle = (2 * Math.PI * index) / nonGndNodeCount;
        nodePositions[nodeId] = {
          x: centerX + radius * Math.cos(angle),
          y: centerY + radius * Math.sin(angle)
        };
        index++;
      }
    });
  }
  
  // ノードの自動整列（マニュアルレイアウトの補助機能）
  function arrangeNodesInCircle() {
    initializeManualPositionsCircular();
    drawCircuit();
  }
  
  // ノードの自動整列（水平方向）
  function arrangeNodesHorizontally() {
    const width = parseInt(svgElement.getAttribute('width'));
    const height = parseInt(svgElement.getAttribute('height'));
    const nodeCount = Object.keys(nodes).length;
    const spacing = width / (nodeCount + 1);
    
    Object.keys(nodes).forEach((nodeId, index) => {
      if (nodeId === '0') {
        // GNDノードは下部中央に固定
        nodePositions[nodeId] = {
          x: width / 2,
          y: height - 50
        };
      } else {
        // 他のノードは水平に均等配置
        nodePositions[nodeId] = {
          x: spacing * (index + 1),
          y: height / 2
        };
      }
    });
    
    drawCircuit();
  }
  
  // ノードの自動整列（垂直方向）
  function arrangeNodesVertically() {
    const width = parseInt(svgElement.getAttribute('width'));
    const height = parseInt(svgElement.getAttribute('height'));
    const nodeCount = Object.keys(nodes).length;
    const spacing = height / (nodeCount + 1);
    
    Object.keys(nodes).forEach((nodeId, index) => {
      if (nodeId === '0') {
        // GNDノードは下部中央に固定
        nodePositions[nodeId] = {
          x: width / 2,
          y: height - 50
        };
      } else {
        // 他のノードは垂直に均等配置
        nodePositions[nodeId] = {
          x: width / 2,
          y: spacing * (index + 1)
        };
      }
    });
    
    drawCircuit();
  }