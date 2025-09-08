//@input Component.ScriptComponent objectGenerator

function onRestart(){
    print("restarted")
}

function onPlay(){
    print("play")
}


script.onRestart = onRestart
script.onPlay = onPlay