# Add or correct a language

You don't need to know how to program. Each language is one file in this folder, such as `es.json` for Spanish. English is in the code, so it has no file.

## Correct a text

1. Open the file of the language, here or on GitHub with the pencil button.
2. Search for the text. On the left is the English one, on the right the translation. Change only the right side:

   ```json
   "Add to queue": "Agregar a la cola",
   ```

3. Save it, and send it as a pull request.

## Add a language

1. Find its code: `fr` is French, `de` is German, `pt-BR` is Portuguese from Brazil.
2. Create its file with all the texts, empty. In the folder of the project, with [Node.js](https://nodejs.org) installed:

   ```bash
   npm install
   npm run texts -- fr
   ```

3. Write each translation between the empty quotation marks. You can stop and continue another day: the empty ones are shown in English.
4. Run `npm run texts`. It says what is missing or wrong.
5. Send it as a pull request. The language appears in the settings on its own, with its name.

If a new version adds texts, `npm run texts -- fr` adds them to your file and keeps what you translated.

## Rules

- **Leave what is between braces as it is**, such as `{name}`. The app puts the value there. You can move it inside the sentence.
- **Texts with several forms** depend on the number. Each language has its own: Spanish uses `one` and `other`, and Polish has more. The command creates the ones of your language.

  ```json
  "{count} songs": {
    "one": "{count} canción",
    "other": "{count} canciones"
  },
  ```

  A form called `many` can stay empty when it is the same as `other`.
- **What follows `||` is a hint, not text.** `Pending||video` is "Pending", said of a video.
- **Keep it short.** Buttons and menus have little space on a phone.
- Dates and numbers change on their own.
