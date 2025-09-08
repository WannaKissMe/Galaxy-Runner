//@input Component.ScriptComponent objectGenerator
//@input SceneObject characterController

//@input SceneObject restartButton
//@input SceneObject playButton

//@input Component.AnimationPlayer characterIdle
//@input Component.AnimationPlayer characterRun

script.restartButton.enabled = false

function onRestart(){
    script.objectGenerator.api.restart()
}

function onPlay(){
    script.characterIdle.stopAll()
    script.characterRun.playAll()
    script.objectGenerator.api.start()
    script.playButton.enabled = false
    script.restartButton.enabled = true

}


script.onRestart = onRestart
script.onPlay = onPlay


global.touchSystem.touchBlocking = true;

global.touchSystem.enableTouchBlockingException("TouchTypeSwipe", false);