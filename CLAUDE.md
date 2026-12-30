# PianoCoach: how to change this app

Two people change this app, each through their own Claude. `README.md` says what the app does and where the code is.
The live app is https://pianocoach-orpin.vercel.app. Vercel deploys `main` to it automatically, and nobody reviews
changes in between, so the checks below are the only safety net.

## Making a change

1. **Start from the latest `main`.** Run `git fetch origin main` and branch from `origin/main`. The other person may have
   changed the app since you last looked.
2. **Make only the change that was asked for.** Don't undo or restyle the other person's work along the way. If the
   request conflicts with something they recently changed, say so and ask.
3. **Run the checks:** `npm ci`, `npm test`, `npm run build`. All must pass. Fix the cause of a failure; never skip or
   loosen a test to get past it. For a visible change, also look at it in a browser at phone and iPad sizes.
4. **Open a pull request into `main` and merge it.** The owner wants finished changes to go live without a separate
   review, so when someone asks for a change, merging it once the checks pass is part of the job. If `main` moved,
   merge it into your branch and run the checks again first. Never force-push `main`.
   If the person asks only for an idea, a draft or a preview, don't merge.
5. **Confirm it is live.** Check that the deployment for the merge commit succeeded, for example with
   `gh api repos/harshal-mehta-code/PianoCoach/commits/main/status`. Then tell the person in plain words what changed.
   The app updates itself in the background, so they may need to close and reopen it to see the change.

If a change breaks the live app, revert it on `main` first and fix it afterwards.

## Never lose saved progress

Progress and recordings exist only on each person's device. There is no server copy, so a mistake here is permanent.

- `src/coach/store.ts` keeps progress in `localStorage` under the key `pianocoach`. Don't rename the key.
- `merge()` in that file throws away everything saved when `v` is not `1`. Don't change `v` without also writing and
  testing a migration from the old format.
- Add new state as fields with defaults in `fresh()`. Don't rename, remove or change the meaning of existing fields.
- Saved progress refers to lesson, skill and song ids. Don't rename or reuse existing ids.
- `src/audio/recorder.ts` keeps recordings in the IndexedDB database `pianocoach`, version 1. Its upgrade step only
  works for a new database, so raising the version needs a proper upgrade path.
- Keep the same live address. Browsers store data per address, so a new one would look like lost progress.

If a request can't be done without risking saved progress, stop and explain that before changing anything.

## Keep in mind

- This repository is public and has to stay public for both people's changes to deploy on the current Vercel plan.
  Never commit passwords, keys or personal details.
- The app has no accounts and no server, and microphone sound never leaves the device. Ask before changing that, or
  before adding anything that costs money.
- The people asking may not be programmers. Explain results without jargon.
