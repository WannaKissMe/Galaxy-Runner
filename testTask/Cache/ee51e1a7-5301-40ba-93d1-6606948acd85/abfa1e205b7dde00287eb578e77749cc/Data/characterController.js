//@input SceneObject character

var LANE_POSITIONS = [ -87.4194, 0.0, 87.4194 ]; 
var LANE_MOVE_DURATION = 0.25; 
var JUMP_HEIGHT = 80.0;        
var JUMP_DURATION = 0.50;     
var MIN_SWIPE_DIST = 0.08;     
var MAX_SWIPE_TIME = 0.45;     
var DIR_BIAS = 1.2;           
var DEBUG_LOGS = false;

var laneIndex = 1; 
var baseY = 0, baseZ = 0;
var anim = {
    horizActive: false, 
    horizFromX: 0,
    horizToX: 0,
    horizT: 0,
    horizDur: LANE_MOVE_DURATION,
    jumpActive: false,   
    jumpT: 0,
    jumpDur: JUMP_DURATION
};

var touchStartPos = null;
var touchStartTime = 0;

function log(s){ if (DEBUG_LOGS) print(s); }

function clamp01(x){ return x < 0 ? 0 : (x > 1 ? 1 : x); }
function lerp(a,b,t){ return a + (b - a) * t; }
function easeOutCubic(t){ t = clamp01(t); t = 1 - Math.pow(1 - t, 3); return t; }
function jumpCurve01(t){ t = clamp01(t); return 4.0 * t * (1.0 - t); }

function getCharPos(){
    return script.character.getTransform().getWorldPosition();
}
function setCharPosX(x){
    var p = getCharPos();
    script.character.getTransform().setWorldPosition(new vec3(x, p.y, p.z));
}
function setCharPos(x,y,z){
    script.character.getTransform().setWorldPosition(new vec3(x,y,z));
}

function snapToLane(i){
    laneIndex = Math.max(0, Math.min(2, i));
    var x = LANE_POSITIONS[laneIndex];
    setCharPos(x, baseY, baseZ);
}

function animateToLane(i){
    i = Math.max(0, Math.min(2, i));
    if (i === laneIndex && !anim.horizActive) return;

    var fromX = getCharPos().x;
    var toX = LANE_POSITIONS[i];

    anim.horizActive = true;
    anim.horizFromX = fromX;
    anim.horizToX = toX;
    anim.horizT = 0;
    anim.horizDur = LANE_MOVE_DURATION;

    laneIndex = i;
}

function tryJump(){
    if (anim.jumpActive) return; 
    anim.jumpActive = true;
    anim.jumpT = 0;
    anim.jumpDur = JUMP_DURATION;
}

(function init(){
    var p = getCharPos();
    baseY = p.y;
    baseZ = p.z;
    snapToLane(1);
})();

var touchStartEvent = script.createEvent("TouchStartEvent");
touchStartEvent.bind(function(ev){
    touchStartPos  = ev.getTouchPosition(); 
    touchStartTime = getTime();
});

var touchEndEvent = script.createEvent("TouchEndEvent");
touchEndEvent.bind(function(ev){
    if (!touchStartPos) return;
    var endPos = ev.getTouchPosition();
    var dt = getTime() - touchStartTime;
    var dx = endPos.x - touchStartPos.x;
    var dy = endPos.y - touchStartPos.y;
    var dist = Math.sqrt(dx*dx + dy*dy);

    touchStartPos = null;

    if (dt > MAX_SWIPE_TIME || dist < MIN_SWIPE_DIST) {
        return;
    }
    var adx = Math.abs(dx), ady = Math.abs(dy);
    if (adx > ady * DIR_BIAS) {
        if (dx > 0) {
            animateToLane(laneIndex + 1);
        } else {
            animateToLane(laneIndex - 1);
        }
    } else if (dy > 0 && ady > adx * (1/ DIR_BIAS)) {
        tryJump();
    } 
});

var updateEvent = script.createEvent("UpdateEvent");
updateEvent.bind(function(ev){
    if (!script.character) return;

    var dt = ev.getDeltaTime();
    var pos = getCharPos();
    var x = pos.x;
    var y = baseY;
    var z = baseZ;

    if (anim.horizActive) {
        anim.horizT += dt / anim.horizDur;
        var u = easeOutCubic(anim.horizT);
        if (anim.horizT >= 1.0) {
            anim.horizActive = false;
            u = 1.0;
        }
        x = lerp(anim.horizFromX, anim.horizToX, u);
    } else {
        x = LANE_POSITIONS[laneIndex];
    }

    if (anim.jumpActive) {
        anim.jumpT += dt / anim.jumpDur;
        var t = anim.jumpT;
        y = baseY + JUMP_HEIGHT * jumpCurve01(t);
        if (t >= 1.0) {
            anim.jumpActive = false;
            y = baseY;
        }
    }
    setCharPos(x, y, z);
});