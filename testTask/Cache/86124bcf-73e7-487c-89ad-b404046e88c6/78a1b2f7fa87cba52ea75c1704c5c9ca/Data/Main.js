//@input Component.ScriptComponent objectGenerator
//@input SceneObject characterController

//@input SceneObject restartButton
//@input SceneObject playButton
function onRestart(){
    print("restarted")
}

function onPlay(){
    script.objectGenerator.api.start()

}


script.onRestart = onRestart
script.onPlay = onPlay


global.touchSystem.touchBlocking = true;

global.touchSystem.enableTouchBlockingException("TouchTypeSwipe", false);