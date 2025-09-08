//@input Asset.ObjectPrefab[] obstacles    // префаби
//@input Asset.ObjectPrefab[] bonuses     // префаби
//@input SceneObject[] startPoints
//@input SceneObject[] endPoints
//@input SceneObject character            // для колізій
//@input SceneObject spawnPool
//@input Component.Text lives
//@input Component.Text points

// ===== Налаштування =====
const BASE_MOVE_DURATION_SEC = 10.0;  // базовий час руху A->B
const MIN_MOVE_DURATION_SEC  = 2.0;   // не швидше за це (обмеження)
const SPAWN_INTERVAL_SEC     = 1.0;   // інтервал між хвилями спавну
const COLLISION_RADIUS       = 65.0;  // поріг зіткнення з персонажем
const AUTO_DESTROY_ON_END    = true;  // прибирати об’єкт, коли доїхав
const BONUS_SCALE            = new vec3(5, 5, 5);
const OBSTACLE_SCALE         = new vec3(55, 55, 55);

// Прискорення
const ACCEL_INTERVAL_SEC     = 20.0;  // кожні 20 секунд
const ACCEL_FACTOR           = 0.9;   // на 10% швидше (менша тривалість)

// Шаблони: 0 - нічого, 1 - obstacle, 2 - bonus (по 3 доріжках)
const obstaclesSpawnSetup = [
    new vec3(0, 1, 2), new vec3(0, 2, 1), new vec3(1, 0, 2), new vec3(1, 2, 0),
    new vec3(2, 0, 1), new vec3(2, 1, 0), new vec3(1, 2, 1), new vec3(1, 1, 2),
    new vec3(2, 1, 1), new vec3(0, 0, 2), new vec3(0, 2, 0), new vec3(2, 0, 0),
    new vec3(1, 0, 1), new vec3(1, 1, 0), new vec3(0, 1, 1), new vec3(0, 0, 0)
];

// ===== Стан гри / HUD =====
var _lives = 3;
var _score = 0;

function updateHUD() {
    if (script.lives)  { script.lives.text  = "Lives : " + _lives; }
    if (script.points) { script.points.text = "Scores: " + _score; }
}
updateHUD();

// ===== Утиліти =====
function pickRandom(arr){ if(!arr || arr.length===0) return null; return arr[Math.floor(Math.random()*arr.length)]; }
function asWorldPos(so){ return so.getTransform().getWorldPosition(); }
function applyScaleForKind(so, kind) {
    var t = so.getTransform && so.getTransform();
    if (!t) return;
    t.setWorldScale(kind === "bonus" ? BONUS_SCALE : OBSTACLE_SCALE);
}
function spawnUnder(parent, prefab) {
    if (!prefab || typeof prefab.instantiate !== "function") {
        print("❌ Джерело не є Prefab (Asset.ObjectPrefab).");
        return null;
    }
    var inst = prefab.instantiate(parent);
    if (inst) inst.enabled = true;
    return inst;
}
function removeActive(obj){
    for (var i = 0; i < _actives.length; i++){
        if (_actives[i].obj === obj){
            _actives.splice(i,1);
            return;
        }
    }
}

// ===== Рух + колізії =====
class LinearMover {
    // opts: { kind: "obstacle"|"bonus", character: SceneObject, radius: number, onHit: fn, onEnd: fn, autoDestroyOnEnd: bool }
    constructor(sceneObj, startWorld, endWorld, durationSec, opts) {
        this.obj   = sceneObj;
        this.start = startWorld;
        this.end   = endWorld;

        this.kind = (opts && opts.kind) || "obstacle";
        applyScaleForKind(this.obj, this.kind);

        this.duration = Math.max(MIN_MOVE_DURATION_SEC, durationSec);
        this.elapsed  = 0.0;

        this.character = opts && opts.character;
        this.radius = (opts && opts.radius) || COLLISION_RADIUS;
        this.onHit  = (opts && opts.onHit) || function(){};
        this.onEnd  = (opts && opts.onEnd) || function(){};
        this.autoDestroyOnEnd = (opts && opts.autoDestroyOnEnd) !== false;

        this._hit = false;
        this._evt = script.createEvent("UpdateEvent");
        this._evt.bind(this._onUpdate.bind(this));
    }

