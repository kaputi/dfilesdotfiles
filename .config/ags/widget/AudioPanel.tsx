import app from "ags/gtk4/app"
import { Astal, Gtk } from "ags/gtk4"
import { createBinding, For, With } from "ags"
import Wp from "gi://AstalWp"

function getAppIcon(name: string | null): string {
    if (!name) return "󰕾"
    const n = name.toLowerCase()
    if (n.includes("spotify")) return "󰓇"
    if (n.includes("brave") || n.includes("chrom")) return "󰊯"
    if (n.includes("firefox")) return "󰈹"
    if (n.includes("steam") || n.includes("game")) return "󰊗"
    if (n.includes("discord")) return "󰙯"
    return "󰕾"
}

function DevicePills({ audio }: { audio: Wp.Audio }) {
    const speakers = createBinding(audio, "speakers").as(s => s ?? [])

    return (
        <box cssClasses={["device-section"]} orientation={Gtk.Orientation.VERTICAL} spacing={6}>
            <label
                cssClasses={["section-label"]}
                label="OUTPUT DEVICE"
                xalign={0}
            />
            <box cssClasses={["device-pills"]} orientation={Gtk.Orientation.VERTICAL} spacing={6}>
                <For each={speakers}>
                    {(speaker: Wp.Endpoint) => (
                        <button
                            cssClasses={createBinding(speaker, "isDefault").as(active =>
                                active ? ["device-pill", "active"] : ["device-pill"]
                            )}
                            onClicked={() => { speaker.isDefault = true }}
                        >
                            <label label={createBinding(speaker, "description").as(d => d ?? "Unknown")} />
                        </button>
                    )}
                </For>
            </box>
        </box>
    )
}

function StreamRow({ stream }: { stream: Wp.Stream }) {
    const isMuted = createBinding(stream, "mute")
    const volume = createBinding(stream, "volume")

    const rowClasses = isMuted.as(m => m ? ["app-row", "muted"] : ["app-row"])
    const iconLabel = getAppIcon(stream.name ?? stream.description)
    const nameLabel = stream.description ?? stream.name ?? "Unknown"

    return (
        <box
            cssClasses={rowClasses}
            orientation={Gtk.Orientation.HORIZONTAL}
            spacing={8}
            hexpand={true}
        >
            <label cssClasses={["app-icon"]} label={iconLabel} xalign={0.5} />
            <label
                cssClasses={["app-name"]}
                label={nameLabel}
                xalign={0}
                ellipsize={3}
                maxWidthChars={18}
                hexpand={true}
            />
            <box
                cssClasses={["volume-bar-container"]}
                valign={Gtk.Align.CENTER}
                $={(self) => {
                    const drag = new Gtk.GestureDrag()
                    let startVol = 0
                    drag.connect("drag-begin", () => {
                        startVol = stream.volume
                    })
                    drag.connect("drag-update", (_: Gtk.GestureDrag, offsetX: number) => {
                        const width = self.get_width()
                        if (width <= 0) return
                        const delta = offsetX / width
                        stream.volume = Math.min(1, Math.max(0, startVol + delta))
                    })
                    self.add_controller(drag)
                }}
            >
                <levelbar
                    cssClasses={["volume-bar"]}
                    value={volume}
                    minValue={0}
                    maxValue={1}
                    hexpand={true}
                />
            </box>
            <label
                cssClasses={["volume-pct"]}
                label={volume.as(v => `${Math.round(v * 100)}%`)}
                xalign={1}
            />
        </box>
    )
}

function StreamsList({ audio }: { audio: Wp.Audio }) {
    const streams = createBinding(audio, "streams").as(s => s ?? [])

    return (
        <box cssClasses={["streams-section"]} orientation={Gtk.Orientation.VERTICAL} spacing={4}>
            <label
                cssClasses={["section-label"]}
                label="APPLICATIONS"
                xalign={0}
            />
            <box cssClasses={["stream-list"]} orientation={Gtk.Orientation.VERTICAL} spacing={2}>
                <With value={streams}>
                    {(list: Wp.Stream[]) =>
                        list.length === 0
                            ? <label cssClasses={["no-streams"]} label="No audio playing" xalign={0} />
                            : <box orientation={Gtk.Orientation.VERTICAL} spacing={2}>
                                <For each={streams}>
                                    {(stream: Wp.Stream) => <StreamRow stream={stream} />}
                                </For>
                              </box>
                    }
                </With>
            </box>
        </box>
    )
}

export default function AudioPanel() {
    const wp = Wp.get_default()
    const audio = wp?.audio

    const content = audio
        ? (
            <box cssClasses={["audio-content"]} orientation={Gtk.Orientation.VERTICAL} spacing={8}>
                <DevicePills audio={audio} />
                <box cssClasses={["divider"]} />
                <StreamsList audio={audio} />
            </box>
        )
        : (
            <box cssClasses={["audio-content"]} halign={Gtk.Align.CENTER} valign={Gtk.Align.CENTER}>
                <label cssClasses={["no-streams"]} label="WirePlumber unavailable" />
            </box>
        )

    return (
        <window
            name="audio-panel"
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
                {content}
            </box>
        </window>
    )
}
