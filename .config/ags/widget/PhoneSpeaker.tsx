import app from "ags/gtk4/app"
import { Astal, Gdk, Gtk } from "ags/gtk4"
import { Accessor, createComputed, createState, For } from "ags"
import { execAsync } from "ags/process"
import { interval } from "ags/time"

// Panel for ,btspeaker, opened from the Waybar icon. Written for guests: plain words, no jargon.

type Phone = { mac: string; name: string; connected: boolean }
type Speaker = { on: boolean; available: boolean; pc: string; discoverable: boolean; phones: Phone[] }

const [speaker, setSpeaker] = createState<Speaker>({ on: false, available: true, pc: "", discoverable: false, phones: [] })
const [error, setError] = createState("")
const [pairing, setPairing] = createState(false)
const [joined, setJoined] = createState("") // phone that connected while the pairing steps were open
const [expired, setExpired] = createState(false) // the 3 minutes to find this PC ran out

const FAILED: Record<string, string> = {
    on: "Couldn't turn on for every phone. Try again.",
    off: "Couldn't turn off for every phone. Try again.",
    pair: "Couldn't get ready for a new phone. Try again.",
}

// With Bluetooth down, the status line already says what is wrong.
const shownError = createComputed(() => (speaker().available ? error() : ""))

let pending = 0 // changes running or waiting: skip refreshes meanwhile, so the switch doesn't jump back
let lastChange: Promise<void> = Promise.resolve()
let changes = 0 // counts changes, to spot a refresh that started before one and would show the old state
let connectedBefore = new Set<string>()

const connectedMacs = (s: Speaker) => s.phones.filter(p => p.connected).map(p => p.mac)

async function refresh() {
    if (pending > 0) return
    const startedAt = changes
    let next: Speaker
    try {
        next = JSON.parse(await execAsync([",btspeaker", "json"]))
    } catch (e) {
        console.error(e)
        setSpeaker({ ...speaker.peek(), available: false })
        return
    }
    if (changes !== startedAt) return
    setSpeaker(next)
    if (!pairing.peek() || joined.peek() !== "") return

    const phone = next.phones.find(p => p.connected && !connectedBefore.has(p.mac))
    if (phone) {
        setJoined(phone.name)
        change("pair", "stop") // it's in, so stop being visible
    } else {
        connectedBefore = new Set(connectedMacs(next)) // one that left may come back
        setExpired(!next.discoverable)
    }
}

// Changes run in the order they were clicked. "off" can take 2 seconds, so clicks can arrive faster than they finish.
function change(...args: string[]) {
    pending++
    changes++
    lastChange = lastChange.then(async () => {
        setError("")
        try {
            await execAsync([",btspeaker", ...args])
        } catch (e) {
            console.error(e) // names the phone and its address: too technical for the panel
            setError(FAILED[args[0]])
        }
        pending--
        await refresh()
    })
}

function startPairing() {
    connectedBefore = new Set(connectedMacs(speaker.peek()))
    setJoined("")
    setExpired(false)
    setPairing(true)
    change("pair")
}

function stopPairing() {
    setPairing(false)
    // Not based on speaker.discoverable: that can be a second old, and a quick click would leave this PC visible.
    if (joined.peek() === "" && !expired.peek()) change("pair", "stop")
}

// Same icons as the Waybar one (waybar-btspeaker). A parrot, because it repeats what the phone plays.
const ICONS = { off: "🦜", on: "🦜", connected: "🦜<span color='#a3be8c'>󰎇</span>" }
// Phone instead of the parrot (also swap it in style.css):
// const ICONS = { off: "󰥐", on: "󰄜", connected: "󰥒" }

function look(s: Speaker): [string, string] {
    if (!s.available) return ["󰂲", "down"]
    if (s.phones.some(p => p.connected)) return [ICONS.connected, "connected"]
    return s.on ? [ICONS.on, "on"] : [ICONS.off, "off"]
}

function Header() {
    return (
        <box spacing={10}>
            <label cssClasses={speaker.as(s => ["speaker-icon", look(s)[1]])} label={speaker.as(s => look(s)[0])} useMarkup={true} />
            <label cssClasses={["speaker-title"]} label="Phone speaker" xalign={0} hexpand={true} />
            <switch
                valign={Gtk.Align.CENTER}
                active={speaker.as(s => s.on)}
                sensitive={speaker.as(s => s.available)}
                $={(self) => {
                    self.connect("state-set", (_: Gtk.Switch, on: boolean) => {
                        const s = speaker.peek()
                        if (on !== s.on) {
                            setSpeaker({ ...s, on })
                            change(on ? "on" : "off")
                        }
                        return false
                    })
                }}
            />
        </box>
    )
}

function Status() {
    const message = speaker.as(s => {
        if (!s.available) return "Bluetooth is turned off or not answering"
        if (!s.on) return connectedMacs(s).length === 0 ? "Phones can't connect right now" : ""
        return s.phones.length === 0 ? "No phones added yet" : ""
    })
    // While off, only a phone that failed to disconnect is worth showing.
    const phones = speaker.as(s => (s.available ? s.phones.filter(p => s.on || p.connected) : []))

    return (
        <box orientation={Gtk.Orientation.VERTICAL} spacing={8}>
            <label cssClasses={["speaker-hint"]} label={message} visible={message.as(m => m !== "")} xalign={0} />
            <For each={phones} id={(p: Phone) => `${p.mac} ${p.connected}`}>
                {(p: Phone) => (
                    <box orientation={Gtk.Orientation.VERTICAL}>
                        <label cssClasses={["phone-name"]} label={p.name} xalign={0} ellipsize={3} maxWidthChars={28} />
                        <label
                            cssClasses={p.connected ? ["phone-state", "connected"] : ["phone-state"]}
                            label={p.connected ? "Connected" : "Not connected"}
                            xalign={0}
                        />
                    </box>
                )}
            </For>
        </box>
    )
}

