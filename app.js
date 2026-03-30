const API_LIST_URL = "https://pokeapi.co/api/v2/pokemon?limit=1010&offset=0";
const DETAIL_BATCH_SIZE = 50;
const CARD_BATCH_SIZE = 24;
const SEARCH_DEBOUNCE_DELAY = 350;
const FAVORITES_STORAGE_KEY = "poke_favorites";
const THEME_STORAGE_KEY = "poke_theme";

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

const state = {
  allPokemon: [],
  filteredPokemon: [],
  displayedCount: 0,
  searchTerm: "",
  selectedType: "all",
  selectedSort: "id-asc",
  favorites: getStoredFavorites(),
  theme: getStoredTheme(),
  isFavoritesOpen: false,
  isLoadingInitial: true,
  isLoadingMore: false,
  isBackgroundLoading: false,
  hasInitialBatch: false,
  activePokemonId: null
};

const elements = {
  body: document.body,
  searchInput: document.getElementById("searchInput"),
  clearSearch: document.getElementById("clearSearch"),
  typeFilter: document.getElementById("typeFilter"),
  sortSelect: document.getElementById("sortSelect"),
  resultsCount: document.getElementById("resultsCount"),
  pokemonGrid: document.getElementById("pokemonGrid"),
  skeletonGrid: document.getElementById("skeletonGrid"),
  loadMore: document.getElementById("loadMore"),
  sentinel: document.getElementById("sentinel"),
  errorBox: document.getElementById("errorBox"),
  errorMessage: document.getElementById("errorMessage"),
  retryButton: document.getElementById("retryButton"),
  favoritesToggle: document.getElementById("favoritesToggle"),
  favoritesPanel: document.getElementById("favoritesPanel"),
  favoritesContent: document.getElementById("favoritesContent"),
  clearFavorites: document.getElementById("clearFavorites"),
  themeToggle: document.getElementById("themeToggle"),
  themeIcon: document.getElementById("themeIcon"),
  modalOverlay: document.getElementById("modalOverlay"),
  modalClose: document.getElementById("modalClose"),
  modalImage: document.getElementById("modalImage"),
  modalId: document.getElementById("modalId"),
  modalTitle: document.getElementById("modalTitle"),
  modalTypes: document.getElementById("modalTypes"),
  modalHeight: document.getElementById("modalHeight"),
  modalWeight: document.getElementById("modalWeight"),
  modalStats: document.getElementById("modalStats"),
  modalFavoriteButton: document.getElementById("modalFavoriteButton")
};

let observer;

// App bootstrap
document.addEventListener("DOMContentLoaded", () => {
  applyTheme(state.theme);
  renderSkeletonCards();
  bindEvents();
  setupInfiniteScroll();
  initializeApp();
});

// Fetch the list, then stream details in Promise.all batches of 50.
async function initializeApp() {
  state.allPokemon = [];
  state.filteredPokemon = [];
  state.displayedCount = 0;
  state.isLoadingInitial = true;
  state.isLoadingMore = false;
  state.isBackgroundLoading = false;
  state.hasInitialBatch = false;
  state.activePokemonId = null;
  closeModal();
  hideError();
  showSkeletons();
  renderGrid();
  renderFavoritesPanel();
  updateResultsCount();

  try {
    const pokemonUrls = await fetchPokemonUrls();
    await loadPokemonDetailsInBatches(pokemonUrls);
    applyFiltersAndSort();
  } catch (error) {
    showError(error.message || "Unable to load Pokemon data.");
  } finally {
    state.isLoadingInitial = false;
    hideSkeletonsIfReady();
  }
}

async function fetchPokemonUrls() {
  try {
    const response = await fetch(API_LIST_URL);

    if (!response.ok) {
      throw new Error("The Pokemon list request failed.");
    }

    const data = await response.json();
    return data.results.map((pokemon) => pokemon.url);
  } catch (error) {
    throw new Error("Could not fetch the Pokemon list. Please try again.");
  }
}

