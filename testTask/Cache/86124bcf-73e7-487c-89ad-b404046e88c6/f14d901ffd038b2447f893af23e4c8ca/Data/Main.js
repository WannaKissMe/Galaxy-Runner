//@input Component.ScriptComponent objectGenerator
//@input SceneObject characterController
//@input SceneObject character
//@input SceneObject restartButton
//@input SceneObject playButton

//@input Component.AnimationPlayer characterIdle
//@input Component.AnimationPlayer characterRun

script.restartButton.enabled = false;

// ===== Параметри повороту =====
var ROTATE_ANGLE_DEG   = 180.0;
var ROTATE_DURATION_SEC = 1.0;

var _isRotating = false;

// cubic ease in-out
function easeInOutCubic(t){
    return t < 0.5 ? 4.0*t*t*t : 1.0 - Math.pow(-2.0*t + 2.0, 3.0) / 2.0;
}

// Плавний поворот довкола осі Y (світовий) за фіксований час, потім колбек
function rotateYTimed(targetSO, angleDeg, durationSec, onDone){
    if (!targetSO) { if (onDone) onDone(); return; }
    var t = targetSO.getTransform();
    if (!t)       { if (onDone) onDone(); return; }

    var startQ = t.getWorldRotation();
    // Обчислюємо кінцеву орієнтацію як "поточна * поворот(кутY)"
    print(t)
    var deltaQ = quat.fromEulerAngles(0, angleDeg, 0); // кут у градусах
    var endQ   = quat.multiply(startQ, deltaQ);

    //var elapsed = 0.0;
    // var ev = script.createEvent("UpdateEvent");
    // ev.bind(function(e){
    //     elapsed += e.getDeltaTime();
    //     var u = elapsed / durationSec;
    //     if (u > 1.0) u = 1.0;

    //     var s = easeInOutCubic(u);
    //     var q = quat.slerp(startQ, endQ, s);
    //     t.setWorldRotation(q);

    //     if (u >= 1.0) {
    //         ev.enabled = false;
    //         if (onDone) onDone();
    //     }
    // });
}

function onRestart(){
    script.objectGenerator.api.restart();
}

function onPlay(){
    if (_isRotating) return; // захист від дабл-тапів

    // блокуємо кнопку на час повороту
    script.playButton.enabled = false;
    _isRotating = true;

    // Повертаємо персонажа на 180° за 1 секунду, потім — анімація + старт
    rotateYTimed(script.characterController, ROTATE_ANGLE_DEG, ROTATE_DURATION_SEC, function(){
        // після повороту: зупинити idle, запустити run, стартувати спавн
        if (script.characterIdle) script.characterIdle.stopAll();
        if (script.characterRun)  script.characterRun.playAll();
        if (script.objectGenerator && script.objectGenerator.api && script.objectGenerator.api.start){
            script.objectGenerator.api.start();
        }
        // показати restart
        script.restartButton.enabled = true;

        _isRotating = false;
    });
}

script.onRestart = onRestart;
script.onPlay = onPlay;

global.touchSystem.touchBlocking = true;
global.touchSystem.enableTouchBlockingException("TouchTypeSwipe", false);
