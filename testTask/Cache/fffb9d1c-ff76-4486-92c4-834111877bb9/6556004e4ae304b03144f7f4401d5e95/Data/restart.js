//@input Component.ScriptComponent main
var onTap = script.createEvent("TapEvent")
onTap.bind(function(){
    print("qert")
    script.main.api.onRestart()
})
