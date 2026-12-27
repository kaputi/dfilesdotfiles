import app from "ags/gtk4/app"
import SpotifyPopup from "./widget/SpotifyPopup"
import AudioPanel from "./widget/AudioPanel"
import PhoneSpeaker from "./widget/PhoneSpeaker"

const POPUPS = ["spotify-popup", "audio-panel", "phone-speaker"]

app.start({
    instanceName: "ags",
    css: "./style.css",
    requestHandler(args, response) {
        if (args[0] === "toggle") {
            const name = args[1]
            const mon = args[2] !== undefined ? parseInt(args[2], 10) : -1
            for (const popup of POPUPS) {
                const win = app.get_window(popup)
                if (!win) continue
                if (popup === name) {
                    if (mon >= 0) win.monitor = mon
                    win.visible = !win.visible
                } else {
                    win.visible = false
                }
            }
            response("ok")
        } else {
            response("unknown command")
        }
    },
    main() {
        SpotifyPopup()
        AudioPanel()
        PhoneSpeaker()
    },
})
