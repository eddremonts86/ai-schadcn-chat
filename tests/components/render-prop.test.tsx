import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import {
  AttachmentTrigger,
  BubbleContent,
  Button,
  Marker,
  Select,
  SelectTrigger,
  SelectValue,
} from "../../src/components/index.js";

it.each([
  ["marker", Marker],
  ["bubble-content", BubbleContent],
  ["attachment-trigger", AttachmentTrigger],
])("%s renders as the element in `render`, with its slot, classes and children", (slot, Part) => {
  render(<Part render={<a href="/docs" />} className="mine">Docs</Part>);
  const link = screen.getByRole("link", { name: "Docs" });
  expect(link).toHaveAttribute("data-slot", slot);
  expect(link).toHaveAttribute("href", "/docs");
  expect(link).toHaveClass("mine");
  expect(link).not.toHaveAttribute("type");
});

it("Button passes its ref on and does not submit forms unless asked", () => {
  const ref = createRef<HTMLButtonElement>();
  render(<Button ref={ref}>Save</Button>);
  expect(ref.current).toBe(screen.getByRole("button", { name: "Save" }));
  expect(ref.current).toHaveAttribute("type", "button");
});

it("Select shows the label of its value when it gets `items`", () => {
  render(
    <Select items={[{ value: "en", label: "English" }]} defaultValue="en">
      <SelectTrigger aria-label="Language">
        <SelectValue />
      </SelectTrigger>
    </Select>,
  );
  expect(screen.getByRole("combobox", { name: "Language" })).toHaveTextContent(/^English/);
});
