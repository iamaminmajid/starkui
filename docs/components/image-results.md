# Image Results

For pictures an AI makes. Each one has its place and real shape from the start, so nothing moves when it arrives. Installs two files: the screen, and `lib/image-results.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
<ImageResults
  title="Pictures for the lake guide"
  rounds={[
    {
      id: "r1",
      prompt: "A small rowing boat on a mountain lake at dawn",
      settings: [{ name: "Quality", value: "High" }, { name: "Shape", value: "3:2", asked: "16:9" }],
      images: [
        { id: "a", width: 1200, height: 800, status: "done", src: "/a.png", alt: "A brown boat on a still lake", settings: [{ name: "Seed", value: "411" }] },
        { id: "b", width: 1200, height: 800, status: "making", src: "/b-early.png", progress: 0.4 },
        { id: "c", width: 1200, height: 800, status: "blocked", reason: "The safety filter stopped it." },
      ],
    },
    {
      id: "r2",
      kind: "change",
      from: "a",
      prompt: "Paint the boat red",
      area: { x: 0.27, y: 0.74, width: 0.16, height: 0.13 },
      images: [{ id: "d", width: 1200, height: 800, status: "done", src: "/d.png" }],
    },
  ]}
  onVariations={(id) => makeMore(id)}
  onChangeImage={(id, { text, area }) => change(id, text, area)}
  onRetry={(id) => retry(id)}
  onStop={(roundId) => stop(roundId)}
/>
```

- **It doesn’t make pictures.** Your app asks the model and updates the rounds. Buttons only show for the functions you pass.
- **Send `width` and `height` before the picture is there.** They keep its place free. While it is being made, `src` can be an unfinished version, and each better one fades in over the last. Leave out `progress` if the model doesn’t report it.
- **Never replace a picture with a changed one.** Add a new round at the end, with `from`. That is how people get back to the earlier one, and the numbers stay the same.
- Keep failed and blocked pictures too, with a `reason` in plain words. Don’t send the `src` of a blocked picture. It isn’t shown, but anyone can read it in the page.
- **After a change to one part, it compares the rest with the picture before.** It says how much else changed, and shows where. It works on a small copy, so it misses faint or tiny differences. Pictures from another address need CORS headers. Without them it says that nobody checked.
- Put what your model can’t check in `unchecked`, such as “The words on the poster”. It shows in orange, also in the overview.
- Set `asked` on a setting when the model used something else. Without any settings, it says that the model did not report them.
- Write an `alt` that says what is really in the picture. Without one, a screen reader only hears what was asked for.
- The area is in fractions of the picture, from 0 to 1. Turn it into a mask on your server if your model needs one.
- **Keyboard.** Arrow keys go from picture to picture, and Escape goes back. While marking a part, arrow keys move the box, Shift and arrow keys resize it, and Enter goes to the text.
- For checking what an AI saw in a photo, use `photo-check`.
