/**
 * Collapsible: one panel shown and hidden by its trigger (ui-sdk's Collapsible in the nova look).
 * The trigger renders a button and takes `variant` and `size` like Button (default 'ghost'); a
 * chevron inside it turns with the root's `data-open` (`group-data-open/collapsible:rotate-180`).
 * The panel animates its height and is unmounted while closed.
 *
 * Root props: `open` (bindable), `defaultOpen`, `onOpenChange`, `disabled`. Panel props:
 * `keepMounted`, `hiddenUntilFound`.
 *
 *     <Collapsible.Root>
 *         <Collapsible.Trigger>Details <ChevronDownIcon /></Collapsible.Trigger>
 *         <Collapsible.Panel>…</Collapsible.Panel>
 *     </Collapsible.Root>
 */
import Root from "./collapsible.svelte"
import Panel from "./collapsible-panel.svelte"
import Trigger from "./collapsible-trigger.svelte"

export { Root, Trigger, Panel }
