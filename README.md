# Pokemon Explorer

Standalone vanilla web app built with:

- HTML
- CSS
- JavaScript
- [PokeAPI](https://pokeapi.co)

## Files

```text
pokemon-explorer/
├── index.html
├── style.css
├── app.js
└── README.md
```

## Preview

Run this from the project root:

```bash
cd "/Users/ashwinmaurya/Documents/New project/pokemon-explorer"
python3 -m http.server 8000
```

Then open:

`http://127.0.0.1:8000/index.html`

## Notes

- No framework
- No build tools
- Uses `localStorage` for theme and favorites
- Uses `IntersectionObserver` for infinite scroll
- Uses `Array.map()`, `Array.filter()`, `Array.sort()`, and `Array.find()` for data operations