async function loadPokemonDetailsInBatches(urls) {
  const batchCount = Math.ceil(urls.length / DETAIL_BATCH_SIZE);
  const urlGroups = Array.from({ length: batchCount }, (_, index) => {
    const start = index * DETAIL_BATCH_SIZE;
    return urls.slice(start, start + DETAIL_BATCH_SIZE);
  });

  await urlGroups.reduce(async (previousBatch, group) => {
    await previousBatch;
    state.isBackgroundLoading = state.hasInitialBatch;
    toggleLoadMoreSpinner();

    const batchPokemon = await fetchPokemonBatch(group);
    state.allPokemon = [...state.allPokemon, ...batchPokemon].sort((first, second) => first.id - second.id);

    if (!state.hasInitialBatch) {
      state.hasInitialBatch = true;
      hideSkeletonsIfReady();
    }

    applyFiltersAndSort();
    state.isBackgroundLoading = state.allPokemon.length < urls.length;
    toggleLoadMoreSpinner();
  }, Promise.resolve());

  state.isBackgroundLoading = false;
  toggleLoadMoreSpinner();
}

async function fetchPokemonBatch(group) {
  try {
    const requests = group.map((url) => fetch(url).then((response) => {
      if (!response.ok) {
        throw new Error("A Pokemon detail request failed.");
      }

      return response.json();
    }));

    const rawPokemon = await Promise.all(requests);
    return rawPokemon.map(transformPokemonData);
  } catch (error) {
    throw new Error("Could not fetch all Pokemon details. Please retry.");
  }
}

// Shape each API response into the clean object structure the UI uses.
function transformPokemonData(rawPokemon) {
  const stats = rawPokemon.stats.map((stat) => ({
    name: stat.stat.name,
    value: stat.base_stat
  }));

  return {
    id: rawPokemon.id,
    name: rawPokemon.name,
    sprite: rawPokemon.sprites.other["official-artwork"].front_default || rawPokemon.sprites.front_default,
    types: rawPokemon.types
      .sort((first, second) => first.slot - second.slot)
      .map((entry) => entry.type.name),
    hp: getStatValue(stats, "hp"),
    attack: getStatValue(stats, "attack"),
    defense: getStatValue(stats, "defense"),
    speed: getStatValue(stats, "speed"),
    height: rawPokemon.height,
    weight: rawPokemon.weight,
    stats
  };
}

function getStatValue(stats, statName) {
  const stat = stats.find((entry) => entry.name === statName);
  return stat ? stat.value : 0;
}

// Keep search, filter, and sorting isolated in one pipeline.
function applyFiltersAndSort() {
  const filteredByName = state.allPokemon.filter((pokemon) => pokemon.name.includes(state.searchTerm));
  const filteredByType = filteredByName.filter((pokemon) => {
    return state.selectedType === "all" ? true : pokemon.types.includes(state.selectedType);
  });

  const sortedPokemon = [...filteredByType].sort((first, second) => {
    if (state.selectedSort === "id-asc") return first.id - second.id;
    if (state.selectedSort === "id-desc") return second.id - first.id;
    if (state.selectedSort === "name-asc") return first.name.localeCompare(second.name);
    if (state.selectedSort === "name-desc") return second.name.localeCompare(first.name);
    if (state.selectedSort === "hp-desc") return second.hp - first.hp;
    if (state.selectedSort === "attack-desc") return second.attack - first.attack;
    return 0;
  });

  state.filteredPokemon = sortedPokemon;
  state.displayedCount = Math.min(Math.max(state.displayedCount, CARD_BATCH_SIZE), state.filteredPokemon.length || 0);

  if (state.searchTerm || state.selectedType !== "all" || state.selectedSort !== "id-asc") {
    state.displayedCount = Math.min(CARD_BATCH_SIZE, state.filteredPokemon.length);
  }

  if (!state.filteredPokemon.length) {
    state.displayedCount = 0;
  }

  if (!state.hasInitialBatch && state.allPokemon.length) {
    state.displayedCount = Math.min(CARD_BATCH_SIZE, state.filteredPokemon.length);
  }

  renderGrid();
  renderFavoritesPanel();
  updateResultsCount();
}

