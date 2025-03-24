// 外部ライブラリを使用したレイアウト生成
function generateLibraryLayout(libraryType) {
    switch (libraryType) {
      case 'd3':
        generateD3Layout();
        break;
      case 'dagre':
        generateDagreLayout();
        break;
      case 'elk':
        generateElkLayout();
        break;
    }
  }
  
  // D3.jsを使用したレイアウト
  function generateD3Layout() {
    // D3のデータ構造を準備
    const d3Nodes = Object.keys(nodes).map(nodeId => ({
      id: nodeId,
      connections: nodes[nodeId].connections
    }));
    
    const d3Links = [];
    components.forEach(comp => {
      d3Links.push({
        source: comp.node1,
        target: comp.node2,
        component: comp
      });
      
      // トランジスタの第3ノードも追加
      if (comp.node3) {
        d3Links.push({
          source: comp.node1,
          target: comp.node3,
          component: comp
        });
      }
    });
    
    // D3のシミュレーションを設定
    const width = parseInt(svgElement.getAttribute('width'));
    const height = parseInt(svgElement.getAttribute('height'));
    
    // D3 forceシミュレーションを設定
    const simulation = d3.forceSimulation(d3Nodes)
      .force('link', d3.forceLink(d3Links).id(d => d.id).distance(100))
      .force('charge', d3.forceManyBody().strength(-500))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collide', d3.forceCollide().radius(30))
      .stop(); // 即座に停止（一度に全ステップを計算）
    
    // GNDノードを固定
    const gndNode = d3Nodes.find(node => node.id === '0');
    if (gndNode) {
      gndNode.fx = width / 2;
      gndNode.fy = height - 50;
    }
    
    // シミュレーションを一気に実行
    for (let i = 0; i < 100; ++i) {
      simulation.tick();
    }
    
    // 結果をnodePositionsに反映
    nodePositions = {};
    d3Nodes.forEach(node => {
      nodePositions[node.id] = {
        x: node.x,
        y: node.y
      };
    });
    
    // 回路を描画
    drawCircuit();
  }
  
  // dagre.jsを使用したレイアウト
  function generateDagreLayout() {
    // dagreのグラフを作成
    const g = new dagre.graphlib.Graph();
    
    // グラフの設定
    g.setGraph({
      rankdir: 'TB', // Top to Bottom
      nodesep: 50,
      ranksep: 50,
      marginx: 20,
      marginy: 20
    });
    
    // エッジのデフォルト設定
    g.setDefaultEdgeLabel(() => ({}));
    
    // ノードの追加
    Object.keys(nodes).forEach(nodeId => {
      g.setNode(nodeId, { width: 30, height: 30, label: nodeId });
    });
    
    // エッジの追加
    components.forEach(comp => {
      g.setEdge(comp.node1, comp.node2, { label: comp.id });
      
      // トランジスタの第3ノードも追加
      if (comp.node3) {
        g.setEdge(comp.node1, comp.node3, { label: comp.id + '_3' });
      }
    });
    
    // レイアウト計算
    dagre.layout(g);
    
    // 結果をnodePositionsに反映
    nodePositions = {};
    g.nodes().forEach(nodeId => {
      const node = g.node(nodeId);
      nodePositions[nodeId] = {
        x: node.x,
        y: node.y
      };
    });
    
    // GNDノードの位置調整（常に下部）
    if (nodePositions['0']) {
      const width = parseInt(svgElement.getAttribute('width'));
      const height = parseInt(svgElement.getAttribute('height'));
      nodePositions['0'].y = height - 50;
    }
    
    // 回路を描画
    drawCircuit();
  }
  
  // ELK.jsを使用したレイアウト
  function generateElkLayout() {
    // ELKのグラフデータを作成
    const elkGraph = {
      id: 'root',
      children: [],
      edges: []
    };
    
    // ノードの追加
    Object.keys(nodes).forEach(nodeId => {
      elkGraph.children.push({
        id: nodeId,
        width: 30,
        height: 30,
        labels: [{ text: nodeId }]
      });
    });
    
    // エッジの追加
    let edgeId = 0;
    components.forEach(comp => {
      elkGraph.edges.push({
        id: `e${edgeId++}`,
        sources: [comp.node1],
        targets: [comp.node2],
        labels: [{ text: comp.id }]
      });
      
      // トランジスタの第3ノードも追加
      if (comp.node3) {
        elkGraph.edges.push({
          id: `e${edgeId++}`,
          sources: [comp.node1],
          targets: [comp.node3],
          labels: [{ text: comp.id + '_3' }]
        });
      }
    });
    
    // レイアウトオプション
    const options = {
      'algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': '50',
      'elk.layered.spacing.nodeNodeBetweenLayers': '50'
    };
    
    // ELKでレイアウト計算（非同期）
    const elk = new ELK();
    elk.layout(elkGraph, { layoutOptions: options })
      .then(layoutedGraph => {
        // 結果をnodePositionsに反映
        nodePositions = {};
        layoutedGraph.children.forEach(node => {
          nodePositions[node.id] = {
            x: node.x + node.width / 2,
            y: node.y + node.height / 2
          };
        });
        
        // GNDノードの位置調整（常に下部）
        if (nodePositions['0']) {
          const width = parseInt(svgElement.getAttribute('width'));
          const height = parseInt(svgElement.getAttribute('height'));
          nodePositions['0'].x = width / 2;
          nodePositions['0'].y = height - 50;
        }
        
        // 回路を描画
        drawCircuit();
      })
      .catch(error => {
        console.error('ELKレイアウトエラー:', error);
        
        // エラー時は力指向レイアウトにフォールバック
        generateForceLayout();
      });
  }