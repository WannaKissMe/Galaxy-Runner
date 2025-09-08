//@input Component.ScriptComponent objectGenerator
//@input SceneObject characterController

//@input SceneObject restartButton
//@input SceneObject playButton


script.restartButton.enabled = false

function onRestart(){
    script.objectGenerator.api.restart()
}

function onPlay(){
    script.objectGenerator.api.start()
    script.playButton.enabled = false
    script.restartButton.enabled = true

}


script.onRestart = onRestart
script.onPlay = onPlay


global.touchSystem.touchBlocking = true;

global.touchSystem.enableTouchBlockingException("TouchTypeSwipe", false);