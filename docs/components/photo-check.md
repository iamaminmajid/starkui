# Photo Check

For things an agent finds in a photo, such as damage on a delivery. The marks are on the photo itself. For values read from an invoice or form, use `document-check`. Installs two files: the screen, and `lib/photo-check.ts` with the rules. The rules file has no React in it, so your server can use the same one.

```tsx
const [review, setReview] = useState(emptyReview)

<PhotoCheck
  title="Delivery 4417, dock 2"
  width={1200}
  height={900}
  marks={[
    { id: "hole", label: "Hole", area: { x: 0.53, y: 0.65, width: 0.12, height: 0.13 }, detail: "In the lower right box." },
    { id: "tape", label: "Torn tape", area: { x: 0.59, y: 0.44, width: 0.05, height: 0.06 }, doubt: "It could also be light on the tape." },
  ]}
  looked={[{ x: 0, y: 0, width: 0.73, height: 1 }]}
  unclear={[{ id: "shelf", area: { x: 0, y: 0.3, width: 0.2, height: 0.7 }, reason: "dark" }]}
  suggestions={["Hole", "Crushed corner", "Wet cardboard"]}
  review={review}
  onReviewChange={setReview}
>
  <img src={photo} alt="Four boxes on a pallet" />
</PhotoCheck>
```

- **Send `looked` honestly.** List every part you gave the model, such as each crop. Everything else gets stripes and counts as not looked at. Without any areas, the whole photo does. It only shows what you report, so it can't notice a part the model was given but ignored.
- `unclear` is for parts that are too `dark` or `blurred` to make out. Ask the model for them, or measure them yourself.
- **Every mark counts as not checked until a person decides**, also without a `doubt`. A mark inside a part the agent could not see gets a doubt by itself.
- Places are fractions of the photo from 0 to 1, from its top left corner. A mark with other numbers, such as pixels, stays in the count and says that its place is unknown.
- Use `checkedMarks(marks, review)` for what happens next. It leaves out marks that were removed or not checked. Wait until `openItems({ marks, looked, unclear }, review)` is empty, and check that on your server too.
- `review` keeps the person's changes apart from what the agent found, so you can see later what it got wrong or missed.
- Marks can be drawn with the mouse or a finger. With the keyboard, arrow keys move the box, Shift with arrow keys resizes it, and Enter goes to the name.
- Brighten only changes how the photo looks on this screen. It can't bring back what the camera did not record.
- While the agent works, set `looking` and add `looked` areas and marks as they come in. Set it to false when the agent stops, also when it fails.
