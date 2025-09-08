//@input Asset.ObjectPrefab[] obstacles   // ⬅️ змінили тип
//@input Asset.ObjectPrefab[] bonuses    // ⬅️ змінили тип
//@input SceneObject[] startPoints
//@input SceneObject[] endPoints
//@input SceneObject character
//@input SceneObject spawnPool

const MOVE_DURATION_SEC = 10.0;
const USE_PERIODIC_SPAWN = false;
const PERIOD_SEC = 1.5;

const obstaclesSpawnSetup = [
    new vec3(0, 1, 2), new vec3(0, 2, 1), new vec3(1, 0, 2), new vec3(1, 2, 0),
    new vec3(2, 0, 1), new vec3(2, 1, 0), new vec3(1, 2, 1), new vec3(1, 1, 2),
    new vec3(2, 1, 1), new vec3(0, 0, 2), new vec3(0, 2, 0), new vec3(2, 0, 0),
    new vec3(1, 0, 1), new vec3(1, 1, 0), new vec3(0, 1, 1), new vec3(0, 0, 0)
];

function pickRandom(arr){ if(!arr || arr.length===0) return null; return arr[Math.floor(Math.random()*arr.length)]; }
function asWorldPos(so){ return so.getTransform().getWorldPosition(); }

// ✅ Єдиний підтримуваний на рантаймі спосіб створення — instantiate() з Prefab
function spawnUnder(parent, prefab) {
    if (!prefab || typeof prefab.instantiate !== "function") {
        print("❌ Джерело не є Prefab-ом (Asset.ObjectPrefab). Переконайся, що тип інпутів змінено.");
        return null;
    }
    var inst = prefab.instantiate(parent);
    if (!inst) { print("❌ instantiate повернув null"); return null; }
    inst.enabled = true; // про всяк випадок
    return inst;
}

class LinearMover {
    constructor(sceneObj, startWorld, endWorld, durationSec, onDone) {
        this.obj = sceneObj;
        this.start = startWorld;
        this.end = endWorld;
        this.duration = Math.max(0.0001, durationSec);
        this.elapsed = 0.0;
        this.onDone = onDone || function(){};
        this._evt = script.createEvent("UpdateEvent");
        this._evt.bind((ev) => {
            const dt = ev.getDeltaTime();
            this.elapsed += dt;
            var t = this.elapsed / this.duration;
            if (t > 1.0) t = 1.0;
            var p = vec3.lerp(this.start, this.end, t);
            this.obj.getTransform().setWorldPosition(p);
            if (t >= 1.0) {
                this._evt.enabled = false;
                this.onDone(this.obj);
            }
        });
    }
}

function generateObjectsOnce() {
    if (!script.spawnPool) { print("spawnPool не заданий"); return; }
    if (!script.startPoints || !script.endPoints || script.startPoints.length === 0 || script.endPoints.length === 0) {
        print("Start/End points не задані"); return;
    }

    var before = script.spawnPool.getChildrenCount();
    print("children before: " + before);

    var pattern = pickRandom(obstaclesSpawnSetup);
    if (!pattern) { print("Немає шаблонів для генерації"); return; }

    var lanes = Math.min(3, script.startPoints.length, script.endPoints.length);

    for (var i = 0; i < lanes; i++) {
        var laneType = (i === 0 ? pattern.x : (i === 1 ? pattern.y : pattern.z));
        if (laneType === 0) { continue; }

        var sourceArray = (laneType === 1) ? script.obstacles : script.bonuses;
        var prefab = pickRandom(sourceArray);
        if (!prefab) { continue; }

        var spawned = spawnUnder(script.spawnPool, prefab);
        if (!spawned) { continue; }

        var startWorld = asWorldPos(script.startPoints[i]);
        var endWorld   = asWorldPos(script.endPoints[i]);

        spawned.getTransform().setWorldPosition(startWorld);
        new LinearMover(spawned, startWorld, endWorld, MOVE_DURATION_SEC);
    }

    var after = script.spawnPool.getChildrenCount();
    print("children after: " + after);
}

generateObjectsOnce();

if (USE_PERIODIC_SPAWN) {
    var spawnTimer = script.createEvent("DelayedCallbackEvent");
    spawnTimer.bind(function(){
        generateObjectsOnce();
        spawnTimer.reset(PERIOD_SEC);
    });
    spawnTimer.reset(PERIOD_SEC);
}
