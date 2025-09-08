//@input SceneObject character

var LANE_POSITIONS = [ -87.4194, 0.0, 87.4194 ]; // X для 3 доріжок (зліва -> центр -> справа)
var LANE_MOVE_DURATION = 0.25; // сек на перестриб по X
var JUMP_HEIGHT = 80.0;        // висота стрибка по Y (у світових одиницях)
var JUMP_DURATION = 0.50;      // тривалість стрибка
var MIN_SWIPE_DIST = 0.08;     // мін. довжина свайпу в нормалізованих координатах екрана (0..1)
var MAX_SWIPE_TIME = 0.45;     // макс. тривалість свайпу, сек
var DIR_BIAS = 1.2;            // вимога «чистоти» напрямку: горизонтальний, якщо |dx| > DIR_BIAS*|dy|
var DEBUG_LOGS = false;

// ===== Внутрішній стан =====
// var laneIndex = 1; // починаємо з центру
// var baseY = 0, baseZ = 0;
// var anim = {
//     horizActive: false,  // анімація по X
//     horizFromX: 0,
//     horizToX: 0,
//     horizT: 0,
//     horizDur: LANE_MOVE_DURATION,

//     jumpActive: false,   // анімація стрибка по Y (парабола)
//     jumpT: 0,
//     jumpDur: JUMP_DURATION
// };

// var touchStartPos = null;
// var touchStartTime = 0;

// // ===== Хелпери =====
// function log(s){ if (DEBUG_LOGS) print(s); }

// function clamp01(x){ return x < 0 ? 0 : (x > 1 ? 1 : x); }
// function lerp(a,b,t){ return a + (b - a) * t; }
// function easeOutCubic(t){ t = clamp01(t); t = 1 - Math.pow(1 - t, 3); return t; }
// // Параболічний стрибок: y = h * 4t(1-t) (0..1)
// function jumpCurve01(t){ t = clamp01(t); return 4.0 * t * (1.0 - t); }

// function getCharPos(){
//     return script.character.getTransform().getWorldPosition();
// }
// function setCharPosX(x){
//     var p = getCharPos();
//     script.character.getTransform().setWorldPosition(new vec3(x, p.y, p.z));
// }
// function setCharPos(x,y,z){
//     script.character.getTransform().setWorldPosition(new vec3(x,y,z));
// }

// function snapToLane(i){
//     laneIndex = Math.max(0, Math.min(2, i));
//     var x = LANE_POSITIONS[laneIndex];
//     setCharPos(x, baseY, baseZ);
// }

// function animateToLane(i){
//     i = Math.max(0, Math.min(2, i));
//     if (i === laneIndex && !anim.horizActive) return;

//     var fromX = getCharPos().x;
//     var toX = LANE_POSITIONS[i];

//     anim.horizActive = true;
//     anim.horizFromX = fromX;
//     anim.horizToX = toX;
//     anim.horizT = 0;
//     anim.horizDur = LANE_MOVE_DURATION;

//     laneIndex = i;
// }

// function tryJump(){
//     if (anim.jumpActive) return; // вже у стрибку
//     anim.jumpActive = true;
//     anim.jumpT = 0;
//     anim.jumpDur = JUMP_DURATION;
// }

// // Публічний API (можеш викликати з інших скриптів)
// script.api = script.api || {};
// script.api.moveLeft  = function(){ animateToLane(laneIndex - 1); };
// script.api.moveRight = function(){ animateToLane(laneIndex + 1); };
// script.api.jump      = function(){ tryJump(); };
// script.api.getLane   = function(){ return laneIndex; };

// // ===== Ініціалізація базових координат =====
// (function init(){
//     if (!script.character) { print("❌ character не заданий"); return; }
//     var p = getCharPos();
//     baseY = p.y;
//     baseZ = p.z;
//     // старт у центрі (lane 1)
//     snapToLane(1);
// })();

// // ===== Обробка свайпів =====
// var touchStartEvent = script.createEvent("TouchStartEvent");
// touchStartEvent.bind(function(ev){
//     touchStartPos  = ev.getTouchPosition(); // vec2 0..1
//     touchStartTime = getTime();
// });

// var touchEndEvent = script.createEvent("TouchEndEvent");
// touchEndEvent.bind(function(ev){
//     if (!touchStartPos) return;
//     var endPos = ev.getTouchPosition();
//     var dt = getTime() - touchStartTime;
//     var dx = endPos.x - touchStartPos.x;
//     var dy = endPos.y - touchStartPos.y;
//     var dist = Math.sqrt(dx*dx + dy*dy);

//     touchStartPos = null;

//     if (dt > MAX_SWIPE_TIME || dist < MIN_SWIPE_DIST) {
//         log("Swipe ignored (dt/dist)");
//         return;
//     }

//     // визначаємо напрям
//     var adx = Math.abs(dx), ady = Math.abs(dy);
//     if (adx > ady * DIR_BIAS) {
//         // горизонтальний свайп
//         if (dx > 0) {
//             log("➡️ swipe right");
//             animateToLane(laneIndex + 1);
//         } else {
//             log("⬅️ swipe left");
//             animateToLane(laneIndex - 1);
//         }
//     } else if (dy > 0 && ady > adx * (1/ DIR_BIAS)) {
//         // вертикальний вгору
//         log("⬆️ swipe up (jump)");
//         tryJump();
//     } else {
//         log("Swipe direction ambiguous");
//     }
// });

// ===== Оновлення анімацій =====
// var updateEvent = script.createEvent("UpdateEvent");
// updateEvent.bind(function(ev){
//     if (!script.character) return;

//     var dt = ev.getDeltaTime();
//     var pos = getCharPos();
//     var x = pos.x;
//     var y = baseY;
//     var z = baseZ;

//     // Горизонтальна анімація X
//     if (anim.horizActive) {
//         anim.horizT += dt / anim.horizDur;
//         var u = easeOutCubic(anim.horizT);
//         if (anim.horizT >= 1.0) {
//             anim.horizActive = false;
//             u = 1.0;
//         }
//         x = lerp(anim.horizFromX, anim.horizToX, u);
//     } else {
//         // якщо не активна — тримайся X вибраної смуги
//         x = LANE_POSITIONS[laneIndex];
//     }

//     // Стрибок по Y
//     if (anim.jumpActive) {
//         anim.jumpT += dt / anim.jumpDur;
//         var t = anim.jumpT;
//         y = baseY + JUMP_HEIGHT * jumpCurve01(t);
//         if (t >= 1.0) {
//             anim.jumpActive = false;
//             y = baseY; // повертаємося на базову висоту
//         }
//     }
//     setCharPos(x, y, z);
// });