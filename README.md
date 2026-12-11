# Pixel Pet

Pixel Pet (formerly Pixel Cat) is a pixel-art pet that lives on your Windows desktop. Choose a cat or a panda in the tray menu; each pet keeps its own stats. The cat roams the whole desktop, hops onto your desktop icons to sit or nap, rummages through the Recycle Bin, naps, grooms, chases yarn and your cursor, and meows. It stays on the desktop layer: app windows always cover it. It also runs as a web page.

![Pixel Pet walking and sitting](docs/preview.gif)

## Download

Get the latest build from the [Releases page](https://github.com/saltycookie0001-glitch/pixel-cat/releases/latest):

- **Portable exe** (`Pixel-Pet-<version>-portable.exe`): one file, no install. Double-click to run.
- **Installer** (`Pixel-Pet-Setup-<version>.exe`): one-click, per-user install with desktop and Start menu shortcuts.

Requires Windows 10 or 11, 64-bit.

The app is not code-signed. Windows SmartScreen may show "Windows protected your PC". Click **More info**, then **Run anyway**.

## macOS

Version 1 for macOS is free and unsigned. Download `Pixel-Pet-<version>-mac.dmg` from the Releases page, open it and drag Pixel Pet to Applications. Intel and Apple Silicon both work. If you used Pixel Cat before, delete the old Pixel Cat.app first: the app was renamed, so the new one does not replace it. Your saved pet stats carry over.

First launch of an unsigned app:

1. Open Pixel Pet once. macOS blocks it. Open **System Settings > Privacy & Security**, scroll down and click **Open Anyway**. (On macOS 14 and older, you can also right-click the app, choose **Open**, then **Open** again. macOS 15 and newer removed that shortcut.)
2. If macOS says the app is "damaged", run `xattr -cr "/Applications/Pixel Pet.app"` in Terminal, then open it again.
3. Allow the **Automation** prompt (Pixel Pet controls Finder). The cat uses it to read desktop icon positions so it can climb on them. If you refuse, the cat still roams but ignores icons. You can change this later in System Settings > Privacy & Security > Automation.

The cat lives in the menu bar (no Dock icon). Missing in v1: Trash rummage, "Quieter during calls" (no microphone probe), and one-click updates: the menu shows "Download", which opens the release page. The cat sits above the icons but is only covered by app windows after you click them.

## Updates

The tray menu shows the version and an update item. The installed build checks GitHub Releases 10 seconds after start, then every 6 hours. Choose **Update available** to download, then **Restart to update**. The portable build cannot replace itself: its menu item opens the download page. Version 1.0.0 has no updater, so install 1.1.0 by hand once.

An **update cloud** floats above the cat house when an update is found: click it to download, then click again to restart (portable build: it opens the download page). The small x hides it until a newer version appears. The tray has "Quieter during calls": the cat's sound drops to 20% while a call uses the microphone.

## Features and controls

- The cat has needs (energy, hunger, mood) and a personality that is rolled once and saved. It picks what to do from those, the time of day and what it did recently.
- Pet it by stroking or hovering over it. Too much petting annoys it.
- Click or tap it for a meow. Click fast and it gets scared. Waking a sleeper makes it grumpy.
- Drag and throw the yarn ball. The cat stalks, pounces and bats it. Key `Y` resets the yarn.
- Laser: button or `L`. The cat chases the red dot.
- Feed: button or `F`. A bowl appears and the cat walks over to eat.
- House: the cat has a wooden house in the bottom-right corner of the desktop. It sleeps inside, sits on the roof, eats from the bowl and scratches the post. The house turns see-through over desktop icons so they stay usable.
- Desktop icons: the cat reads icon positions with a small PowerShell helper (`desktop/icons.ps1`, Windows PowerShell 5.1, read-only). If icons are hidden or the helper fails, the cat still roams.
- Sound: button or `M`.
- Desktop tray menu: Feed, Toggle laser, Reset yarn, Sound, Show stats, Start with Windows, About / Credits, Updates, Quit. To quit, right-click the tray icon (near the clock, maybe under the ^ arrow) and choose **Quit**.

Mood, energy and fullness drift over time and are saved locally.

## Build from source

Needs [Bun](https://bun.sh).

```
bun install
bun run dev        # web version at http://localhost:5173
bun run desktop    # desktop pet (Electron)
bun run check      # syntax and import check (exit 0 = OK)
bun run dist       # builds the portable exe and the installer into dist/
bun run dist:mac   # on a Mac: dmg and zip (CI does this on every v* tag)
```

Code is in `index.html`, `server.ts`, `src/` and `desktop/`. Sprites live in `assets/sprites/` (animation frames in `assets/sprites/anim/`). `tools/` holds the Python scripts that produced the sprites and the icon from `art/source-sheet.jpeg`.

## Credits

The cat meows are real recordings from freesound.org: four are CC0 and one is CC BY 4.0 (by theshaggyfreak). They were trimmed, split, faded and normalized. Full titles, authors, links and licences are in [CREDITS.txt](CREDITS.txt). The tray menu has an "About / Credits" item.

## License

The code and the pixel art are under the [MIT License](LICENSE). The sounds in `assets/sounds/` keep their own licences as listed in [CREDITS.txt](CREDITS.txt).

The original cat pose sheet (`art/source-sheet.jpeg`) was generated with Google Gemini and then cut out, cleaned and animated by hand-written scripts in `tools/`.
