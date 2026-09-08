// 単純な線を引く
function drawLine(parent, x1, y1, x2, y2) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    line.setAttribute('stroke', 'black');
    line.setAttribute('stroke-width', 1.5);
    parent.appendChild(line);
    return line;
  }
  
  // テキストを描画
  function drawText(parent, x, y, text) {
    const textElement = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    textElement.setAttribute('x', x);
    textElement.setAttribute('y', y);
    textElement.setAttribute('font-size', 12);
    textElement.setAttribute('text-anchor', 'middle');
    textElement.textContent = text;
    parent.appendChild(textElement);
    return textElement;
  }
  
  // 電源のSVGコンポーネント
  function drawVoltageSource(parent, x, y, name, value, direction = { x: 0, y: 1 }) {
    const g = createSvgElement('g', { class: 'voltage-source', 'data-component': name });
    parent.appendChild(g);
    g.appendChild(createSvgElement('circle', {
      cx: x, cy: y, r: 15, stroke: 'black', 'stroke-width': 1.5, fill: 'white'
    }));
    drawVoltagePolarity(g, x, y, direction);
    drawComponentLabel(g, x + 20, y, name, value, null);
    return g;
  }

  // 抵抗のSVGコンポーネント
  function drawResistor(parent, pos1, pos2, name, value) {
    const x1 = pos1.x;
    const y1 = pos1.y;
    const x2 = pos2.x;
    const y2 = pos2.y;
    
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.sqrt(dx*dx + dy*dy);
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('transform', `translate(${x1},${y1}) rotate(${angle})`);
    parent.appendChild(g);
    
    // 抵抗の両端への接続線
    drawLine(g, 0, 0, length/2-20, 0);
    drawLine(g, length/2+20, 0, length, 0);
    
    // 抵抗本体
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', length/2-20);
    rect.setAttribute('y', -5);
    rect.setAttribute('width', 40);
    rect.setAttribute('height', 10);
    rect.setAttribute('fill', 'white');
    rect.setAttribute('stroke', 'black');
    rect.setAttribute('stroke-width', 1.5);
    g.appendChild(rect);
    
    // 名前と値
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    const verticalLabel = Math.abs(Math.sin(angle * Math.PI / 180)) > Math.SQRT1_2;
    text.setAttribute('x', length/2 + (verticalLabel ? 20 : 0));
    text.setAttribute('y', verticalLabel ? 4 : -10);
    text.setAttribute('font-size', 12);
    text.setAttribute('text-anchor', verticalLabel ? 'start' : 'middle');
    text.setAttribute('transform', `rotate(${-angle} ${length/2} 0)`);
    text.textContent = `${name}: ${value}`;
    g.appendChild(text);
    
    return g;
  }
  
  // コンデンサのSVGコンポーネント
  function drawCapacitor(parent, pos1, pos2, name, value) {
    const x1 = pos1.x;
    const y1 = pos1.y;
    const x2 = pos2.x;
    const y2 = pos2.y;
    
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.sqrt(dx*dx + dy*dy);
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('transform', `translate(${x1},${y1}) rotate(${angle})`);
    parent.appendChild(g);
    
    // コンデンサの両端への接続線
    drawLine(g, 0, 0, length/2-5, 0);
    drawLine(g, length/2+5, 0, length, 0);
    
    // コンデンサ本体（2枚の平行板）
    drawLine(g, length/2-5, -15, length/2-5, 15);
    drawLine(g, length/2+5, -15, length/2+5, 15);
    
    // 名前と値
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    const verticalLabel = Math.abs(Math.sin(angle * Math.PI / 180)) > Math.SQRT1_2;
    text.setAttribute('x', length/2 + (verticalLabel ? 20 : 0));
    text.setAttribute('y', verticalLabel ? 4 : -20);
    text.setAttribute('font-size', 12);
    text.setAttribute('text-anchor', verticalLabel ? 'start' : 'middle');
    text.setAttribute('transform', `rotate(${-angle} ${length/2} 0)`);
    text.textContent = `${name}: ${value}`;
    g.appendChild(text);
    
    return g;
  }
  
  // ダイオードのSVGコンポーネント
  function drawDiode(parent, pos1, pos2, name, value) {
    const x1 = pos1.x;
    const y1 = pos1.y;
    const x2 = pos2.x;
    const y2 = pos2.y;
    
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.sqrt(dx*dx + dy*dy);
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('transform', `translate(${x1},${y1}) rotate(${angle})`);
    parent.appendChild(g);
    
    // ダイオードの両端への接続線
    drawLine(g, 0, 0, length/2-5, 0);
    drawLine(g, length/2+5, 0, length, 0);
    
    // ダイオード本体（三角形とバー）
    const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    polygon.setAttribute('points', `${length/2-5},-10 ${length/2-5},10 ${length/2+5},0`);
    polygon.setAttribute('fill', 'white');
    polygon.setAttribute('stroke', 'black');
    polygon.setAttribute('stroke-width', 1.5);
    g.appendChild(polygon);
    
    drawLine(g, length/2+5, -10, length/2+5, 10);
    
    // 名前と値
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    const verticalLabel = Math.abs(Math.sin(angle * Math.PI / 180)) > Math.SQRT1_2;
    text.setAttribute('x', length/2 + (verticalLabel ? 20 : 0));
    text.setAttribute('y', verticalLabel ? 4 : -15);
    text.setAttribute('font-size', 12);
    text.setAttribute('text-anchor', verticalLabel ? 'start' : 'middle');
    text.setAttribute('transform', `rotate(${-angle} ${length/2} 0)`);
    text.textContent = `${name}: ${value}`;
    g.appendChild(text);
    
    return g;
  }
  
  // インダクタのSVGコンポーネント
  function drawInductor(parent, pos1, pos2, name, value) {
    const x1 = pos1.x;
    const y1 = pos1.y;
    const x2 = pos2.x;
    const y2 = pos2.y;
    
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.sqrt(dx*dx + dy*dy);
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('transform', `translate(${x1},${y1}) rotate(${angle})`);
    parent.appendChild(g);
    
    // インダクタの両端への接続線
    drawLine(g, 0, 0, length/2-20, 0);
    drawLine(g, length/2+20, 0, length, 0);
    
    // インダクタのコイル部分
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M' + (length/2-20) + ',0 C' + (length/2-20) + ',-10 ' + (length/2-10) + ',-10 ' + (length/2-10) + ',0 S' + (length/2) + ',-10 ' + (length/2) + ',0 S' + (length/2+10) + ',-10 ' + (length/2+10) + ',0 S' + (length/2+20) + ',-10 ' + (length/2+20) + ',0');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'black');
    path.setAttribute('stroke-width', 1.5);
    g.appendChild(path);
    
    // 名前と値
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    const verticalLabel = Math.abs(Math.sin(angle * Math.PI / 180)) > Math.SQRT1_2;
    text.setAttribute('x', length/2 + (verticalLabel ? 20 : 0));
    text.setAttribute('y', verticalLabel ? 4 : -15);
    text.setAttribute('font-size', 12);
    text.setAttribute('text-anchor', verticalLabel ? 'start' : 'middle');
    text.setAttribute('transform', `rotate(${-angle} ${length/2} 0)`);
    text.textContent = `${name}: ${value}`;
    g.appendChild(text);
    
    return g;
  }
  
  // NPNトランジスタのSVGコンポーネント
  function drawNPNTransistor(parent, x, y, name, value) {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('transform', `translate(${x},${y})`);
    parent.appendChild(g);
    
    // トランジスタの外枠（点線の円）
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', 0);
    circle.setAttribute('cy', 0);
    circle.setAttribute('r', 20);
    circle.setAttribute('fill', 'white');
    circle.setAttribute('stroke', 'black');
    circle.setAttribute('stroke-width', 0.5);
    circle.setAttribute('stroke-dasharray', '2,2');
    g.appendChild(circle);
    
    // トランジスタ本体の線
    drawLine(g, 0, -20, 0, 20);
    drawLine(g, 0, -10, 15, -20);
    drawLine(g, 0, 10, 15, 20);
    
    // 矢印（エミッタ表示）
    const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    arrow.setAttribute('points', '10,15 15,20 20,15');
    arrow.setAttribute('fill', 'black');
    g.appendChild(arrow);
    
    // 名前と値
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', 25);
    text.setAttribute('y', 0);
    text.setAttribute('font-size', 12);
    text.setAttribute('text-anchor', 'start');
    text.textContent = `${name}: ${value}`;
    g.appendChild(text);
    
    return g;
  }
  
  // MOSFETのSVGコンポーネント
  function drawMOSFET(parent, x, y, name, value) {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('transform', `translate(${x},${y})`);
    parent.appendChild(g);
    
    // MOSFETの外枠（点線の円）
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', 0);
    circle.setAttribute('cy', 0);
    circle.setAttribute('r', 20);
    circle.setAttribute('fill', 'white');
    circle.setAttribute('stroke', 'black');
    circle.setAttribute('stroke-width', 0.5);
    circle.setAttribute('stroke-dasharray', '2,2');
    g.appendChild(circle);
    
    // MOSFET本体の線
    drawLine(g, -20, 0, -5, 0);
    drawLine(g, -5, -15, -5, 15);
    
    // ゲート線（点線）
    const gateLine = drawLine(g, -5, 0, 5, 0);
    gateLine.setAttribute('stroke-dasharray', '3,2');
    
    drawLine(g, 5, -15, 5, 15);
    drawLine(g, 5, 0, 20, 0);
    drawLine(g, 5, -15, 20, -15);
    drawLine(g, 5, 15, 20, 15);
    
    // 名前と値
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', 25);
    text.setAttribute('y', 0);
    text.setAttribute('font-size', 12);
    text.setAttribute('text-anchor', 'start');
    text.textContent = `${name}: ${value}`;
    g.appendChild(text);
    
    return g;
  }
