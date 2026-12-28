# Moving from 1.x to 2.0

Version 2 builds its components on [Base UI](https://base-ui.com) instead of Radix.

If your app uses `ChatPanel`, `ChatProvider`, the hooks and the config, there is nothing to change. The look, the options, the texts and the CSS variables are the same.

The rest of this page is for apps that import the building blocks, such as `Button`, `Dialog`, `DropdownMenu` or `Select`. TypeScript reports most of these changes. It does not report the ones in the second section.

## 1. Changes TypeScript reports

| Before | Now |
| --- | --- |
| `<DialogTrigger asChild><Button>Open</Button></DialogTrigger>` | `<DialogTrigger render={<Button />}>Open</DialogTrigger>` |
| `<Button asChild><a href="/x">Go</a></Button>` | `<a href="/x" className={buttonVariants()}>Go</a>` |
| `<TooltipProvider delayDuration={200}>` | `<TooltipProvider delay={200}>` |
| `<SelectContent position="item-aligned">` | `<SelectContent alignItemWithTrigger>` |
| `<Checkbox checked="indeterminate">` | `<Checkbox indeterminate>` |
| `<DropdownMenuItem onSelect={…}>` | `onClick`, and `closeOnClick={false}` to keep the menu open |
| `<PopoverAnchor>` | `<PopoverContent anchor={ref}>` |
| `onEscapeKeyDown`, `onPointerDownOutside`, `onInteractOutside` | `onOpenChange={(open, details) => …}` on the root: read `details.reason`, and call `details.cancel()` to stay open |
| `onOpenAutoFocus`, `onCloseAutoFocus` | `initialFocus`, `finalFocus` on the content |
| `<Separator decorative>`, `<ScrollArea type="…">` | Remove the prop |

`onValueChange` of `Select` can now receive `null`. The contents of menus, popovers, tooltips and selects take `side`, `sideOffset`, `align` and `alignOffset`. Other positioning props, such as `collisionPadding`, are not passed on.

## 2. Changes TypeScript does not report

- **Labels need a group.** `DropdownMenuLabel` outside a `DropdownMenuGroup`, or `SelectLabel` outside a `SelectGroup`, throws an error.
- **Select texts.** Give `Select` its `items`, as `{ value, label }[]` or `Record<value, label>`. Without them the closed select shows the value, not the label.
- **Buttons do not submit.** `Button` is `type="button"` by default. Add `type="submit"` to the ones that send a form.
- **Your own classes.** Change `data-[state=open]:` to `data-[open]:`, `data-[state=closed]:` to `data-[closed]:`, `data-[state=checked]:` to `data-[checked]:`, `data-[state=unchecked]:` to `data-[unchecked]:` and `data-[state=active]:` to `data-[active]:`. On triggers, use `data-[popup-open]:`, or `data-[panel-open]:` for `CollapsibleTrigger`. `--radix-*` variables are now `--anchor-width`, `--available-height` and `--transform-origin`.
- **Checkbox and Switch** render a `span`, not a `button`. Use `data-[disabled]:` instead of `disabled:`.
- **`DropdownMenuCheckboxItem`** keeps the menu open when it is clicked. Add `closeOnClick` to close it.
- **Tooltips** are visual only. Give the trigger an `aria-label`, or an `aria-description` if the tooltip adds information.
- **`Separator`** is always announced as a separator. Use a plain `div` for a decorative line.

## 3. Your app still uses Radix

Both can live in the same app. The page then loads both libraries.
