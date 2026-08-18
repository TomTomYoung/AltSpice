(function (root, factory) {
  const api = factory();
  root.SpiceParameters = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const SUFFIXES = [
    ['meg', 1e6], ['mil', 25.4e-6], ['t', 1e12], ['g', 1e9], ['k', 1e3],
    ['m', 1e-3], ['u', 1e-6], ['n', 1e-9], ['p', 1e-12], ['f', 1e-15]
  ];

  function canonical(name) {
    return String(name || '').toLowerCase();
  }

  function stripOuterBraces(expression) {
    const text = String(expression || '').trim();
    if (!text.startsWith('{') || !text.endsWith('}')) return text;
    let depth = 0;
    for (let index = 0; index < text.length; index++) {
      if (text[index] === '{') depth++;
      if (text[index] === '}') depth--;
      if (depth === 0 && index < text.length - 1) return text;
    }
    return text.slice(1, -1).trim();
  }

  function splitAssignments(input) {
    const text = Array.isArray(input) ? input.join(' ') : String(input || '');
    const starts = [];
    let braceDepth = 0;
    let parenDepth = 0;
    let quote = null;

    for (let index = 0; index < text.length; index++) {
      const ch = text[index];
      if (quote) {
        if (ch === quote && text[index - 1] !== '\\') quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if (ch === '{') braceDepth++;
      else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
      else if (ch === '(') parenDepth++;
      else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
      if (braceDepth !== 0 || parenDepth !== 0) continue;
      if (index > 0 && !/\s/.test(text[index - 1])) continue;

      const match = text.slice(index).match(/^([A-Za-z_][A-Za-z0-9!#$%\[\]_]*?)\s*=/);
      if (match) {
        starts.push({ index, name: match[1], valueStart: index + match[0].length });
        index += match[0].length - 1;
      }
    }

    return starts.map((start, position) => {
      const end = position + 1 < starts.length ? starts[position + 1].index : text.length;
      return { name: start.name, expression: text.slice(start.valueStart, end).trim() };
    }).filter(assignment => assignment.expression.length > 0);
  }

  function parseSpiceNumber(token) {
    const text = String(token || '').trim();
    const match = text.match(/^((?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)([A-Za-z]+)?$/i);
    if (!match) return null;
    let value = Number(match[1]);
    if (!Number.isFinite(value)) return null;
    const suffix = String(match[2] || '').toLowerCase();
    if (!suffix) return value;
    const entry = SUFFIXES.find(([name]) => suffix.startsWith(name));
    if (entry) value *= entry[1];
    return value;
  }

  function tokenizeExpression(expression) {
    const text = stripOuterBraces(expression);
    const tokens = [];
    let index = 0;
    while (index < text.length) {
      if (/\s/.test(text[index])) { index++; continue; }
      const rest = text.slice(index);
      const number = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?[A-Za-z]*/i);
      if (number) {
        tokens.push({ type: 'number', raw: number[0] });
        index += number[0].length;
        continue;
      }
      const identifier = rest.match(/^[A-Za-z_][A-Za-z0-9_.$]*/);
      if (identifier) {
        tokens.push({ type: 'identifier', value: identifier[0] });
        index += identifier[0].length;
        continue;
      }
      if ('+-*/^()'.includes(text[index])) {
        tokens.push({ type: text[index], value: text[index] });
        index++;
        continue;
      }
      throw new Error(`unsupported token near "${rest.slice(0, 16)}"`);
    }
    return tokens;
  }

  function evaluateExpression(expression, environment) {
    const env = environment || {};
    const tokens = tokenizeExpression(expression);
    let index = 0;
    const peek = type => tokens[index] && tokens[index].type === type;
    const consume = type => {
      if (!peek(type)) throw new Error(`expected ${type}`);
      return tokens[index++];
    };

    function primary() {
      if (peek('+')) { consume('+'); return primary(); }
      if (peek('-')) { consume('-'); return -primary(); }
      if (peek('number')) {
        const token = consume('number');
        const value = parseSpiceNumber(token.raw);
        if (value === null) throw new Error(`invalid number ${token.raw}`);
        return value;
      }
      if (peek('identifier')) {
        const name = consume('identifier').value;
        const key = canonical(name);
        if (key === 'pi') return Math.PI;
        if (key === 'e') return Math.E;
        if (!Object.prototype.hasOwnProperty.call(env, key)) throw new Error(`unknown parameter ${name}`);
        const value = Number(env[key]);
        if (!Number.isFinite(value)) throw new Error(`parameter ${name} is not numeric`);
        return value;
      }
      if (peek('(')) {
        consume('(');
        const value = addSub();
        consume(')');
        return value;
      }
      throw new Error('expected number, parameter, or parenthesized expression');
    }

    function power() {
      let value = primary();
      if (peek('^')) { consume('^'); value = Math.pow(value, power()); }
      return value;
    }
    function mulDiv() {
      let value = power();
      while (peek('*') || peek('/')) {
        if (peek('*')) { consume('*'); value *= power(); }
        else { consume('/'); value /= power(); }
      }
      return value;
    }
    function addSub() {
      let value = mulDiv();
      while (peek('+') || peek('-')) {
        if (peek('+')) { consume('+'); value += mulDiv(); }
        else { consume('-'); value -= mulDiv(); }
      }
      return value;
    }

    const result = addSub();
    if (index !== tokens.length) throw new Error('unexpected trailing expression tokens');
    if (!Number.isFinite(result)) throw new Error('expression result is not finite');
    return result;
  }

  function formatNumber(value) {
    if (!Number.isFinite(value)) return String(value);
    if (Object.is(value, -0)) return '0';
    if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
    return Number(value.toPrecision(12)).toString();
  }

  function evaluateAssignments(assignments, baseEnvironment, warnings, context) {
    const environment = { ...(baseEnvironment || {}) };
    const resolved = {};
    (assignments || []).forEach(assignment => {
      const key = canonical(assignment.name);
      try {
        const value = evaluateExpression(assignment.expression, environment);
        environment[key] = value;
        resolved[assignment.name] = value;
      } catch (error) {
        if (warnings) warnings.push({
          code: 'PARAM_EXPRESSION_UNSUPPORTED',
          lineNumber: context && context.lineNumber ? context.lineNumber : null,
          message: `Could not evaluate parameter ${assignment.name}=${assignment.expression}${context && context.scope ? ` in ${context.scope}` : ''}: ${error.message}`
        });
      }
    });
    return { environment, resolved };
  }

  function substituteParameters(text, environment, warnings, context) {
    if (text === null || text === undefined) return text;
    return String(text).replace(/\{([^{}]+)\}/g, (match, expression) => {
      try {
        return formatNumber(evaluateExpression(expression, environment || {}));
      } catch (error) {
        if (warnings) warnings.push({
          code: 'PARAM_SUBSTITUTION_UNRESOLVED',
          lineNumber: context && context.lineNumber ? context.lineNumber : null,
          message: `Could not resolve ${match}${context && context.componentId ? ` for ${context.componentId}` : ''}: ${error.message}`
        });
        return match;
      }
    });
  }

  function topLevelParameterDirectives(parseResult) {
    const directives = [];
    let depth = 0;
    (parseResult.logicalLines || []).forEach(line => {
      const text = String(line.text || '').trim();
      if (!text.startsWith('.')) return;
      const token = text.split(/\s+/)[0].slice(1).toUpperCase();
      if (token === 'SUBCKT') { depth++; return; }
      if (token === 'ENDS') { depth = Math.max(0, depth - 1); return; }
      if (depth === 0 && token === 'PARAM') {
        directives.push({ expression: text.replace(/^\.PARAM\b/i, '').trim(), lineNumber: line.lineNumber });
      }
    });
    return directives;
  }

  function assignmentsFromDirectives(directives) {
    return (directives || [])
      .filter(directive => String(directive.command || '').toUpperCase() === 'PARAM')
      .flatMap(directive => splitAssignments(directive.expression || directive.tokens || []));
  }

  function resolveComponentFields(component, environment, warnings) {
    const resolved = { ...component };
    const context = { componentId: component.id, lineNumber: component.lineNumber };
    if (component.value !== undefined) {
      resolved.originalValue = component.value;
      resolved.value = substituteParameters(component.value, environment, warnings, context);
      resolved.resolvedValue = resolved.value;
    }
    if (component.sourceExpression !== undefined) {
      resolved.originalSourceExpression = component.sourceExpression;
      resolved.sourceExpression = substituteParameters(component.sourceExpression, environment, warnings, context);
    }
    resolved.parameters = (component.parameters || []).map(parameter => substituteParameters(parameter, environment, warnings, context));
    return resolved;
  }

  function definitionEnvironment(definition, parentEnvironment, overrides, warnings, scopeName) {
    const defaultResult = evaluateAssignments(splitAssignments(definition.parameterTokens || []), parentEnvironment, warnings, { scope: scopeName, lineNumber: definition.lineNumber });
    const overrideResult = evaluateAssignments(overrides || [], defaultResult.environment, warnings, { scope: scopeName });
    const localResult = evaluateAssignments(assignmentsFromDirectives(definition.directives || []), overrideResult.environment, warnings, { scope: scopeName });
    return { environment: localResult.environment, defaults: defaultResult.resolved, overrides: overrideResult.resolved, locals: localResult.resolved };
  }

  function mapNode(nodeId, portMap, path) {
    const id = String(nodeId);
    if (Object.prototype.hasOwnProperty.call(portMap, id)) return portMap[id];
    if (id === '0') return '0';
    return `${path}:${id}`;
  }

  function cloneWithMappedPins(component, environment, portMap, path, warnings) {
    const clone = resolveComponentFields(component, environment, warnings);
    clone.originalId = component.id;
    clone.id = `${path}/${component.id}`;
    clone.pins = {};
    Object.entries(component.pins || {}).forEach(([pin, nodeId]) => { clone.pins[pin] = mapNode(nodeId, portMap, path); });
    const pinValues = Object.values(clone.pins);
    clone.node1 = pinValues[0] || null;
    clone.node2 = pinValues[1] || null;
    clone.node3 = pinValues[2] || null;
    clone.node4 = pinValues[3] || null;
    if ((component.type === 'F' || component.type === 'H') && component.controlSource) {
      clone.controlSource = `${path}/${component.controlSource}`;
      if (clone.control) clone.control = { ...clone.control, source: clone.controlSource };
    }
    clone.instancePath = path;
    return clone;
  }

  function resolveDefinition(name, visibleSubcircuits) {
    return (visibleSubcircuits || {})[canonical(name)] || null;
  }

  function elaborateSubcircuitInstance(instance, definition, parentEnvironment, actualPins, path, visibleSubcircuits, warnings, output) {
    const binding = definitionEnvironment(definition, parentEnvironment, splitAssignments(instance.parameters || []), warnings, path);
    const portMap = {};
    (definition.ports || []).forEach(port => {
      if (actualPins && actualPins[port] !== undefined) portMap[port] = String(actualPins[port]);
    });

    output.instances.push({ path, id: instance.id, subcircuit: definition.name, portMap: { ...portMap }, parameterBindings: { ...binding.defaults, ...binding.overrides, ...binding.locals } });
    const nestedVisible = { ...(visibleSubcircuits || {}), ...(definition.subcircuits || {}) };

    (definition.components || []).forEach(component => {
      if (component.type === 'X') {
        const nestedDefinition = resolveDefinition(component.subcircuit, nestedVisible);
        if (!nestedDefinition) {
          const unresolved = cloneWithMappedPins(component, binding.environment, portMap, path, warnings);
          unresolved.resolved = false;
          output.components.push(unresolved);
          output.unresolvedInstances.push(unresolved.id);
          return;
        }
        const mappedValues = Object.values(component.pins || {}).map(localNode => mapNode(localNode, portMap, path));
        const nestedActual = {};
        (nestedDefinition.ports || []).forEach((formal, index) => {
          if (mappedValues[index] !== undefined) nestedActual[formal] = mappedValues[index];
        });
        elaborateSubcircuitInstance(component, nestedDefinition, binding.environment, nestedActual, `${path}/${component.id}`, nestedVisible, warnings, output);
        return;
      }
      output.components.push(cloneWithMappedPins(component, binding.environment, portMap, path, warnings));
    });
  }

  function buildNodeRegistry(components) {
    const nodes = {};
    (components || []).forEach(component => {
      Object.entries(component.pins || {}).forEach(([pin, nodeId]) => {
        const id = String(nodeId);
        if (!nodes[id]) nodes[id] = { id, connections: [], pins: [] };
        if (!nodes[id].connections.includes(component.id)) nodes[id].connections.push(component.id);
        nodes[id].pins.push({ componentId: component.id, pin: String(pin) });
      });
    });
    if (!nodes['0']) nodes['0'] = { id: '0', connections: [], pins: [] };
    return nodes;
  }

  function resolveParseResult(parseResult) {
    const result = parseResult;
    const warnings = result.warnings || (result.warnings = []);
    const topAssignments = topLevelParameterDirectives(result).flatMap(directive => splitAssignments(directive.expression));
    const top = evaluateAssignments(topAssignments, {}, warnings, { scope: 'top-level' });
    result.parameters = top.resolved;
    result.parameterEnvironment = top.environment;

    result.components = (result.components || []).map(component => {
      const resolved = resolveComponentFields(component, top.environment, warnings);
      if (component.type === 'X') {
        const definition = resolveDefinition(component.subcircuit, result.subcircuits || {});
        if (definition) {
          const binding = definitionEnvironment(definition, top.environment, splitAssignments(component.parameters || []), warnings, component.id);
          resolved.parameterBindings = { ...binding.defaults, ...binding.overrides, ...binding.locals };
        }
      }
      return resolved;
    });

    const elaboration = { components: [], nodes: {}, instances: [], unresolvedInstances: [] };
    result.components.forEach(component => {
      if (component.type !== 'X') {
        elaboration.components.push({ ...component, pins: { ...(component.pins || {}) } });
        return;
      }
      const definition = resolveDefinition(component.subcircuit, result.subcircuits || {});
      if (!definition) {
        elaboration.components.push({ ...component, pins: { ...(component.pins || {}) } });
        elaboration.unresolvedInstances.push(component.id);
        return;
      }
      elaborateSubcircuitInstance(component, definition, top.environment, component.pins, component.id, result.subcircuits || {}, warnings, elaboration);
    });
    elaboration.nodes = buildNodeRegistry(elaboration.components);
    result.elaboration = elaboration;
    return result;
  }

  return { splitAssignments, parseSpiceNumber, evaluateExpression, evaluateAssignments, substituteParameters, resolveParseResult };
});
