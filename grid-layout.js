// グリッドレイアウトでノード位置を計算
function generateGridLayout() {
    nodePositions = {};
    
    // グリッドパラメータ取得
    const gridSize = parseInt(document.getElementById('grid-size').value);
    const rows = parseInt(document.getElementById('grid-rows').value);
    const cols = parseInt(document.getElementById('grid-cols').value);
    
    // SVGサイズを調整
    const width = cols * gridSize;
    const height = rows * gridSize;
    
    // グラフ構造を解析し、ノードのレベル（階層）を決定
    const nodeLevels = {};
    const visited = {};
    
    // 電源と入力端子を検出（通常、電源やVは入力端子と見なします）
    const startNodes = [];
    components.forEach(comp => {
      if (comp.type === 'V') {
        // 電源のノード1を入力端子とする
        if (!startNodes.includes(comp.node1)) {
          startNodes.push(comp.node1);
        }
      }
    });
    
    // スタートノードがない場合、最も接続数の多いノードを選択
    if (startNodes.length === 0) {
      let maxConnections = 0;
      let mostConnectedNode = null;
      
      Object.keys(nodes).forEach(nodeId => {
        if (nodeId !== '0' && nodes[nodeId].connections.length > maxConnections) {
          maxConnections = nodes[nodeId].connections.length;
          mostConnectedNode = nodeId;
        }
      });
      
      if (mostConnectedNode) {
        startNodes.push(mostConnectedNode);
      }
    }
    
    // BFSでノードのレベルを決定
    function assignLevels(startNodeId, level = 0) {
      if (visited[startNodeId]) return;
      visited[startNodeId] = true;
      
      // このノードのレベルを設定
      nodeLevels[startNodeId] = level;
      
      // このノードに接続されているコンポーネントを通じて隣接ノードを見つける
      const connectedComponents = nodes[startNodeId].connections;
      
      connectedComponents.forEach(compId => {
        const comp = components.find(c => c.id === compId);
        if (!comp) return;
        
        let nextNodeId;
        if (comp.node1 === startNodeId) {
          nextNodeId = comp.node2;
        } else if (comp.node2 === startNodeId) {
          nextNodeId = comp.node1;
        } else if (comp.node3 === startNodeId) {
          nextNodeId = comp.node1; // トランジスタのベースに戻る
        } else {
          return; // 接続関係が不明
        }
        
        // 次のノードのレベルを割り当て
        assignLevels(nextNodeId, level + 1);
        
        // トランジスタの場合、第3ノード（エミッタ）も処理
        if (comp.type === 'Q' && comp.node3 && !visited[comp.node3]) {
          assignLevels(comp.node3, level + 1);
        }
      });
    }
    
    // スタートノードからレベル割り当て開始
    startNodes.forEach(nodeId => {
      assignLevels(nodeId);
    });
    
    // まだ訪問していないノードがあれば、別のスタートポイントとして処理
    Object.keys(nodes).forEach(nodeId => {
      if (!visited[nodeId] && nodeId !== '0') {
        assignLevels(nodeId);
      }
    });
    
    // GNDノードは常に最下段に配置
    nodeLevels['0'] = rows - 1;
    
    // レベルごとのノード数をカウント
    const nodesPerLevel = {};
    Object.keys(nodeLevels).forEach(nodeId => {
      const level = nodeLevels[nodeId];
      if (!nodesPerLevel[level]) nodesPerLevel[level] = 0;
      nodesPerLevel[level]++;
    });
    
    // 各ノードの位置を計算
    const levelPositions = {};
    Object.keys(nodeLevels).forEach(nodeId => {
      const level = nodeLevels[nodeId];
      if (!levelPositions[level]) levelPositions[level] = 0;
      
      const nodesInThisLevel = nodesPerLevel[level];
      const spacing = width / (nodesInThisLevel + 1);
      
      nodePositions[nodeId] = {
        x: spacing * (levelPositions[level] + 1),
        y: gridSize * (level + 0.5)
      };
      
      levelPositions[level]++;
    });
    
    // 特殊なノード（GND）の配置調整
    if (nodePositions['0']) {
      // GNDは通常下部中央に配置
      nodePositions['0'].x = width / 2;
      nodePositions['0'].y = height - gridSize / 2;
    }
    
    // 回路を描画
    drawCircuit();
  }