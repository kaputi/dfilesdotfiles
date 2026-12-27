import app from "ags/gtk4/app"
import { Astal, Gtk } from "ags/gtk4"
import { createPoll } from "ags/time"
import { execAsync } from "ags/process"
import Gio from "gi://Gio"
import GLib from "gi://GLib"
import { formatTime } from "../lib/utils"

function spotifyCmd(cmd: string) {
    try {
        Gio.Subprocess.new(
            ["playerctl", "--player=spotify", cmd],
            Gio.SubprocessFlags.NONE,
        )
    } catch { /* ignore */ }
}

const ART_PATH = GLib.get_user_cache_dir() + "/ags-spotify-art.jpg"

const SPOTIFY_CMD = "playerctl --player=spotify metadata --format '{{status}}|{{artist}}|{{title}}|{{album}}|{{mpris:artUrl}}|{{position}}|{{mpris:length}}'"

export default function SpotifyPopup() {
    const raw = createPoll("", 1000, SPOTIFY_CMD)

    const title = raw.as((r: string) => r ? (r.split("|")[2] || "Unknown") : "Not playing")
    const artist = raw.as((r: string) => r ? (r.split("|")[1] || "Unknown") : "")
    const album = raw.as((r: string) => r ? (r.split("|")[3] || "") : "")
    const playIcon = raw.as((r: string) => r && r.startsWith("Playing") ? "󰏤" : "󰐊")
    const progress = raw.as((r: string) => {
        if (!r) return 0
        const parts = r.split("|")
        const pos = parseFloat(parts[5] || "0")
        const len = parseFloat(parts[6] || "0")
        return len > 0 ? Math.min(1, pos / len) : 0
    })
    const posLabel = raw.as((r: string) => {
        if (!r) return "0:00"
        return formatTime(parseFloat(r.split("|")[5] || "0") / 1_000_000)
    })
    const lenLabel = raw.as((r: string) => {
        if (!r) return "0:00"
        return formatTime(parseFloat(r.split("|")[6] || "0") / 1_000_000)
    })

    let picture: Gtk.Picture | null = null
    let lastArtUrl = ""

    return (
        <window
            name="spotify-popup"
            application={app}
            monitor={1}
            visible={false}
            layer={Astal.Layer.OVERLAY}
            anchor={Astal.WindowAnchor.TOP | Astal.WindowAnchor.BOTTOM | Astal.WindowAnchor.LEFT | Astal.WindowAnchor.RIGHT}
            keymode={Astal.Keymode.EXCLUSIVE}
            $={(self) => {
                const key = new Gtk.EventControllerKey()
                key.connect("key-pressed", () => {
                    self.visible = false
                })
                self.add_controller(key)

                const click = new Gtk.GestureClick()
                click.connect("released", () => {
                    self.visible = false
                })
                self.add_controller(click)
            }}
        >
            <box halign={Gtk.Align.END} valign={Gtk.Align.START} marginTop={30} marginEnd={8}>
            <box cssClasses={["spotify-content"]} orientation={Gtk.Orientation.VERTICAL} spacing={10}>
                <box orientation={Gtk.Orientation.HORIZONTAL} spacing={12}>
                    <box
                        cssClasses={["album-art"]}
                        widthRequest={100}
                        heightRequest={100}
                        hexpand={false}
                        vexpand={false}
                        overflow={Gtk.Overflow.HIDDEN}
                    >
                        <Gtk.Picture
                            contentFit={Gtk.ContentFit.COVER}
                            canShrink={true}
                            hexpand={true}
                            vexpand={true}
                            $={(self) => {
                                picture = self
                                setInterval(() => {
                                    const r = raw.peek()
                                    if (!r) return
                                    const artUrl = r.split("|")[4] || ""
                                    if (!artUrl || artUrl === lastArtUrl) return
                                    lastArtUrl = artUrl

                                    execAsync(`magick '${artUrl}' -resize 100x100 '${ART_PATH}'`)
                                        .then(() => {
                                            if (lastArtUrl === artUrl) {
                                                self.file = Gio.File.new_for_path(ART_PATH)
                                            }
                                        })
                                        .catch(() => {})
                                }, 2000)
                            }}
                        />
                    </box>
                    <box orientation={Gtk.Orientation.VERTICAL} spacing={4} valign={Gtk.Align.CENTER} hexpand={true}>
                        <label cssClasses={["track-title"]} label={title} xalign={0} ellipsize={3} maxWidthChars={24} />
                        <label cssClasses={["track-artist"]} label={artist} xalign={0} ellipsize={3} maxWidthChars={24} />
                        <label cssClasses={["track-album"]} label={album} xalign={0} ellipsize={3} maxWidthChars={24} />
                    </box>
                </box>

                <levelbar
                    cssClasses={["progress-bar"]}
                    value={progress}
                    minValue={0}
                    maxValue={1}
                    hexpand={true}
                />

                <box orientation={Gtk.Orientation.HORIZONTAL}>
                    <label cssClasses={["time-label"]} label={posLabel} xalign={0} />
                    <box hexpand={true} />
                    <label cssClasses={["time-label"]} label={lenLabel} xalign={1} />
                </box>

                <box orientation={Gtk.Orientation.HORIZONTAL} halign={Gtk.Align.CENTER} spacing={16}>
                    <button cssClasses={["control-btn"]} onClicked={() => spotifyCmd("previous")}>
                        <label label="󰒮" />
                    </button>
                    <button cssClasses={["control-btn", "play-btn"]} onClicked={() => spotifyCmd("play-pause")}>
                        <label label={playIcon} />
                    </button>
                    <button cssClasses={["control-btn"]} onClicked={() => spotifyCmd("next")}>
                        <label label="󰒭" />
                    </button>
                </box>
            </box>
            </box>
        </window>
    )
}
