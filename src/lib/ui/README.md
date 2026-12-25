# Copied from chathop's UI kit

**TLDR:** don't edit these files. The kit lives in the chathop repository,
which also holds its full README. The kit is under the MIT licence, in `LICENSE`.

- **Only what this app uses is here.** Need another component? Copy its file
  and every file it imports, unchanged, into the same folders. Delete one that
  nothing imports any more.
- **Import it through `$ui`**, and restyle nothing from outside: use a prop.
- **The colours are set through the kit**: a palette named by
  `data-ui-palette` on the page's `<html>`, in `src/palette.css`.

With chathop checked out beside this repository, this lists every file that
differs. It should name only this README:

```
diff -rq ../chathop/src/lib/ui src/lib/ui | grep -v "^Only in ../chathop"
```
