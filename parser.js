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

    physicalLines.forEach((rawLine, index) => {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('*')) return;

      if (trimmed.startsWith('+')) {
        if (logicalLines.length === 0) {
          throw new SpiceParseError('continuation line has no preceding statement', index + 1, rawLine);
        }
        logicalLines[logicalLines.length - 1].text += ` ${trimmed.slice(1).trim()}`;
        logicalLines[logicalLines.length - 1].physicalLines.push(index + 1);
        return;
      }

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

    return directive;
  }

  function requireTokens(tokens, minimum, logicalLine, description) {
    if (tokens.length < minimum) {
      throw new SpiceParseError(
        `${description} requires at least ${minimum - 1} fields after the element name`,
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

    // ngspice also accepts behavioral/non-linear E/G forms. They do not have
    // the canonical four-node linear shape, so keep their output terminals
    // electrically correct and preserve the expression without inventing
    // control nodes. A later behavioral-source pass can elaborate them.
    if (isAdvancedVoltageControlledSourceToken(tokens[3])) {
      component.kind = component.type === 'E' ? 'vcvs-behavioral' : 'vccs-behavioral';
      component.pins = { P: tokens[1], N: tokens[2] };
      component.value = tokens.slice(3).join(' ');
      component.sourceExpression = component.value;
      component.supported = false;
      warnings.push({
        lineNumber: logicalLine.lineNumber,
        code: 'DEPENDENT_SOURCE_ADVANCED_UNSUPPORTED',
        message: `${component.id} uses an advanced ${component.type} source form; only its output terminals are currently elaborated.`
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

  function parseComponent(logicalLine, models, warnings) {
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
            message: `BJT ${tokens[0]} has extra fields but its model is not declared with .MODEL; interpreting ${tokens[4]} as the model name.`
          });
        }

        component.pins = { C: collector, B: base, E: emitter };
        if (substrate !== null) component.pins.S = substrate;
        component.model = model;
        component.value = model;
        component.parameters = tokens.slice(parameterStart);
        component.subtype = modelSubtype(models, model);

        // Legacy renderer compatibility: node1 is base, node2 collector, node3 emitter.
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

        // Legacy renderer compatibility: node1 is gate, node2 drain, node3 source.
        component.node1 = gate;
        component.node2 = drain;
        component.node3 = source;
        component.node4 = bulk;
        break;
      }

      default: {
        requireTokens(tokens, 3, logicalLine, `element ${component.id}`);
        component.kind = 'generic';
        component.pins = { 1: tokens[1], 2: tokens[2] };
        component.node1 = tokens[1];
        component.node2 = tokens[2];
        component.value = tokens.slice(3).join(' ');
        warnings.push({
          lineNumber: logicalLine.lineNumber,
          code: 'GENERIC_ELEMENT',
          message: `Element ${component.id} (${component.type}) is represented as a generic two-terminal element.`
        });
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

  function parseSpiceNetlist(text) {
    const logicalLines = normalizeLogicalLines(text);
    const directives = [];
    const models = {};
    const warnings = [];

    // First pass: collect directives and model declarations so multi-terminal
    // elements can resolve model names without guessing token positions.
    logicalLines.forEach(logicalLine => {
      if (!logicalLine.text.startsWith('.')) return;
      const directive = parseDirective(logicalLine);
      directives.push(directive);
      if (directive.command === 'MODEL' && directive.name) {
        models[canonicalModelKey(directive.name)] = directive;
      }
    });

    const components = [];
    const nodes = {};

    logicalLines.forEach(logicalLine => {
      if (logicalLine.text.startsWith('.')) return;
      const component = parseComponent(logicalLine, models, warnings);
      components.push(component);

      // Only explicit electrical pins become nodes. In particular, F/H
      // controlSource names reference another element and must never become
      // fake electrical nets.
      Object.entries(component.pins).forEach(([pinName, nodeId]) => {
        registerNode(nodes, nodeId, component.id, pinName);
      });
    });

    // Preserve Legacy 4.0 behavior of always exposing node 0, but do not create
    // fake model-name or control-source-name nodes.
    if (!nodes['0']) {
      nodes['0'] = { id: '0', connections: [], pins: [] };
    }

    return {
      components,
      nodes,
      directives,
      models,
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
