'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { LINK, linked, usable } = require('../cola.js');

test('송금 링크가 없으면 이 PC의 데모에서만 보이고, 있으면 어디서나 보인다', () => {
  assert.ok(usable('','127.0.0.1')); assert.ok(!usable('','a.example')); assert.ok(!usable('','web.localhost'));
  assert.ok(usable('https://pay.example/abc','a.example')); assert.ok(!usable('http://pay.example','a.example')); assert.ok(!usable('javascript:alert(1)','a.example'));
});
test('넣은 링크는 https이고 계좌번호처럼 보이는 숫자가 파일에 없다', () => {
  assert.ok(LINK === '' || linked(LINK)); assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'../cola.js'),'utf8').replace(LINK || '\0',''),/\d{2,6}-\d{2,6}-\d{2,}|\d{10,}/);
});