function renderGrid() {
  const visiblePokemon = state.filteredPokemon.slice(0, state.displayedCount);

  if (!visiblePokemon.length && !state.isLoadingInitial && !state.allPokemon.length) {
    elements.pokemonGrid.innerHTML = "";
    return;
  }

  if (!visiblePokemon.length && state.allPokemon.length) {
    elements.pokemonGrid.innerHTML = '<div class="empty-state">No Pokemon match your current search and filters.</div>';
    toggleLoadMoreSpinner();
    return;
  }

  elements.pokemonGrid.innerHTML = visiblePokemon.map(createPokemonCardMarkup).join("");
  animateStatBars(elements.pokemonGrid.querySelectorAll(".mini-stat__fill"));
  toggleLoadMoreSpinner();
}

function createPokemonCardMarkup(pokemon) {
  const isFavorite = state.favorites.includes(pokemon.id);

  return `
    <article class="card" data-id="${pokemon.id}">
      <button class="favorite-button ${isFavorite ? "is-active" : ""}" type="button" data-favorite-id="${pokemon.id}" aria-label="${isFavorite ? "Remove from favorites" : "Add to favorites"}">
        ${isFavorite ? "♥" : "♡"}
      </button>
      <button class="card__button" type="button" data-open-id="${pokemon.id}">
        <div class="card__top">
          <span class="id-badge">#${String(pokemon.id).padStart(4, "0")}</span>
        </div>
        <div class="card__media">
          <img src="${pokemon.sprite}" alt="${capitalizeName(pokemon.name)}">
        </div>
        <h3 class="card__name">${capitalizeName(pokemon.name)}</h3>
        <div class="type-list">
          ${pokemon.types.map((type) => createTypeBadgeMarkup(type)).join("")}
        </div>
        <div class="mini-stats">
          ${createMiniStatMarkup("HP", pokemon.hp)}
          ${createMiniStatMarkup("Attack", pokemon.attack)}
        </div>
      </button>
    </article>
  `;
}

function createMiniStatMarkup(label, value) {
  const width = Math.min((value / 180) * 100, 100);

  return `
    <div class="mini-stat">
      <div class="mini-stat__row">
        <span>${label}</span>
        <strong>${value}</strong>
      </div>
      <div class="mini-stat__track">
        <div class="mini-stat__fill" data-width="${width.toFixed(2)}%"></div>
      </div>
    </div>
  `;
}

function createTypeBadgeMarkup(type) {
  return `<span class="type-badge" style="background:${typeColors[type] || "var(--accent2)"}">${type}</span>`;
}

function renderFavoritesPanel() {
  const favoritePokemon = state.allPokemon.filter((pokemon) => state.favorites.includes(pokemon.id));

  if (!favoritePokemon.length) {
    elements.favoritesContent.innerHTML = '<div class="empty-state">No favorites yet. Tap a heart to build your shortlist.</div>';
    return;
  }

  elements.favoritesContent.innerHTML = favoritePokemon
    .map((pokemon) => `
      <button class="favorite-chip" type="button" data-open-id="${pokemon.id}">
        <img src="${pokemon.sprite}" alt="${capitalizeName(pokemon.name)}">
        <span>${capitalizeName(pokemon.name)}</span>
      </button>
    `)
    .join("");
}

function updateResultsCount() {
  if (!state.allPokemon.length && state.isLoadingInitial) {
    elements.resultsCount.textContent = "Loading Pokemon...";
    return;
  }

  elements.resultsCount.textContent = `${state.filteredPokemon.length} Pokemon shown`;
}

function renderSkeletonCards() {
  elements.skeletonGrid.innerHTML = Array.from({ length: 12 }, () => '<div class="skeleton-card"></div>').join("");
}

function showSkeletons() {
  elements.skeletonGrid.classList.remove("hidden");
}

function hideSkeletonsIfReady() {
  if (state.hasInitialBatch) {
    elements.skeletonGrid.classList.add("hidden");
  }
}

