//@input Component.ScriptComponent objectGenerator
//@input Component.ScriptComponent hintSwipeDown
//@input Component.ScriptComponent hintSwipeleft

//@input SceneObject characterController
//@input SceneObject character
//@input SceneObject restartButton
//@input SceneObject playButton

//@input Component.AnimationPlayer characterIdle
//@input Component.AnimationPlayer characterRun

script.restartButton.enabled = false;



var ROTATE_ANGLE_DEG   = -180.0;
var ROTATE_DURATION_SEC = 1.0;

var _isRotating = false;

function easeInOutCubic(t){
    return t < 0.5 ? 4.0*t*t*t : 1.0 - Math.pow(-2.0*t + 2.0, 3.0) / 2.0;
}

function rotateYTimed(targetSO, angleDeg, durationSec, onDone){
    if (!targetSO) { if (onDone) onDone(); return; }
    var tr = targetSO.getTransform();
    if (!tr)       { if (onDone) onDone(); return; }

    var startQ = tr.getWorldRotation();
    var e = startQ.toEulerAngles();               
    var endQ = quat.fromEulerAngles(e.x, e.y + angleDeg, e.z); 

    var elapsed = 0.0;
    var ev = script.createEvent("UpdateEvent");
    ev.bind(function(evd){
        elapsed += evd.getDeltaTime();
        var u = elapsed / durationSec; if (u > 1) u = 1;
        var s = easeInOutCubic(u);

        var q = quat.slerp(startQ, endQ, s);
        tr.setWorldRotation(q);

        if (u >= 1){
            ev.enabled = false;
            if (onDone) onDone();
        }
    });
}

function onRestart(){
    script.objectGenerator.api.restart();
}

function onPlay(){
    if (_isRotating) return; 
    script.playButton.enabled = false;
    _isRotating = true;
    rotateYTimed(script.character, ROTATE_ANGLE_DEG, ROTATE_DURATION_SEC, function(){
        if (script.characterIdle) script.characterIdle.stopAll();
        if (script.characterRun)  script.characterRun.playAll();
        script.hintSwipeDown.showHint()
        script.hintSwipeleft.showHint()
        if (script.objectGenerator && script.objectGenerator.api && script.objectGenerator.api.start){
            script.objectGenerator.api.start();
        }
        script.restartButton.enabled = true;
        _isRotating = false;
    });
}

script.onRestart = onRestart;
script.onPlay = onPlay;

global.touchSystem.touchBlocking = true;
global.touchSystem.enableTouchBlockingException("TouchTypeSwipe", false);
