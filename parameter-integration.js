'use strict';

(function integrateParameterResolution(root) {
  if (!root.SpiceParser || !root.SpiceParameters) return;
  if (root.SpiceParser.__parameterResolutionIntegrated) return;

  const parseWithoutParameters = root.SpiceParser.parseSpiceNetlist.bind(root.SpiceParser);
  const parseWithParameters = function parseSpiceNetlistWithParameters(text) {
    return root.SpiceParameters.resolveParseResult(parseWithoutParameters(text));
  };

  root.SpiceParser.parseSpiceNetlist = parseWithParameters;
  root.SpiceParser.__parameterResolutionIntegrated = true;
  root.parseSpiceNetlist = parseWithParameters;
})(typeof globalThis !== 'undefined' ? globalThis : window);
