const apiUrl = "https://pokeapi.co/api/v2/pokemon?limit=1010&offset=0";
const favoriteKey = "poke_favorites";
const themeKey = "poke_theme";
const detailBatchSize = 50;
const cardBatchSize = 24;

let allPokemon = [];
let filteredPokemon = [];
let favoriteIds = loadFavorites();
let currentTheme = localStorage.getItem(themeKey) || "dark";
let visibleCards = cardBatchSize;
let currentPokemon = null;
let searchTimer = null;
let loadingMore = false;
let loadingBackground = false;

const typeColors = {
  fire: "#ff6b35",
  water: "#4da6ff",
  grass: "#5dbf4a",
  electric: "#f7d02c",
  psychic: "#f95587",
  ice: "#96d9d6",
  dragon: "#6f35fc",
  dark: "#705746",
  fairy: "#d685ad",
  fighting: "#c22e28",
  poison: "#a33ea1",
  ground: "#e2bf65",
  flying: "#a98ff3",
  bug: "#a6b91a",
  rock: "#b6a136",
  ghost: "#735797",
  steel: "#b7b7ce",
  normal: "#a8a878"
};

function getElement(id) {
  return document.getElementById(id);
}

// First things to run when the page opens.
document.documentElement.dataset.theme = currentTheme;
setThemeButtonText();
makeSkeletonCards();
addEvents();
startApp();

async function startApp() {
  allPokemon = [];
  filteredPokemon = [];
  visibleCards = cardBatchSize;
  loadingMore = false;
  loadingBackground = false;

  getElement("grid").innerHTML = "";
  getElement("count").textContent = "Loading...";
  getElement("error").classList.add("hidden");
  getElement("skeletons").classList.remove("hidden");
  makeSkeletonCards();

  try {
    const listResponse = await fetch(apiUrl);

    if (!listResponse.ok) {
      throw new Error("List request failed");
    }

    const listData = await listResponse.json();
    const urlList = listData.results.map(function (pokemon) {
      return pokemon.url;
    });

    await loadDetailsInBatches(urlList);
  } catch (error) {
    getElement("skeletons").classList.add("hidden");
    getElement("error").classList.remove("hidden");
  }
}

async function loadDetailsInBatches(urlList) {
  const groups = makeBatches(urlList, detailBatchSize);

  for (const group of groups) {
    const firstBatch = allPokemon.length === 0;
    loadingBackground = !firstBatch;
    showLoadingText();

    const rawPokemon = await Promise.all(
      group.map(function (url) {
        return fetchPokemonDetails(url);
      })
    );

    const cleanPokemon = rawPokemon.map(function (pokemon) {
      return makePokemonObject(pokemon);
    });

    allPokemon = allPokemon.concat(cleanPokemon).sort(function (a, b) {
      return a.id - b.id;
    });

    getElement("skeletons").classList.add("hidden");
    filterAndSort(firstBatch);
  }

  loadingBackground = false;
  showLoadingText();
}

async function fetchPokemonDetails(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Detail request failed");
  }

  return response.json();
}

function makePokemonObject(raw) {
  const stats = raw.stats.map(function (item) {
    return {
      name: item.stat.name,
      value: item.base_stat
    };
  });

  return {
    id: raw.id,
    name: raw.name,
    sprite: raw.sprites.other["official-artwork"].front_default || raw.sprites.front_default,
    types: raw.types.map(function (item) {
      return item.type.name;
    }),
    hp: getStat(stats, "hp"),
    attack: getStat(stats, "attack"),
    defense: getStat(stats, "defense"),
    speed: getStat(stats, "speed"),
    height: raw.height,
    weight: raw.weight,
    stats: stats
  };
}

function getStat(stats, statName) {
  const foundStat = stats.find(function (stat) {
    return stat.name === statName;
  });

  if (foundStat) {
    return foundStat.value;
  }

  return 0;
}

