/**
 * Popover: a small panel beside its trigger with interactive content (ui-sdk's Popover in the nova
 * look). It closes on Escape, an outside press or a Close part; focus returns to the trigger.
 * Use it where a Tooltip is not enough (it works on touch).
 *
 * Root props: `open` (bindable), `onOpenChange`, `modal`, `openOnHover`, `dismissible`.
 * Content props: `side`, `align` ('center'), `sideOffset` (4), `class` (default width w-72).
 * Trigger and Close render buttons and take `variant` and `size` like Button (default 'default').
 * Title (h2) names the panel, Description (p) describes it.
 *
 *     <Popover.Root>
 *         <Popover.Trigger variant="outline">Share</Popover.Trigger>
 *         <Popover.Content>
 *             <Popover.Title>Share this session</Popover.Title>
 *             <Popover.Description>Anyone with the link can join.</Popover.Description>
 *             <Popover.Close variant="outline">Done</Popover.Close>
 *         </Popover.Content>
 *     </Popover.Root>
 *
 * A disabled trigger that should stay focusable: `<Popover.Trigger disabled focusableWhenDisabled>`.
 */
import { Popover as Root } from '@ui-sdk/svelte/popover'
import Close from './popover-close.svelte'
import Content from './popover-content.svelte'
import Description from './popover-description.svelte'
import Title from './popover-title.svelte'
import Trigger from './popover-trigger.svelte'

export { Root, Trigger, Content, Title, Description, Close }
