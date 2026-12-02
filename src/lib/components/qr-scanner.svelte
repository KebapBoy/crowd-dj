<script lang="ts">
    import CameraIcon from "@lucide/svelte/icons/camera"
    import RefreshCwIcon from "@lucide/svelte/icons/refresh-cw"
    import ScanLineIcon from "@lucide/svelte/icons/scan-line"
    import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert"
    import { onMount } from "svelte"
    import ActionPanel from "#lib/components/action-panel.svelte"
    import { Button } from "#lib/components/ui/button/index.js"
    import { m } from "#lib/paraglide/messages.js"
    import { cn } from "#lib/utils.ts"

    /**
     * A camera preview in the page that reads a QR code, in the browser (the decoder comes with the
     * app and loads on first use). Until the camera runs, the preview holds the button that starts
     * it; when the browser already allows the camera, it starts by itself. `onresult` gets the
     * code's text once.
     */
    let { onresult, class: className }: { onresult: (text: string) => void; class?: string } =
        $props()

    /** Frames are read this often: quick enough to feel instant, light on a phone's battery. */
    const SCAN_MS = 150
    /** Frames are scaled down to this width or height: plenty for a code on a screen. */
    const SCAN_SIZE = 640

    let camera = $state<"idle" | "starting" | "scanning" | "unavailable">("idle")
    let video = $state<HTMLVideoElement>()
    let stopCamera: (() => void) | null = null

    async function start() {
        if (camera === "starting" || camera === "scanning" || !video) return
        const element = video
        camera = "starting"
        let stopped = false
        let stream: MediaStream | null = null
        let timer: ReturnType<typeof setTimeout> | undefined
        const stop = () => {
            stopped = true
            clearTimeout(timer)
            for (const track of stream?.getTracks() ?? []) track.stop()
            stream = null
            element.srcObject = null
        }
        stopCamera = stop
        try {
            const [{ default: jsQR }, media] = await Promise.all([
                import("jsqr"),
                navigator.mediaDevices.getUserMedia({
                    video: { facingMode: "environment" },
                    audio: false,
                }),
            ])
            stream = media
            if (stopped) return stop()
            element.srcObject = media
            await element.play()
            camera = "scanning"
            const canvas = document.createElement("canvas")
            const context = canvas.getContext("2d", { willReadFrequently: true })
            const scan = () => {
                if (stopped || !context) return
                const { videoWidth: width, videoHeight: height } = element
                if (width && height) {
                    const scale = Math.min(1, SCAN_SIZE / Math.max(width, height))
                    canvas.width = Math.round(width * scale)
                    canvas.height = Math.round(height * scale)
                    context.drawImage(element, 0, 0, canvas.width, canvas.height)
                    const image = context.getImageData(0, 0, canvas.width, canvas.height)
                    // The app's codes are dark on white, so inverted ones need no attempt
                    const code = jsQR(image.data, image.width, image.height, {
                        inversionAttempts: "dontInvert",
                    })
                    if (code?.data) {
                        stop()
                        camera = "idle"
                        onresult(code.data)
                        return
                    }
                }
                timer = setTimeout(scan, SCAN_MS)
            }
            scan()
        } catch {
            // No camera, no permission, or not a secure page
            stop()
            camera = "unavailable"
        }
    }

    onMount(() => {
        // Allowed before: no need to ask for a tap (not every browser can tell)
        navigator.permissions
            ?.query({ name: "camera" as PermissionName })
            .then((status) => {
                if (status.state === "granted") start()
            })
            .catch(() => {})
        return () => stopCamera?.()
    })
</script>

{#snippet preview()}
    <video
        bind:this={video}
        muted
        playsinline
        aria-label={m.scan_camera()}
        class={cn("size-full object-cover", camera !== "scanning" && "invisible")}
    ></video>
    {#if camera === "scanning"}
        <!-- Where to hold the code -->
        <div
            class="pointer-events-none absolute inset-[15%] rounded-lg border-2 border-white/80 shadow-[0_0_0_100vmax_rgb(0_0_0/0.25)]"
        ></div>
    {/if}
{/snippet}

<ActionPanel
    icon={camera === "unavailable" ? TriangleAlertIcon : ScanLineIcon}
    text={camera === "unavailable" ? m.scan_unavailable() : m.scan_intro()}
    failed={camera === "unavailable"}
    covered={camera === "scanning"}
    behind={preview}
    class={className}
>
    {#if camera === "unavailable"}
        <Button variant="outline" class="h-11 sm:h-9" onclick={start}>
            <RefreshCwIcon data-icon="inline-start" />
            {m.scan_retry()}
        </Button>
    {:else}
        <Button class="h-11 sm:h-9" disabled={camera === "starting"} onclick={start}>
            <CameraIcon data-icon="inline-start" />
            {m.scan_activate()}
        </Button>
    {/if}
</ActionPanel>
