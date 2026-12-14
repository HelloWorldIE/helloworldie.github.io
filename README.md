# HelloWorld Repository Hub

One page to find every HelloWorld project, read about it, try its demo and browse its code.

**Live:** https://helloworldie.github.io/ · **Dashboard:** https://helloworldie.github.io/dashboard/

- **The City:** a 3D town with a plot for every project. Your browser builds each plot from the
  project's files and its details on GitHub: its building, its people, its grounds and its state. The road runs
  from idea to live, and retired projects stand down old lanes. The key says what every object
  means. Take a tour, search, walk the streets, or look inside a project. There each file of code,
  writing or settings is a building, with a floor for every 100 lines. Code has windows in the
  shape of its language. Pictures, fonts, data and other files stand as parts from the town.
- **Discover, All projects, the Map, Idea to live, Connections, Live sites, What's new:** find
  projects by category, kind, status and the tools they use. Choose how much detail to see:
  Overview, How it's built or Code.
- **Project pages:** pictures, step-by-step guides, the demo in a sealed frame, the README and a
  code browser.
- **Health:** which repos have a hub card, a README, a demo, a category (signed in).
- **Dashboard:** projects, recent changes, the latest update and rules passing, on one screen.

Signed out, the hub shows public repos only. To see private ones, sign in with GitHub or with a
read-only fine-grained token. Either way the hub can only read, and the sign-in goes only to GitHub.
A GitHub sign-in can stay on the device until you sign out; a token stays in that browser tab.

## How a project appears here

Each repo carries a hub card, `hub/project.json`, with its pictures under `hub/`. The standard,
the tools that check it (`hw-gh`) and the rules for the account live outside this public repo, in
the `helloworldGitub` folder on Bryan's Mac.

## Run it locally

Open `index.html` through any static server, for example
`python3 -m http.server 8766 --bind 127.0.0.1`, then http://127.0.0.1:8766/. No build step.

## Third-party code

Pinned copies in `assets/vendor/`: marked (MIT), DOMPurify (Apache 2.0 or MPL 2.0),
highlight.js (BSD 3-Clause), three.js (MIT), GSAP (GreenSock standard licence). Each keeps its licence notice.

Some 3D models in the City are by ithappy studios, from their free packs, changed for this hub
under their Free Asset Usage Policy. They are for this hub only: see `assets/city/town/kit/README.md`.

---

HelloWorld · https://helloworld.ie