    // прискорити поточний екземпляр (коротша тривалість)
    accelerate(factor){
        this.duration = Math.max(MIN_MOVE_DURATION_SEC, this.duration * factor);
    }

    _onUpdate(ev){
        const dt = ev.getDeltaTime();
        this.elapsed += dt;
        var t = this.elapsed / this.duration;
        if (t > 1.0) t = 1.0;

        // позиція на шляху
        var p = vec3.lerp(this.start, this.end, t);
        if (this.obj && this.obj.getTransform()) {
            this.obj.getTransform().setWorldPosition(p);
        }

        // перевірка колізії з персонажем
        if (!this._hit && this.character && this.character.getTransform) {
            var cp = this.character.getTransform().getWorldPosition();
            var dist = p.distance(cp);
            if (dist <= this.radius) {
                this._hit = true;
                try { this.onHit(this.obj, this.kind); } catch(e){}
                try { if (this.obj) this.obj.destroy(); } catch(e){}
                this.stop();
                return;
            }
        }

        // кінець шляху
        if (t >= 1.0) {
            try { this.onEnd(this.obj, this.kind); } catch(e){}
            if (this.autoDestroyOnEnd) {
                try { if (this.obj) this.obj.destroy(); } catch(e){}
            }
            this.stop();
        }
    }

    stop(){
        if (this._evt) this._evt.enabled = false;
    }
}

// ===== Стан спавнера/таймери =====
var _timer = null;
var _running = false;
var _timerBound = false;
var _actives = []; // { obj, mover, kind }

var _scoreTimer = null;
var _speedTimer = null;

var _currentMoveDuration = BASE_MOVE_DURATION_SEC;

// одна «хвиля» спавну по шаблону (до 3 доріжок)
function spawnWave(){
    if (!script.spawnPool) { print("spawnPool не заданий"); return; }
    if (!script.startPoints || !script.endPoints || script.startPoints.length === 0 || script.endPoints.length === 0) {
        print("Start/End points не задані"); return;
    }

    var pattern = pickRandom(obstaclesSpawnSetup);
    var lanes = Math.min(3, script.startPoints.length, script.endPoints.length);
    for (var i = 0; i < lanes; i++) {
        var laneType = (i === 0 ? pattern.x : (i === 1 ? pattern.y : pattern.z));
        if (laneType === 0) continue;

        var array = (laneType === 1) ? script.obstacles : script.bonuses;
        var prefab = pickRandom(array);
        if (!prefab) continue;

        var spawned = spawnUnder(script.spawnPool, prefab);
        if (!spawned) continue;

        var A = asWorldPos(script.startPoints[i]);
        var B = asWorldPos(script.endPoints[i]);
        spawned.getTransform().setWorldPosition(A);

        var kind = (laneType === 1) ? "obstacle" : "bonus";

        var mover = new LinearMover(
            spawned,
            A, B,
            _currentMoveDuration,
            {
                kind: kind,
                character: script.character,
                radius: COLLISION_RADIUS,
                autoDestroyOnEnd: AUTO_DESTROY_ON_END,
                onHit: function(obj, k){
                    // HUD/логіка при зіткненні
                    if (k === "obstacle") {
                        _lives = Math.max(0, _lives - 1);
                        updateHUD();
                        if (_lives <= 0) {
                            if (script.api.onGameOver) { try { script.api.onGameOver(_score); } catch(e){} }
                            script.api.stop();
                            return;
                        }
                    } else if (k === "bonus") {
                        _score += 10;
                        updateHUD();
                    }
                    if (script.api.onCollide) { try { script.api.onCollide(obj, k); } catch(e){} }
                    removeActive(obj);
                },
                onEnd: function(obj, k){
                    if (script.api.onEnd) { try { script.api.onEnd(obj, k); } catch(e){} }
                    removeActive(obj);
                }
            }
        );

        _actives.push({ obj: spawned, mover: mover, kind: kind });
    }
}

