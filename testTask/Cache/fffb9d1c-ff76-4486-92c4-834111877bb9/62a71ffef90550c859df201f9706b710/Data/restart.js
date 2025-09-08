//@input Component.ScriptComponent main
var onTap = script.createEvent("TapEvent")
onTap.bind(function(){
    script.main.onRestart()
})
