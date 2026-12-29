'use strict';

const { createHash } = require('node:crypto');
const { knownModel } = require('./pricing');
const { codex, claude, gemini } = require('../usage');

function identifier(...parts) {
  if (parts.some(value => typeof value !== 'string' || !value.trim())) {
    throw new TypeError('Missing session or message identifier');
  }
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

const parser = require('./parser');
const readSession = parser({ identifier, knownModel, codex, claude, gemini });
const directoryId = path => parser.projectKey(path,null,identifier);
module.exports = { readSession, directoryId };