// ===== Прискорення =====
function accelerateAll(){
    // оновити глобальну тривалість для нових спавнів
    _currentMoveDuration = Math.max(MIN_MOVE_DURATION_SEC, _currentMoveDuration * ACCEL_FACTOR);
    // прискорити активні
    for (var i = 0; i < _actives.length; i++){
        var a = _actives[i];
        if (a && a.mover) {
            a.mover.accelerate(ACCEL_FACTOR);
        }
    }
    print("⚡ speed up! new move duration = " + _currentMoveDuration.toFixed(2) + "s");
}

// ===== Публічний API =====


script.api.start = function(){
    if (_running) return;
    _running = true;

    // нова гра: скинути стани
    _lives = 3;
    _score = 0;
    _currentMoveDuration = BASE_MOVE_DURATION_SEC;
    updateHUD();

    // спавн-таймер
    if (!_timer) { _timer = script.createEvent("DelayedCallbackEvent"); }
    if (!_timerBound) {
        _timer.bind(function(){
            if (!_running) return;
            spawnWave();
            _timer.reset(SPAWN_INTERVAL_SEC);
        });
        _timerBound = true;
    }
    spawnWave();
    _timer.reset(SPAWN_INTERVAL_SEC);

    // таймер очок (+1/с)
    if (!_scoreTimer) {
        _scoreTimer = script.createEvent("DelayedCallbackEvent");
        _scoreTimer.bind(function(){
            if (!_running) return;
            _score += 1;
            updateHUD();
            _scoreTimer.reset(1.0);
        });
    }
    _scoreTimer.reset(1.0);

    // таймер прискорення
    if (!_speedTimer) {
        _speedTimer = script.createEvent("DelayedCallbackEvent");
        _speedTimer.bind(function(){
            if (!_running) return;
            accelerateAll();
            _speedTimer.reset(ACCEL_INTERVAL_SEC);
        });
    }
    _speedTimer.reset(ACCEL_INTERVAL_SEC);

    if (script.api.onStart) { try { script.api.onStart(); } catch(e){} }
};

script.api.stop = function(){
    _running = false;

    if (_timer)      _timer.enabled = false;
    if (_scoreTimer) _scoreTimer.enabled = false;
    if (_speedTimer) _speedTimer.enabled = false;

    // прибрати все активне
    for (var i = _actives.length - 1; i >= 0; i--) {
        var a = _actives[i];
        try { if (a.mover) a.mover.stop(); } catch(e){}
        try { if (a.obj) a.obj.destroy(); } catch(e){}
    }
    _actives = [];

    if (script.api.onStop) { try { script.api.onStop(); } catch(e){} }
};

// --- helper: безпечне очищення spawnPool ---
function clearSpawnPool() {
    if (!script.spawnPool) return;
    for (var i = script.spawnPool.getChildrenCount() - 1; i >= 0; i--) {
        var ch = script.spawnPool.getChild(i);
        try { if (ch) ch.destroy(); } catch(e){}
    }
}

// --- RESTART API ---
script.api.restart = function() {
    // 1) повна зупинка
    script.api.stop();

    // 2) скинути внутрішні стани/таймери й HUD
    _lives = 3;
    _score = 0;
    _currentMoveDuration = BASE_MOVE_DURATION_SEC;
    updateHUD();

    // 3) почистити пул на всяк випадок
    clearSpawnPool();

    // 4) повернути персонажа у центр по X (зафіксувавши Y/Z)
    if (script.character) {
        var t = script.character.getTransform();
        var p = t.getWorldPosition();
        t.setWorldPosition(new vec3(0.0, p.y, p.z)); // центрова смуга
    }

    // 5) перезібрати таймери начисто (щоб не залишались disabled події)
    _timer = null;
    _scoreTimer = null;
    _speedTimer = null;
    _timerBound = false;

    // 6) старт заново
    script.api.start();
};
script.api.start();