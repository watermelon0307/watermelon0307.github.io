'use strict';
// Read only the requested built-in data, without evaluating the app bundle.
module.exports = function readBuiltin(source, name) {
  const key = '\n  ' + JSON.stringify('../data/' + name + '.json') + ': ';
  const start = source.indexOf(key);
  if (start < 0 || start !== source.lastIndexOf(key)) throw Error('Missing or duplicate data: ' + name);
  const offset = start + key.length;
  const end = source.indexOf('\n', offset);
  const encoded = source.slice(offset, end).trimEnd().replace(/,$/, '');
  return JSON.parse(JSON.parse(encoded));
};