function filterAndSort(resetCards) {
  const searchText = getElement("searchInput").value.trim().toLowerCase();
  const selectedType = getElement("typeSelect").value;
  const selectedSort = getElement("sortSelect").value;

  const byName = allPokemon.filter(function (pokemon) {
    return pokemon.name.includes(searchText);
  });

  const byType = byName.filter(function (pokemon) {
    if (selectedType === "all") {
      return true;
    }

    return pokemon.types.includes(selectedType);
  });

  filteredPokemon = byType.sort(function (a, b) {
    return sortPokemon(a, b, selectedSort);
  });

  if (resetCards) {
    visibleCards = cardBatchSize;
  }

  showPokemonCards();
  showFavorites();
  getElement("count").textContent = filteredPokemon.length + " Pokemon";
}

function sortPokemon(a, b, sortType) {
  if (sortType === "id-desc") {
    return b.id - a.id;
  }

  if (sortType === "name-asc") {
    return a.name.localeCompare(b.name);
  }

  if (sortType === "name-desc") {
    return b.name.localeCompare(a.name);
  }

  if (sortType === "hp-desc") {
    return b.hp - a.hp;
  }

  if (sortType === "attack-desc") {
    return b.attack - a.attack;
  }

  return a.id - b.id;
}

function showPokemonCards() {
  const cardsToShow = filteredPokemon.slice(0, visibleCards);

  if (cardsToShow.length === 0) {
    getElement("grid").innerHTML = "<p>No Pokemon found.</p>";
    return;
  }

  getElement("grid").innerHTML = cardsToShow.map(function (pokemon) {
    return makeCard(pokemon);
  }).join("");
}

function makeCard(pokemon) {
  let heart = "♡";

  if (favoriteIds.includes(pokemon.id)) {
    heart = "♥";
  }

  return `
    <article class="card">
      <button class="heart" onclick="toggleFavorite(${pokemon.id})">${heart}</button>
      <img onclick="openModal(${pokemon.id})" src="${pokemon.sprite}" alt="${makeName(pokemon.name)}">
      <h3 onclick="openModal(${pokemon.id})">#${pokemon.id} ${makeName(pokemon.name)}</h3>
      <p>${pokemon.types.map(makeTypeBadge).join("")}</p>
      ${makeBar("HP", pokemon.hp)}
      ${makeBar("Attack", pokemon.attack)}
    </article>
  `;
}

function makeTypeBadge(type) {
  const color = typeColors[type] || "#7b2ff7";
  return `<span class="type" style="background:${color}">${type}</span>`;
}

function makeBar(label, value) {
  const width = Math.min(value, 100);
  return `<p>${label}: ${value}</p><div class="bar"><span style="width:${width}%"></span></div>`;
}

function showFavorites() {
  const savedPokemon = allPokemon.filter(function (pokemon) {
    return favoriteIds.includes(pokemon.id);
  });

  if (savedPokemon.length === 0) {
    getElement("favList").innerHTML = "<p>No favorites yet.</p>";
    return;
  }

  getElement("favList").innerHTML = savedPokemon.map(function (pokemon) {
    return `
      <button class="chip" onclick="openModal(${pokemon.id})">
        <img src="${pokemon.sprite}" alt="">
        ${makeName(pokemon.name)}
      </button>
    `;
  }).join("");
}

function toggleFavorite(id) {
  if (favoriteIds.includes(id)) {
    favoriteIds = favoriteIds.filter(function (favoriteId) {
      return favoriteId !== id;
    });
  } else {
    favoriteIds.push(id);
  }

  saveFavorites();
  showPokemonCards();
  showFavorites();
  updateModalButton();
}

function openModal(id) {
  currentPokemon = allPokemon.find(function (pokemon) {
    return pokemon.id === id;
  });

  if (!currentPokemon) {
    return;
  }

  getElement("modalImg").src = currentPokemon.sprite;
  getElement("modalName").textContent = "#" + currentPokemon.id + " " + makeName(currentPokemon.name);
  getElement("modalMeta").textContent =
    "Height: " + currentPokemon.height / 10 + "m | Weight: " + currentPokemon.weight / 10 + "kg";

  getElement("modalTypes").innerHTML = currentPokemon.types.map(makeTypeBadge).join("");
  getElement("modalStats").innerHTML = currentPokemon.stats.map(function (stat) {
    return makeBar(makeName(stat.name), stat.value);
  }).join("");

  updateModalButton();
  getElement("modal").classList.remove("hidden");
}

