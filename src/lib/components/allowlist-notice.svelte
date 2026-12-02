<script lang="ts">
    import UserRoundCheckIcon from "@lucide/svelte/icons/user-round-check"
    import * as Alert from "#lib/components/ui/alert/index.js"
    import { m } from "#lib/paraglide/messages.js"

    /** Said before every sign-in: Spotify only lets accounts on the app's allowlist in. */
</script>

<Alert.Root variant="warning">
    <UserRoundCheckIcon />
    <Alert.Title>{m.signin_allowlist_title()}</Alert.Title>
    <Alert.Description>{m.signin_allowlist_hint()}</Alert.Description>
</Alert.Root>
