(function (root, factory) {
  const api = factory();

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  root.SpiceParser = api;
  root.parseSpiceNetlist = api.parseSpiceNetlist;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  class SpiceParseError extends Error {
    constructor(message, lineNumber, rawLine) {
      super(lineNumber ? `line ${lineNumber}: ${message}` : message);
      this.name = 'SpiceParseError';
      this.lineNumber = lineNumber || null;
      this.rawLine = rawLine || '';
    }
  }

  function normalizeLogicalLines(text) {
    const physicalLines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    const logicalLines = [];

    let ended = false;
    physicalLines.forEach((rawLine, index) => {
      if (ended) return;
      const trimmed = rawLine.replace(/;.*$/, '').trim();
      if (!trimmed || trimmed.startsWith('*')) return;

      if (trimmed.startsWith('+')) {
        if (logicalLines.length === 0) {
          throw new SpiceParseError('継続行の前に元の行がありません。', index + 1, rawLine);
        }
        logicalLines[logicalLines.length - 1].text += ` ${trimmed.slice(1).trim()}`;
        logicalLines[logicalLines.length - 1].physicalLines.push(index + 1);
        return;
      }

      if (/^\.end(?:\s|$)/i.test(trimmed)) ended = true;
      logicalLines.push({
        text: trimmed,
        lineNumber: index + 1,
        physicalLines: [index + 1]
      });
    });

    return logicalLines;
  }

  function tokenize(line) {
    return line.trim().split(/\s+/);
  }

  function canonicalModelKey(name) {
    return String(name || '').toLowerCase();
  }

  function canonicalSubcircuitKey(name) {
    return String(name || '').toLowerCase();
  }

  function parseDirective(logicalLine) {
    const tokens = tokenize(logicalLine.text);
    const command = tokens[0].slice(1).toUpperCase();
    const directive = {
      command,
      tokens: tokens.slice(1),
      raw: logicalLine.text,
      lineNumber: logicalLine.lineNumber
    };

    if (command === 'MODEL' && tokens.length >= 3) {
      directive.name = tokens[1];
      directive.modelType = tokens[2].replace(/\(.*/, '').toUpperCase();
    }

    if (command === 'PARAM') {
      directive.expression = tokens.slice(1).join(' ');
    }

    return directive;
  }

  function requireTokens(tokens, minimum, logicalLine, description) {
    if (tokens.length < minimum) {
      throw new SpiceParseError(
        `${tokens[0]}（${description}）には名前の後に少なくとも ${minimum - 1} 項目必要です。`,
        logicalLine.lineNumber,
        logicalLine.text
      );
    }
  }

  function modelSubtype(models, modelName) {
    const model = models[canonicalModelKey(modelName)];
    return model ? model.modelType : null;
  }

  function baseComponent(tokens, logicalLine) {
    return {
      id: tokens[0],
      type: tokens[0].charAt(0).toUpperCase(),
      raw: logicalLine.text,
      lineNumber: logicalLine.lineNumber,
      pins: {},
      parameters: []
    };
  }

  function isAdvancedVoltageControlledSourceToken(token) {
    const upper = String(token || '').toUpperCase();
    return upper === 'VALUE' || upper.startsWith('VALUE=') || upper === 'VOL' || upper.startsWith('VOL=') ||
      upper === 'CUR' || upper.startsWith('CUR=') || upper === 'POLY' || upper.startsWith('POLY(') ||
      upper === 'LAPLACE' || upper.startsWith('LAPLACE=') || upper.startsWith('TABLE');
  }

  function parseVoltageControlledSource(component, tokens, logicalLine, warnings) {
    requireTokens(tokens, 4, logicalLine, component.type);
    component.node1 = tokens[1];
    component.node2 = tokens[2];

    if (isAdvancedVoltageControlledSourceToken(tokens[3])) {
      component.kind = component.type === 'E' ? 'vcvs-behavioral' : 'vccs-behavioral';
      component.pins = { P: tokens[1], N: tokens[2] };
      component.value = tokens.slice(3).join(' ');
      component.sourceExpression = component.value;
      component.supported = false;
      warnings.push({
        lineNumber: logicalLine.lineNumber,
        code: 'DEPENDENT_SOURCE_ADVANCED_UNSUPPORTED',
        message: `${component.id} は未対応の制御式を含むため、出力端子だけを描画します。`
      });
      return;
    }

    requireTokens(tokens, 6, logicalLine, component.type);
    component.kind = component.type === 'E' ? 'vcvs' : 'vccs';
    component.pins = {
      P: tokens[1],
      N: tokens[2],
      CP: tokens[3],
      CN: tokens[4]
    };
    component.node3 = tokens[3];
    component.node4 = tokens[4];
    component.gain = tokens[5];
    component.value = tokens.slice(5).join(' ');
    component.parameters = tokens.slice(6);
    component.control = {
      type: 'voltage',
      positiveNode: tokens[3],
      negativeNode: tokens[4]
    };
    component.supported = true;
  }

  function parseCurrentControlledSource(component, tokens, logicalLine) {
    requireTokens(tokens, 5, logicalLine, component.type);
    component.kind = component.type === 'F' ? 'cccs' : 'ccvs';
    component.pins = { P: tokens[1], N: tokens[2] };
    component.node1 = tokens[1];
    component.node2 = tokens[2];
    component.controlSource = tokens[3];
    component.gain = tokens[4];
    component.value = tokens.slice(4).join(' ');
    component.parameters = tokens.slice(5);
    component.control = {
      type: 'current',
      source: tokens[3]
    };
    component.supported = true;
  }

  function isParameterAssignmentStart(token) {
    return /^params:$/i.test(token) || /^[A-Za-z_][A-Za-z0-9!#$%\[\]_]*=/.test(String(token || ''));
  }

  function parseSubcircuitInstance(component, tokens, logicalLine, warnings, context) {
    requireTokens(tokens, 3, logicalLine, 'subcircuit instance');

    let firstParameterIndex = -1;
    for (let index = 2; index < tokens.length; index++) {
      if (isParameterAssignmentStart(tokens[index])) {
        firstParameterIndex = index;
        break;
      }
    }

    const subcircuitIndex = firstParameterIndex >= 0 ? firstParameterIndex - 1 : tokens.length - 1;
    if (subcircuitIndex < 2) {
      throw new SpiceParseError('サブ回路には接続先と定義名が必要です。', logicalLine.lineNumber, logicalLine.text);
    }

    const actualNodes = tokens.slice(1, subcircuitIndex);
    const subcircuitName = tokens[subcircuitIndex];
    const definition = context && context.subcircuits
      ? context.subcircuits[canonicalSubcircuitKey(subcircuitName)]
      : null;

    component.kind = 'subcircuit-instance';
    component.subcircuit = subcircuitName;
    component.value = subcircuitName;
    component.parameters = tokens.slice(subcircuitIndex + 1);
    component.pins = {};

    const matched = definition && definition.ports.length === actualNodes.length;
    actualNodes.forEach((nodeId, index) => {
      const pinName = matched
        ? definition.ports[index]
        : String(index + 1);
      component.pins[pinName] = nodeId;
    });

    component.portOrder = matched
      ? definition.ports.slice()
      : Object.keys(component.pins);
    component.node1 = actualNodes[0] || null;
    component.node2 = actualNodes[1] || null;
    component.node3 = actualNodes[2] || null;
    component.node4 = actualNodes[3] || null;
    component.resolved = Boolean(matched);

    if (!definition) {
      warnings.push({
        lineNumber: logicalLine.lineNumber,
        code: 'SUBCKT_UNRESOLVED',
        message: `${component.id} が参照する ${subcircuitName} の定義が見つかりません。`
      });
    } else if (definition.ports.length !== actualNodes.length) {
      warnings.push({
        lineNumber: logicalLine.lineNumber,
        code: 'SUBCKT_PORT_COUNT_MISMATCH',
        message: `${component.id} の接続数は ${actualNodes.length}、${subcircuitName} の端子数は ${definition.ports.length} です。展開を保留しました。`
      });
    }
  }

  function parseComponent(logicalLine, models, warnings, context) {
    const tokens = tokenize(logicalLine.text);
    const component = baseComponent(tokens, logicalLine);

    switch (component.type) {
      case 'R':
      case 'C':
      case 'L': {
        requireTokens(tokens, 4, logicalLine, component.type);
        component.kind = component.type === 'R' ? 'resistor' : component.type === 'C' ? 'capacitor' : 'inductor';
        component.pins = { 1: tokens[1], 2: tokens[2] };
        component.node1 = tokens[1];
        component.node2 = tokens[2];
        component.value = tokens.slice(3).join(' ');
        break;
      }

      case 'V':
      case 'I': {
        requireTokens(tokens, 4, logicalLine, component.type);
        component.kind = component.type === 'V' ? 'voltage-source' : 'current-source';
        component.pins = { '+': tokens[1], '-': tokens[2] };
        component.node1 = tokens[1];
        component.node2 = tokens[2];
        component.sourceExpression = tokens.slice(3).join(' ');
        component.value = component.sourceExpression;
        break;
      }

      case 'E':
      case 'G': {
        parseVoltageControlledSource(component, tokens, logicalLine, warnings);
        break;
      }

      case 'F':
      case 'H': {
        parseCurrentControlledSource(component, tokens, logicalLine);
        break;
      }

      case 'D': {
        requireTokens(tokens, 4, logicalLine, 'diode');
        component.kind = 'diode';
        component.pins = { A: tokens[1], K: tokens[2] };
        component.node1 = tokens[1];
        component.node2 = tokens[2];
        component.model = tokens[3];
        component.value = component.model;
        component.parameters = tokens.slice(4);
        component.subtype = modelSubtype(models, component.model);
        break;
      }

      case 'Q': {
        requireTokens(tokens, 5, logicalLine, 'BJT');
        component.kind = 'bjt';

        const collector = tokens[1];
        const base = tokens[2];
        const emitter = tokens[3];
        let substrate = null;
        let model = tokens[4];
        let parameterStart = 5;

        const token4IsModel = Boolean(models[canonicalModelKey(tokens[4])]);
        const token5IsModel = tokens.length > 5 && Boolean(models[canonicalModelKey(tokens[5])]);

        if (!token4IsModel && token5IsModel) {
          substrate = tokens[4];
          model = tokens[5];
          parameterStart = 6;
        } else if (!token4IsModel && tokens.length > 5) {
          warnings.push({
            lineNumber: logicalLine.lineNumber,
            code: 'Q_OPTIONAL_SUBSTRATE_AMBIGUOUS',
            message: `${tokens[0]} の .MODEL がないため、${tokens[4]} をモデル名とみなします。基板端子の有無を確認してください。`
          });
        }

        component.pins = { C: collector, B: base, E: emitter };
        if (substrate !== null) component.pins.S = substrate;
        component.model = model;
        component.value = model;
        component.parameters = tokens.slice(parameterStart);
        component.subtype = modelSubtype(models, model);
        component.node1 = base;
        component.node2 = collector;
        component.node3 = emitter;
        component.node4 = substrate;
        break;
      }

      case 'M': {
        requireTokens(tokens, 6, logicalLine, 'MOSFET');
        component.kind = 'mosfet';

        const drain = tokens[1];
        const gate = tokens[2];
        const source = tokens[3];
        const bulk = tokens[4];
        const model = tokens[5];

        component.pins = { D: drain, G: gate, S: source, B: bulk };
        component.model = model;
        component.value = model;
        component.parameters = tokens.slice(6);
        component.subtype = modelSubtype(models, model);
        component.node1 = gate;
        component.node2 = drain;
        component.node3 = source;
        component.node4 = bulk;
        break;
      }

      case 'X': {
        parseSubcircuitInstance(component, tokens, logicalLine, warnings, context || {});
        break;
      }

      default: {
        // K, W, etc. can refer to devices, not nets. Keep the original
        // statement in logicalLines and never guess its pin mapping.
        warnings.push({
          lineNumber: logicalLine.lineNumber,
          code: 'UNSUPPORTED_ELEMENT',
          message: `${component.id} は未対応の素子です。接続を推測せず、図から除外しました。`
        });
        return null;
      }
    }

    return component;
  }

  function registerNode(nodes, nodeId, componentId, pinName) {
    if (nodeId === null || nodeId === undefined || nodeId === '') return;
    const id = String(nodeId);

    if (!nodes[id]) {
      nodes[id] = {
        id,
        connections: [],
        pins: []
      };
    }

    if (!nodes[id].connections.includes(componentId)) {
      nodes[id].connections.push(componentId);
    }

    nodes[id].pins.push({ componentId, pin: String(pinName) });
  }

  function parseSubcircuitHeader(logicalLine) {
    const tokens = tokenize(logicalLine.text);
    requireTokens(tokens, 3, logicalLine, '.SUBCKT');

    let parameterStart = tokens.length;
    for (let index = 2; index < tokens.length; index++) {
      if (isParameterAssignmentStart(tokens[index])) {
        parameterStart = index;
        break;
      }
    }

    const ports = tokens.slice(2, parameterStart);
    if (new Set(ports).size !== ports.length) {
      throw new SpiceParseError('サブ回路の端子名が重複しています。', logicalLine.lineNumber, logicalLine.text);
    }
    return {
      name: tokens[1],
      ports,
      parameterTokens: tokens.slice(parameterStart),
      raw: logicalLine.text,
      lineNumber: logicalLine.lineNumber
    };
  }

  function createScope(name, header, parent) {
    return {
      name,
      header: header || null,
      ports: header ? header.ports.slice() : [],
      parameterTokens: header ? header.parameterTokens.slice() : [],
      lineNumber: header ? header.lineNumber : null,
      parent: parent || null,
      lines: [],
      directives: [],
      subcircuits: {},
      components: [],
      nodes: {},
      models: {}
    };
  }

  function buildScopeTree(logicalLines, warnings) {
    const rootScope = createScope(null, null, null);
    const stack = [rootScope];

    logicalLines.forEach(logicalLine => {
      if (!logicalLine.text.startsWith('.')) {
        stack[stack.length - 1].lines.push(logicalLine);
        return;
      }

      const directive = parseDirective(logicalLine);
      if (['INCLUDE', 'INC', 'LIB', 'IF', 'ELSEIF', 'ELSE', 'FUNC'].includes(directive.command)) {
        warnings.push({ lineNumber: logicalLine.lineNumber, code: 'UNSUPPORTED_DIRECTIVE',
          message: `.${directive.command} は評価されません。外部定義の欠落や条件分岐の両側の描画に注意してください。` });
      }
      if (directive.command === 'SUBCKT') {
        const header = parseSubcircuitHeader(logicalLine);
        const parent = stack[stack.length - 1];
        const key = canonicalSubcircuitKey(header.name);
        if (Object.hasOwn(parent.subcircuits, key)) {
          throw new SpiceParseError('同じ範囲に同名のサブ回路があります。', logicalLine.lineNumber, logicalLine.text);
        }
        const child = createScope(header.name, header, parent);
        parent.subcircuits[key] = child;
        stack.push(child);
        return;
      }

      if (directive.command === 'ENDS') {
        if (stack.length === 1) {
          warnings.push({
            lineNumber: logicalLine.lineNumber,
            code: 'SUBCKT_ENDS_WITHOUT_SUBCKT',
            message: '.ENDS に対応する .SUBCKT がありません。'
          });
          return;
        }
        stack.pop();
        return;
      }

      const current = stack[stack.length - 1];
      current.lines.push(logicalLine);
      current.directives.push(directive);
    });

    while (stack.length > 1) {
      const unclosed = stack.pop();
      warnings.push({
        lineNumber: unclosed.lineNumber,
        code: 'SUBCKT_UNCLOSED',
        message: `${unclosed.name} に対応する .ENDS がありません。`
      });
    }

    return rootScope;
  }

  function collectLocalModels(scope) {
    const models = {};
    scope.directives.forEach(directive => {
      if (directive.command === 'MODEL' && directive.name) {
        models[canonicalModelKey(directive.name)] = directive;
      }
    });
    scope.models = models;
    return models;
  }

  function parseScope(scope, warnings, inheritedModels, inheritedSubcircuits) {
    const localModels = collectLocalModels(scope);
    const visibleModels = { ...(inheritedModels || {}), ...localModels };
    const visibleSubcircuits = { ...(inheritedSubcircuits || {}), ...scope.subcircuits };
    const components = [];
    const nodes = Object.create(null);
    const names = new Set();

    scope.lines.forEach(logicalLine => {
      if (logicalLine.text.startsWith('.')) return;
      const component = parseComponent(logicalLine, visibleModels, warnings, {
        subcircuits: visibleSubcircuits
      });
      if (!component) return;
      const key = component.id.toLowerCase();
      if (names.has(key)) {
        throw new SpiceParseError(`部品名 ${component.id} が重複しています。`, component.lineNumber, component.raw);
      }
      names.add(key);
      components.push(component);
      Object.entries(component.pins).forEach(([pinName, nodeId]) => {
        registerNode(nodes, nodeId, component.id, pinName);
      });
    });

    if (!nodes['0']) {
      nodes['0'] = { id: '0', connections: [], pins: [] };
    }

    scope.components = components;
    scope.nodes = nodes;

    Object.values(scope.subcircuits).forEach(child => {
      parseScope(child, warnings, visibleModels, visibleSubcircuits);
    });
  }

  function publicSubcircuit(scope) {
    const nested = {};
    Object.entries(scope.subcircuits).forEach(([key, child]) => {
      nested[key] = publicSubcircuit(child);
    });

    return {
      name: scope.name,
      ports: scope.ports.slice(),
      parameterTokens: scope.parameterTokens.slice(),
      lineNumber: scope.lineNumber,
      components: scope.components,
      nodes: scope.nodes,
      directives: scope.directives,
      models: scope.models,
      subcircuits: nested
    };
  }

  function parseSpiceNetlist(text) {
    const logicalLines = normalizeLogicalLines(text);
    const warnings = [];
    const directives = logicalLines
      .filter(logicalLine => logicalLine.text.startsWith('.'))
      .map(parseDirective);

    const rootScope = buildScopeTree(logicalLines, warnings);
    parseScope(rootScope, warnings, {}, {});

    const subcircuits = {};
    Object.entries(rootScope.subcircuits).forEach(([key, scope]) => {
      subcircuits[key] = publicSubcircuit(scope);
    });

    return {
      components: rootScope.components,
      nodes: rootScope.nodes,
      directives,
      models: rootScope.models,
      subcircuits,
      warnings,
      logicalLines
    };
  }

  return {
    SpiceParseError,
    normalizeLogicalLines,
    parseSpiceNetlist
  };
});
