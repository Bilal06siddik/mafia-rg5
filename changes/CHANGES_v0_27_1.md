# v0.27.1: a button and a progress bar for updates

**Desktop app**
- The start screen shows your version and a **Check for updates** button. It looks for a new game and a new app right away.
- Downloads show a progress bar with the percentage and size, also when the app fetches an update by itself.
- A download that stops halfway gives up after 30 seconds, says so, and can be tried again.
- If an installer does not start, the button lets you try again.

**Checks**
- Every Windows build now presses the button in the real app, and lets an installed old app replace itself with the new installer.