function closeModal() {
  currentPokemon = null;
  getElement("modal").classList.add("hidden");
}

function updateModalButton() {
  if (!currentPokemon) {
    return;
  }

  if (favoriteIds.includes(currentPokemon.id)) {
    getElement("modalFavBtn").textContent = "Remove Favorite";
  } else {
    getElement("modalFavBtn").textContent = "Add Favorite";
  }
}

function loadMoreCards() {
  if (loadingMore) {
    return;
  }

  if (visibleCards >= filteredPokemon.length) {
    return;
  }

  loadingMore = true;
  showLoadingText();

  setTimeout(function () {
    visibleCards = visibleCards + cardBatchSize;
    loadingMore = false;
    showPokemonCards();
    showLoadingText();
  }, 200);
}

function addEvents() {
  getElement("searchInput").addEventListener("input", function () {
    const hasText = getElement("searchInput").value.length > 0;
    getElement("clearSearch").classList.toggle("show", hasText);

    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      filterAndSort(true);
    }, 350);
  });

  getElement("clearSearch").addEventListener("click", function () {
    getElement("searchInput").value = "";
    getElement("clearSearch").classList.remove("show");
    filterAndSort(true);
  });

  getElement("typeSelect").addEventListener("change", function () {
    filterAndSort(true);
  });

  getElement("sortSelect").addEventListener("change", function () {
    filterAndSort(true);
  });

  getElement("retryBtn").addEventListener("click", startApp);

  getElement("favBtn").addEventListener("click", function () {
    getElement("favPanel").classList.toggle("open");
  });

  getElement("clearFavBtn").addEventListener("click", function () {
    favoriteIds = [];
    saveFavorites();
    showPokemonCards();
    showFavorites();
    updateModalButton();
  });

  getElement("themeBtn").addEventListener("click", function () {
    if (currentTheme === "dark") {
      currentTheme = "light";
    } else {
      currentTheme = "dark";
    }

    document.documentElement.dataset.theme = currentTheme;
    localStorage.setItem(themeKey, currentTheme);
    setThemeButtonText();
  });

  getElement("modalFavBtn").addEventListener("click", function () {
    if (currentPokemon) {
      toggleFavorite(currentPokemon.id);
    }
  });

  getElement("closeModal").addEventListener("click", closeModal);

  getElement("modal").addEventListener("click", function (event) {
    if (event.target.id === "modal") {
      closeModal();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      closeModal();
    }
  });

  const observer = new IntersectionObserver(function (entries) {
    const entry = entries[0];

    if (entry.isIntersecting) {
      loadMoreCards();
    }
  });

  observer.observe(getElement("sentinel"));
}

function makeSkeletonCards() {
  getElement("skeletons").innerHTML = Array.from({ length: 12 }, function () {
    return "<div class='skeleton'></div>";
  }).join("");
}

function makeBatches(list, size) {
  const numberOfBatches = Math.ceil(list.length / size);

  return Array.from({ length: numberOfBatches }, function (item, index) {
    const start = index * size;
    const end = start + size;
    return list.slice(start, end);
  });
}

function makeName(text) {
  return text.replace(/-/g, " ").replace(/\b\w/g, function (letter) {
    return letter.toUpperCase();
  });
}

function showLoadingText() {
  const shouldShow = loadingMore || loadingBackground;
  getElement("loadingMore").classList.toggle("hidden", !shouldShow);
}

function loadFavorites() {
  const saved = localStorage.getItem(favoriteKey);

  try {
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (error) {
    return [];
  }

  return [];
}

function saveFavorites() {
  localStorage.setItem(favoriteKey, JSON.stringify(favoriteIds));
}

function setThemeButtonText() {
  if (currentTheme === "dark") {
    getElement("themeBtn").textContent = "☀️";
  } else {
    getElement("themeBtn").textContent = "🌙";
  }
}
