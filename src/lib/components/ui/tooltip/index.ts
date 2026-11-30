/**
 * Tooltip: a short plain-text hint on hover and keyboard focus (ui-sdk's Tooltip in the nova look).
 * Tooltips group without a provider (the next one opens at once). On touch a tap only presses the
 * trigger and the tooltip stays closed, so never hide anything important in one; for an info
 * button whose only job is the tip use `<Tooltip.Root toggleable>`. Anything interactive belongs
 * in a Popover.
 *
 * Root props: `delay` (600), `closeDelay`, `disabled`, `toggleable`, `closeOnPress`, `type`
 * ('label' | 'description'), `open`, `onOpenChange`. Content props: `side` ('top'), `align`,
 * `sideOffset` (4). Trigger: a button; takes `variant` and `size` like Button, plus
 * `focusableWhenDisabled` (with `disabled` it keeps aria-disabled, focus and hover, presses do nothing) and
 * `ondisabledpress`, called when such a soft-disabled trigger is pressed: on touch nothing opens
 * the tooltip, so show the same text as a toast there.
 *
 * (a) Icon button (the tooltip names it; with an aria-label it only describes, add type="label"):
 *     <Tooltip.Root type="label">
 *         <Tooltip.Trigger variant="outline" size="icon" aria-label="Copy" onclick={copy}><CopyIcon /></Tooltip.Trigger>
 *         <Tooltip.Content>Copy</Tooltip.Content>
 *     </Tooltip.Root>
 *
 * (b) Disabled button that explains why (tooltip only while blocked):
 *     <Tooltip.Root disabled={!blocked}>
 *         <Tooltip.Trigger disabled={blocked} focusableWhenDisabled onclick={publish}>Publish</Tooltip.Trigger>
 *         <Tooltip.Content>Add a title first</Tooltip.Content>
 *     </Tooltip.Root>
 *
 * (c) Info button that also works on touch:
 *     <Tooltip.Root toggleable>
 *         <Tooltip.Trigger variant="ghost" size="icon-sm" aria-label="About storage"><InfoIcon /></Tooltip.Trigger>
 *         <Tooltip.Content>Files in the trash still use storage.</Tooltip.Content>
 *     </Tooltip.Root>
 */
import { Tooltip as Root } from "@ui-sdk/svelte/tooltip"
import Content from "./tooltip-content.svelte"
import Trigger from "./tooltip-trigger.svelte"

export { Root, Trigger, Content }
