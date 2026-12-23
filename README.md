# To-Do List

A to-do list in plain HTML, CSS and JavaScript, with priorities, due dates and a live countdown for each task.

**Live:** https://abdullah-todo-list.vercel.app

![Three tasks sorted by priority, each with a countdown](og.png)

## What it does

- Add a task with a priority and a due date
- See the time left, or "Overdue" once the date has passed
- Edit, complete and delete tasks, and sort them by priority
- Keep tasks after a reload, using the browser's `localStorage`

## Run it

Open `index.html` in a browser. There is nothing to install or build.

## Known limits

- Tasks stay in one browser on one device. There is no account or sync.
- With the app open in two tabs, the last change wins.
- Clearing the browser's site data deletes the tasks.
