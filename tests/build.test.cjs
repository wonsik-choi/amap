'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process'), root = path.join(__dirname,'..'), dist = path.join(root,'dist');

test('배포본에는 서버가 있어야 하는 기능과 문서가 들어가지 않는다', () => {
  execFileSync(process.execPath,[path.join(root,'build-web.cjs')]);
  const files = fs.readdirSync(dist,{ recursive:true }).map(String);
  assert.deepEqual(files.filter(f => /\.(md|cjs)$|report|rating|membership|desk/.test(f)),[]);
  for (const f of ['index.html','sw.js']) assert.doesNotMatch(fs.readFileSync(path.join(dist,f),'utf8'),/report-rules|reports\.js|ratings\.js|membership\.js|id="desk"/,f);
});