function MenuButton({ label, onClicked, needsBluetooth }: { label: string; onClicked: () => void; needsBluetooth?: boolean }) {
    return (
        <button
            cssClasses={["menu-btn"]}
            onClicked={onClicked}
            hexpand={true}
            sensitive={needsBluetooth ? speaker.as(s => s.available) : true}
        >
            <label label={label} xalign={0} />
        </button>
    )
}

function Step({ n, text }: { n: number; text: string | Accessor<string> }) {
    return (
        <box spacing={10}>
            <label cssClasses={["step-number"]} label={`${n}`} valign={Gtk.Align.START} />
            <label cssClasses={["step-text"]} label={text} useMarkup={true} wrap={true} maxWidthChars={30} xalign={0} hexpand={true} />
        </box>
    )
}

function PairingSteps() {
    return (
        <box orientation={Gtk.Orientation.VERTICAL} spacing={12}>
            <box orientation={Gtk.Orientation.VERTICAL} spacing={12} visible={joined.as(name => name === "")}>
                <Step n={1} text="On your phone, open <b>Bluetooth settings</b>" />
                <Step n={2} text={speaker.as(s => `Tap <b>${s.pc || "this PC"}</b> in the list`)} />
                {/* swaync always shows messages on DP-2 */}
                <Step n={3} text="If the codes match, press <b>Confirm</b> in the message at the top of the right-hand screen" />
                <label
                    cssClasses={["speaker-hint"]}
                    label={expired.as(e => (e ? "Time ran out, so phones can't find this PC anymore" : "Waiting for your phone..."))}
                    wrap={true}
                    maxWidthChars={34}
                    xalign={0}
                />
                <box visible={expired}>
                    <MenuButton label="Try again" onClicked={startPairing} needsBluetooth={true} />
                </box>
            </box>
            <label
                cssClasses={["phone-state", "connected"]}
                label={joined.as(name => `${name} is connected. Play something!`)}
                visible={joined.as(name => name !== "")}
                wrap={true}
                maxWidthChars={30}
                xalign={0}
            />
        </box>
    )
}

export default function PhoneSpeaker() {
    return (
        <window
            name="phone-speaker"
            application={app}
            monitor={0}
            visible={false}
            layer={Astal.Layer.OVERLAY}
            anchor={Astal.WindowAnchor.TOP | Astal.WindowAnchor.BOTTOM | Astal.WindowAnchor.LEFT | Astal.WindowAnchor.RIGHT}
            keymode={Astal.Keymode.EXCLUSIVE}
            $={(self) => {
                const key = new Gtk.EventControllerKey()
                key.connect("key-pressed", () => {
                    // Super, Shift etc. are the start of a shortcut, like taking a screenshot of this panel.
                    if ((key.get_current_event() as Gdk.KeyEvent | null)?.is_modifier()) return false
                    self.visible = false
                    return false
                })
                self.add_controller(key)

                const click = new Gtk.GestureClick()
                click.connect("released", () => {
                    self.visible = false
                })
                self.add_controller(click)

                // Ask Bluetooth only while the panel is open.
                let timer: ReturnType<typeof interval> | null = null
                self.connect("notify::visible", () => {
                    timer?.cancel()
                    timer = null
                    if (self.visible) {
                        setError("")
                        timer = interval(1000, refresh)
                    } else {
                        setPairing(false)
                    }
                })
            }}
        >
            <box halign={Gtk.Align.END} valign={Gtk.Align.START} marginTop={30} marginEnd={8}>
                <box
                    cssClasses={["speaker-content"]}
                    orientation={Gtk.Orientation.VERTICAL}
                    spacing={12}
                    $={(self) => {
                        // Clicking on plain text inside the panel shouldn't close it. Claim on release, not on
                        // press: claiming on press cancels the click for the switch and the buttons.
                        const click = new Gtk.GestureClick()
                        click.connect("released", () => click.set_state(Gtk.EventSequenceState.CLAIMED))
                        self.add_controller(click)
                    }}
                >
                    <Header />
                    <box visible={pairing.as(p => !p)}>
                        <Status />
                    </box>
                    <box visible={pairing}>
                        <PairingSteps />
                    </box>
                    <label cssClasses={["speaker-error"]} label={shownError} visible={shownError.as(e => e !== "")} wrap={true} maxWidthChars={34} xalign={0} />
                    <box cssClasses={["divider"]} />
                    <box orientation={Gtk.Orientation.VERTICAL} spacing={4} visible={pairing.as(p => !p)}>
                        <MenuButton label="Connect a new phone" onClicked={startPairing} needsBluetooth={true} />
                        <MenuButton
                            label="Other devices..."
                            onClicked={() => {
                                const win = app.get_window("phone-speaker")
                                if (win) win.visible = false
                                execAsync(["blueman-manager"]).catch(console.error)
                            }}
                        />
                    </box>
                    <box visible={pairing}>
                        <MenuButton label="Back" onClicked={stopPairing} />
                    </box>
                </box>
            </box>
        </window>
    )
}