function toggleLoadMoreSpinner() {
  const shouldShow = state.isLoadingMore || state.isBackgroundLoading;
  elements.loadMore.classList.toggle("hidden", !shouldShow);
}

// Local storage helpers for favorites and theme persistence.
function getStoredFavorites() {
  try {
    const stored = localStorage.getItem(FAVORITES_STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    return [];
  }
}

function saveFavorites() {
  localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(state.favorites));
}

function getStoredTheme() {
  return localStorage.getItem(THEME_STORAGE_KEY) || "dark";
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_STORAGE_KEY, theme);
  elements.themeIcon.textContent = theme === "dark" ? "☀️" : "🌙";
}

function toggleFavorite(pokemonId) {
  const isFavorite = state.favorites.includes(pokemonId);

  state.favorites = isFavorite
    ? state.favorites.filter((id) => id !== pokemonId)
    : [...state.favorites, pokemonId];

  saveFavorites();
  renderGrid();
  renderFavoritesPanel();

  if (state.activePokemonId === pokemonId) {
    updateModalFavoriteButton();
  }
}

function clearFavorites() {
  state.favorites = [];
  saveFavorites();
  renderGrid();
  renderFavoritesPanel();
  updateModalFavoriteButton();
}

// Infinite scrolling uses IntersectionObserver rather than scroll events.
function setupInfiniteScroll() {
  observer = new IntersectionObserver((entries) => {
    const [entry] = entries;

    if (!entry.isIntersecting) {
      return;
    }

    loadNextCardBatch();
  }, {
    rootMargin: "300px 0px"
  });

  observer.observe(elements.sentinel);
}

function loadNextCardBatch() {
  if (state.isLoadingMore || state.displayedCount >= state.filteredPokemon.length) {
    return;
  }

  state.isLoadingMore = true;
  toggleLoadMoreSpinner();

  window.setTimeout(() => {
    state.displayedCount = Math.min(state.displayedCount + CARD_BATCH_SIZE, state.filteredPokemon.length);
    renderGrid();
    state.isLoadingMore = false;
    toggleLoadMoreSpinner();
  }, 180);
}

// Modal rendering uses Array.find to locate the selected Pokemon.
function openModal(pokemonId) {
  const pokemon = state.allPokemon.find((entry) => entry.id === pokemonId);

  if (!pokemon) {
    return;
  }

  state.activePokemonId = pokemonId;
  elements.modalImage.src = pokemon.sprite;
  elements.modalImage.alt = capitalizeName(pokemon.name);
  elements.modalId.textContent = `#${String(pokemon.id).padStart(4, "0")}`;
  elements.modalTitle.textContent = capitalizeName(pokemon.name);
  elements.modalTypes.innerHTML = pokemon.types.map((type) => createTypeBadgeMarkup(type)).join("");
  elements.modalHeight.textContent = `${(pokemon.height / 10).toFixed(1)} m`;
  elements.modalWeight.textContent = `${(pokemon.weight / 10).toFixed(1)} kg`;
  elements.modalStats.innerHTML = pokemon.stats.map((stat) => createStatBarMarkup(stat)).join("");
  elements.modalOverlay.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  updateModalFavoriteButton();
  animateStatBars(elements.modalStats.querySelectorAll(".stat-bar__fill"));
}

function createStatBarMarkup(stat) {
  const width = Math.min((stat.value / 200) * 100, 100);

  return `
    <div class="stat-bar">
      <div class="stat-bar__header">
        <span>${formatStatName(stat.name)}</span>
        <strong>${stat.value}</strong>
      </div>
      <div class="stat-bar__track">
        <div class="stat-bar__fill" data-width="${width.toFixed(2)}%"></div>
      </div>
    </div>
  `;
}

function updateModalFavoriteButton() {
  if (!state.activePokemonId) {
    elements.modalFavoriteButton.textContent = "Add to Favorites";
    return;
  }

  const isFavorite = state.favorites.includes(state.activePokemonId);
  elements.modalFavoriteButton.textContent = isFavorite ? "Remove Favorite" : "Add to Favorites";
}

