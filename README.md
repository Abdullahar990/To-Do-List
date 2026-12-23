# To-Do List

A to-do list in plain HTML, CSS and JavaScript, with priorities and due dates in plain words.

**Live:** https://abdullah-todo-list.vercel.app

![The list with a late task, one due within the hour and the add bar](og.png)

## What it does

- Type a task and press Enter. A due date and a priority are optional
- See "Today, 17:00", "Tomorrow" or "2 days late", with a countdown in the last hour
- Show all, today, late or done tasks, sorted by date or by priority
- Edit a task in place, tick it off, or delete it and undo
- Light and dark, following your system or the switch
- Keep tasks after a reload, using the browser's `localStorage`. Two open tabs stay in step

## Run it

There is nothing to build. The page uses ES modules, so serve the folder instead of opening the file:

```sh
python3 -m http.server 8000
```

## Tests

```sh
npm ci
npm test          # dates, sorting, filtering and loading saved data
npm run test:e2e  # browser journeys, layout, accessibility and contrast
```

GitHub Actions runs them in Chromium, Firefox and WebKit, compares screenshots and runs Lighthouse.

## Known limits

- Tasks are saved only in this browser, on one device. There is no account or sync.
- Clearing the browser's site data deletes the tasks.
- A deleted task can be undone only while the message is showing, and only the latest one.
- Only the text of a task can be edited afterwards.
