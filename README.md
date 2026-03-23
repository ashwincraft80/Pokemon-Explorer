# Pokemon-Explorer

Undo
README.md
# Pokemon Explorer

Pokemon Explorer is a vanilla HTML, CSS, and JavaScript web app that lets you browse the full national Pokedex using [PokeAPI](https://pokeapi.co). It is designed to run without frameworks, bundlers, or build tools.

## Features

- Fast initial load with Pokemon details fetched in parallel batches of 50
- First batch shown immediately while the rest loads in the background
- Debounced search by name using `Array.filter()`
- Type filtering using `Array.filter()`
- Sorting by ID, name, HP, and attack using `Array.sort()`
- Favorites saved in `localStorage` with a sliding favorites panel
- Dark and light theme toggle with persisted preference
- Infinite scroll powered by `IntersectionObserver`
- Pokemon detail modal with artwork, types, metrics, and animated stat bars
- Skeleton loading states during initial fetch
- Error handling with retry support

## Tech Stack

- `index.html`
- `style.css`
- `app.js`
- [PokeAPI](https://pokeapi.co)

## Project Structure

```text
.
├── index.html
├── style.css
├── app.js
└── README.md
```

## Data Source

This app uses the public PokeAPI endpoints:

- List: `https://pokeapi.co/api/v2/pokemon?limit=1010&offset=0`
- Details: each Pokemon detail URL returned from the list response

No API key is required.

## How to Run

Because the app fetches remote API data, the most reliable way to preview it is with a small local server.

### Option 1: Python

```bash
cd "/Users/ashwinmaurya/Documents/New project"
python3 -m http.server 8000
```

Then open:

`http://127.0.0.1:8000/index.html`

### Option 2: Open directly

You can try opening `index.html` directly in a browser, but some browsers restrict `file://` pages when they make network requests. If that happens, use the local server command above.

## Local Storage Keys

- Theme: `poke_theme`
- Favorites: `poke_favorites`

## Main Behaviors

### Search

- Search input in the hero section
- 350ms debounce
- Clear button appears when text is entered

### Filter and Sort

- Filter by Pokemon type
- Sort by:
  - ID low to high
  - ID high to low
  - Name A to Z
  - Name Z to A
  - HP highest
  - Attack highest

### Favorites

- Toggle favorites from cards or modal
- Favorites persist across reloads
- Favorites panel opens from the top and shows quick-access chips

### Modal

- Opens on card click
- Shows artwork, ID, name, types, height, weight, and all six base stats
- Closes via close button, overlay click, or `Escape`

## Design Notes

- Heading font: `Orbitron`
- Body font: `Syne`
- CSS variables power the theme system
- Responsive grid layout for mobile, tablet, and desktop
- Includes hover states, shimmer skeletons, fade-in cards, and animated stat bars

## Development Notes

- Data shaping is handled with `Array.map()`
- Pokemon lookup for modal is handled with `Array.find()`
- Search and favorites filtering use `Array.filter()`
- Sorting uses `Array.sort()`
- Infinite scrolling uses `IntersectionObserver`, not scroll events

## Files

- [index.html](/Users/ashwinmaurya/Documents/New project/index.html)
- [style.css](/Users/ashwinmaurya/Documents/New project/style.css)
- [app.js](/Users/ashwinmaurya/Documents/New project/app.js)