function closeModal() {
  state.activePokemonId = null;
  elements.modalOverlay.classList.add("hidden");
  document.body.style.overflow = "";
}

function animateStatBars(statBars) {
  requestAnimationFrame(() => {
    statBars.forEach((bar) => {
      bar.style.width = bar.dataset.width;
    });
  });
}

function showError(message) {
  elements.errorMessage.textContent = message;
  elements.errorBox.classList.remove("hidden");
}

function hideError() {
  elements.errorBox.classList.add("hidden");
}

function toggleFavoritesPanel() {
  state.isFavoritesOpen = !state.isFavoritesOpen;
  elements.favoritesPanel.classList.toggle("is-open", state.isFavoritesOpen);
  elements.favoritesPanel.setAttribute("aria-hidden", String(!state.isFavoritesOpen));
  elements.favoritesToggle.setAttribute("aria-expanded", String(state.isFavoritesOpen));
}

function createDebouncedHandler(callback, delay) {
  let timeoutId;

  return (...args) => {
    window.clearTimeout(timeoutId);
    timeoutId = window.setTimeout(() => callback(...args), delay);
  };
}

// Keep all event wiring in one place for maintainability.
function bindEvents() {
  const debouncedSearch = createDebouncedHandler((event) => {
    state.searchTerm = event.target.value.trim().toLowerCase();
    state.displayedCount = 0;
    updateClearSearchButton();
    applyFiltersAndSort();
  }, SEARCH_DEBOUNCE_DELAY);

  elements.searchInput.addEventListener("input", (event) => {
    updateClearSearchButton(event.target.value);
    debouncedSearch(event);
  });

  elements.clearSearch.addEventListener("click", () => {
    elements.searchInput.value = "";
    state.searchTerm = "";
    state.displayedCount = 0;
    updateClearSearchButton("");
    applyFiltersAndSort();
    elements.searchInput.focus();
  });

  elements.typeFilter.addEventListener("change", (event) => {
    state.selectedType = event.target.value;
    state.displayedCount = 0;
    applyFiltersAndSort();
  });

  elements.sortSelect.addEventListener("change", (event) => {
    state.selectedSort = event.target.value;
    state.displayedCount = 0;
    applyFiltersAndSort();
  });

  elements.retryButton.addEventListener("click", initializeApp);
  elements.favoritesToggle.addEventListener("click", toggleFavoritesPanel);
  elements.clearFavorites.addEventListener("click", clearFavorites);

  elements.themeToggle.addEventListener("click", () => {
    const nextTheme = state.theme === "dark" ? "light" : "dark";
    applyTheme(nextTheme);
  });

  elements.pokemonGrid.addEventListener("click", handleGridClick);
  elements.favoritesContent.addEventListener("click", handleFavoritesClick);
  elements.modalFavoriteButton.addEventListener("click", () => {
    if (state.activePokemonId) {
      toggleFavorite(state.activePokemonId);
    }
  });
  elements.modalClose.addEventListener("click", closeModal);
  elements.modalOverlay.addEventListener("click", (event) => {
    if (event.target === elements.modalOverlay) {
      closeModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.modalOverlay.classList.contains("hidden")) {
      closeModal();
    }
  });
}

function handleGridClick(event) {
  const favoriteButton = event.target.closest("[data-favorite-id]");
  const openButton = event.target.closest("[data-open-id]");

  if (favoriteButton) {
    event.stopPropagation();
    toggleFavorite(Number(favoriteButton.dataset.favoriteId));
    return;
  }

  if (openButton) {
    openModal(Number(openButton.dataset.openId));
  }
}

function handleFavoritesClick(event) {
  const openButton = event.target.closest("[data-open-id]");

  if (openButton) {
    openModal(Number(openButton.dataset.openId));
  }
}

function updateClearSearchButton(value = elements.searchInput.value) {
  const hasValue = Boolean(value);
  elements.clearSearch.classList.toggle("visible", hasValue);
}

function capitalizeName(name) {
  return name
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatStatName(name) {
  return name.replace(/-/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}
