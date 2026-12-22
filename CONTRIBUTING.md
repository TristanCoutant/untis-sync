# Contributing

Thanks for helping! Issues and pull requests are welcome.

Please don't post passwords, keys, your `.env`, `.ics` files or real names of teachers and students.

## Without programming

- Try one of the apps with your own account and write in the issue if it worked
  ([testing](https://github.com/TristanCoutant/untis-sync/labels/testing)).
- Fix the tutorial where you got stuck.

## With code

Easy ones to start with:
[good first issue](https://github.com/TristanCoutant/untis-sync/labels/good%20first%20issue)

Fork the repo, make your change, run `npm test` and open a pull request. The tests don't need an account.
If it's something big, open an issue first.

`src/sync.js` is the starting point. It reads WebUntis and then runs the targets in `src/targets/`.

## Adding an app

1. Copy `src/targets/todoist.js` and change it. `src/targets/index.js` explains what a target needs.
2. Add it to the list in `src/targets/index.js`.
3. Add its settings to `src/config.js` and `.env.example`.
4. Add a test in `test/targets.test.js` (made-up data only) and a section in the tutorial.

It should only change or delete entries it created, leave ticked-off homework alone, delete nothing when
WebUntis returns nothing, write nothing in a dry run, and never print keys.
