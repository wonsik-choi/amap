'use strict';
// 서버가 받아 줄 장소와 숙소 목록. 화면이 쓰는 자료 파일을 그대로 읽는다.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const window = {};
for (const file of ['data.js','destinations.js','cities.js','hotels.js']) vm.runInNewContext(fs.readFileSync(path.join(__dirname,file),'utf8'),{ window },{ filename:file });
// 숙소 ID는 app.js와 같은 방법으로 만든다.
const hotels = Object.entries(window.HOTELS).flatMap(([city,list]) => list.map(([,,lon,lat,,,key]) => ({ city, id:`hotel-${city}-${key || `${lon}_${lat}`.replace(/\./g,'')}` })));
module.exports = { places:window.PLACES, hotels };
